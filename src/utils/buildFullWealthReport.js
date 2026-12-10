import { supabase } from '../lib/supabase';
import { formatDateTH, formatNumber, formatPercent, toFiniteNumber } from '../lib/formatters';
import {
  buildPortfolioAnalytics,
  formatSignedThbAmount,
  formatThbAmount,
} from './portfolioCalculations';
import { getBangkokDateTimeString } from './exportReport';

const ADD_TYPES = new Set(['BUY', 'SWITCH_IN']);
const SUBTRACT_TYPES = new Set(['SELL', 'SWITCH_OUT']);
const QTY_EPSILON = 1e-10;

const ASSET_CLASS_LABELS = {
  STOCKS: 'หุ้น (Stocks)',
  CASH: 'เงินสดพอร์ตหุ้น (Cash)',
  CASH_OTHER: 'เงินสด (Crypto & ทองคำ)',
  GOLD_TH: 'ทองคำไทย (Gold)',
  CRYPTO: 'คริปโต (Crypto)',
  RMF: 'กองทุน RMF',
  LTF: 'กองทุน LTF',
  PVD: 'กองทุนสำรองเลี้ยงชีพ (PVD)',
  COOP_SHARES: 'หุ้นสหกรณ์',
  INSURANCE: 'ประกันชีวิต',
};

function roundNum(val, decimals = 2) {
  const num = toFiniteNumber(val);
  if (num === null) return '';
  return Number(num.toFixed(decimals));
}

function resolvePriceValue(priceRow) {
  if (!priceRow || typeof priceRow !== 'object') return null;
  return toFiniteNumber(
    priceRow?.price_thb ??
      priceRow?.price ??
      priceRow?.close_price ??
      priceRow?.nav_thb ??
      priceRow?.unit_price ??
      null
  );
}

function subtractDaysFromDateString(dateStr, days) {
  const parts = String(dateStr ?? '').split('-');
  if (parts.length !== 3) return null;
  const d = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

function resolveYearFromRecord(explicitYear, dateStr) {
  const yr = Number(explicitYear);
  if (Number.isFinite(yr) && yr >= 2000 && yr <= 2100) return yr;
  const dateYr = Number(String(dateStr ?? '').slice(0, 4));
  return Number.isFinite(dateYr) && dateYr >= 2000 ? dateYr : null;
}

function computeOtherHoldings(masterRows, txRows, latestPriceMap, targetClasses) {
  const classSet = new Set(targetClasses);
  const masterBySymbol = new Map();
  for (const m of masterRows) {
    const sym = String(m?.symbol ?? '').trim().toUpperCase();
    const cls = String(m?.asset_class ?? '').trim().toUpperCase();
    if (!sym || !classSet.has(cls)) continue;
    masterBySymbol.set(sym, {
      symbol: sym,
      asset_class: cls,
      asset_name: m?.asset_name ?? m?.name ?? sym,
      unit: m?.unit ?? 'หน่วย',
    });
  }

  const aggBySymbol = new Map();
  for (const tx of txRows) {
    const cls = String(tx?.asset_class ?? '').trim().toUpperCase();
    if (!classSet.has(cls)) continue;
    const sym = String(tx?.symbol ?? '').trim().toUpperCase();
    if (!sym) continue;
    if (!aggBySymbol.has(sym)) {
      aggBySymbol.set(sym, {
        symbol: sym,
        asset_class: cls,
        netQuantity: 0,
        netCostThb: 0,
      });
    }
    const bucket = aggBySymbol.get(sym);
    const type = String(tx?.tx_type ?? '').trim().toUpperCase();
    const qty = toFiniteNumber(tx?.quantity) ?? 0;
    const totalThb = toFiniteNumber(tx?.total_amount_thb) ?? 0;
    if (ADD_TYPES.has(type)) {
      bucket.netQuantity += qty;
      bucket.netCostThb += totalThb;
    } else if (SUBTRACT_TYPES.has(type)) {
      bucket.netQuantity -= qty;
      bucket.netCostThb -= totalThb;
    }
  }

  const holdings = [];
  for (const [sym, agg] of aggBySymbol.entries()) {
    const master = masterBySymbol.get(sym);
    const netQuantity = Math.abs(agg.netQuantity) < QTY_EPSILON ? 0 : agg.netQuantity;
    if (netQuantity <= 0) continue;
    const netCostThb = agg.netCostThb;
    const avgCostThb = netQuantity > 0 ? netCostThb / netQuantity : 0;
    const priceInfo = latestPriceMap[sym] ?? null;
    const latestPriceThb =
      priceInfo?.price_thb ?? (agg.asset_class === 'COOP_SHARES' ? 10 : null);
    const marketValueThb = netQuantity * (latestPriceThb ?? 0);
    const unrealizedPnlThb = marketValueThb - netCostThb;
    const roiPct = netCostThb > 0 ? (unrealizedPnlThb / netCostThb) * 100 : 0;

    holdings.push({
      symbol: sym,
      asset_class: master?.asset_class ?? agg.asset_class,
      asset_name: master?.asset_name ?? sym,
      unit: master?.unit ?? 'หน่วย',
      netQuantity,
      avgCostThb,
      latestPriceThb,
      latestPriceDate: priceInfo?.price_date ?? null,
      netCostThb,
      marketValueThb,
      unrealizedPnlThb,
      roiPct,
    });
  }

  return holdings.sort((a, b) => b.marketValueThb - a.marketValueThb);
}

function buildTaxDeductionRows(rmfTransactions = [], insurancePayments = []) {
  const byYear = new Map();

  const ensureYear = (yr) => {
    if (!byYear.has(yr)) {
      byYear.set(yr, {
        taxYear: yr,
        rmfCount: 0,
        rmfThb: 0,
        insuranceCount: 0,
        insuranceThb: 0,
      });
    }
    return byYear.get(yr);
  };

  for (const tx of rmfTransactions) {
    const cls = String(tx?.asset_class ?? '').trim().toUpperCase();
    const type = String(tx?.tx_type ?? '').trim().toUpperCase();
    if (cls !== 'RMF' || type !== 'BUY' || tx?.is_tax_deductible !== true) continue;
    const yr = resolveYearFromRecord(tx?.tax_year, tx?.tx_date);
    if (yr === null) continue;
    const bucket = ensureYear(yr);
    bucket.rmfCount += 1;
    bucket.rmfThb += toFiniteNumber(tx?.total_amount_thb) ?? 0;
  }

  for (const pay of insurancePayments) {
    if (pay?.is_tax_deductible !== true) continue;
    const yr = resolveYearFromRecord(pay?.tax_year, pay?.payment_date);
    if (yr === null) continue;
    const bucket = ensureYear(yr);
    bucket.insuranceCount += 1;
    bucket.insuranceThb += toFiniteNumber(pay?.amount_thb) ?? 0;
  }

  return Array.from(byYear.values())
    .sort((a, b) => b.taxYear - a.taxYear)
    .map((item) => ({
      'ปีภาษี (ค.ศ.)': item.taxYear,
      'จำนวนครั้งซื้อ RMF': item.rmfCount,
      'ยอดซื้อ RMF (THB)': roundNum(item.rmfThb, 2),
      'จำนวนงวดประกันชีวิต': item.insuranceCount,
      'ยอดเบี้ยประกันชีวิต (THB)': roundNum(item.insuranceThb, 2),
      'ยอดลดหย่อนภาษีรวม (THB)': roundNum(item.rmfThb + item.insuranceThb, 2),
    }));
}

function formatHoldingRowsForStocks(holdingRows = []) {
  return holdingRows.map((row) => ({
    Symbol: row.symbol,
    ตลาด: row.market ?? '-',
    ชื่อบริษัท: row.companyName ?? '-',
    กลุ่มอุตสาหกรรม: row.sector ?? '-',
    สกุลเงิน: row.currency ?? '-',
    จำนวนหุ้น: roundNum(row.holdingAmount, 4),
    'ต้นทุนเฉลี่ย (THB)': roundNum(row.avgCost, 4),
    'ต้นทุนรวม (THB)': roundNum(row.costThb, 2),
    ราคาล่าสุด: roundNum(row.latestClose, 4),
    'มูลค่าปัจจุบัน (THB)': roundNum(row.marketValueThb, 2),
    'กำไร/ขาดทุน (THB)': roundNum(row.unrealizedPnlThb, 2),
    'ROI (%)': roundNum(row.roiPct, 2),
    'สัดส่วนพอร์ต (%)': roundNum(row.weightPct, 2),
  }));
}

/**
 * Read-only Full Wealth Report Builder (used on Total Wealth tab)
 * Fetches fresh data from all real Supabase tables and compiles 7 sheets + A4 Print sections.
 */
export async function buildFullWealthReport() {
  if (!supabase) {
    throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
  }

  const [
    wealthRes,
    snapshotsRes,
    tickersRes,
    latestStockDateRes,
    portfolioSummaryRes,
    otherMasterRes,
    otherTxRes,
    otherPricesRes,
    pvdRes,
    policiesRes,
    paymentsRes,
    otherCashRes,
  ] = await Promise.all([
    supabase
      .from('v_total_wealth_current')
      .select(
        'asset_class, total_cost_thb, current_value_thb, unrealized_pnl_thb, roi_pct, allocation_pct, last_price_date'
      ),
    supabase
      .from('total_wealth_snapshots')
      .select(
        'snapshot_date, stocks_thb, gold_thb, crypto_thb, rmf_ltf_thb, pvd_thb, cash_thb, total_wealth_thb'
      )
      .order('snapshot_date', { ascending: true }),
    supabase
      .from('watchlist_tickers')
      .select(
        'id, symbol, market, currency, company_name, sector, is_dr, holding_amount, avg_cost, avg_cost_local, target_upside, target_downside, dividend_yield, pe_ratio, pbv_ratio, market_cap, valuation_currency, portfolio_status, is_active'
      )
      .eq('is_active', true)
      .order('symbol', { ascending: true }),
    supabase
      .from('stock_prices')
      .select('trade_date')
      .order('trade_date', { ascending: false })
      .limit(1),
    supabase
      .from('portfolio_summary')
      .select(
        'id, realized_dividend_thb, tax_refund_thb, realized_cg_thb, total_realized_thb, fx_hkd_thb, fx_usd_thb, total_cost_thb, total_cash_thb, total_value_thb, unrealized_pnl_thb, updated_at'
      )
      .eq('id', 'main')
      .maybeSingle(),
    supabase.from('other_assets_master').select('*').eq('is_active', true),
    supabase
      .from('other_transactions')
      .select('*')
      .order('tx_date', { ascending: false })
      .order('id', { ascending: false }),
    supabase
      .from('other_asset_prices')
      .select('*')
      .order('price_date', { ascending: false }),
    supabase
      .from('pvd_logs')
      .select(
        'id, record_date, investment_plan, employee_contrib, employer_contrib, employee_benefit, employer_benefit, total_value, note'
      )
      .order('record_date', { ascending: false }),
    supabase
      .from('insurance_policies')
      .select(
        'id, policy_name, insurer, sum_assured, annual_premium, maturity_year, is_active, note'
      )
      .order('id', { ascending: true }),
    supabase
      .from('insurance_payments')
      .select(
        'id, policy_id, payment_date, amount_thb, tax_year, is_tax_deductible, note'
      )
      .order('payment_date', { ascending: false })
      .order('id', { ascending: false }),
    supabase
      .from('other_cash_balances')
      .select(
        'id, account_name, asset_group, currency, balance, fx_rate_thb, balance_thb, note, updated_at'
      )
      .order('id', { ascending: true }),
  ]);

  // Fetch recent stock_prices for latest close per active ticker (read-only)
  const latestTradeDate = latestStockDateRes?.data?.[0]?.trade_date ?? null;
  const cutoffDate = latestTradeDate ? subtractDaysFromDateString(latestTradeDate, 14) : null;
  let stockPriceRows = [];
  if (cutoffDate) {
    const spRes = await supabase
      .from('stock_prices')
      .select('ticker_id, trade_date, close_price')
      .gte('trade_date', cutoffDate)
      .order('trade_date', { ascending: false })
      .limit(2000);
    if (!spRes?.error && Array.isArray(spRes?.data)) {
      stockPriceRows = spRes.data;
    }
  }

  const latestCloseByTickerId = new Map();
  for (const sp of stockPriceRows) {
    if (!sp?.ticker_id || latestCloseByTickerId.has(sp.ticker_id)) continue;
    const closeNum = toFiniteNumber(sp?.close_price);
    if (closeNum !== null) {
      latestCloseByTickerId.set(sp.ticker_id, closeNum);
    }
  }

  const portfolioSummary = !portfolioSummaryRes?.error ? portfolioSummaryRes?.data ?? null : null;
  const activeTickers = Array.isArray(tickersRes?.data) ? tickersRes.data : [];
  const enrichedStocks = activeTickers.map((t) => ({
    ...t,
    holding_amount: toFiniteNumber(t?.holding_amount),
    avg_cost: toFiniteNumber(t?.avg_cost),
    avg_cost_local: toFiniteNumber(t?.avg_cost_local),
    latestClose: latestCloseByTickerId.get(t.id) ?? null,
  }));
  const stockAnalytics = buildPortfolioAnalytics(enrichedStocks, { portfolioSummary });

  // Latest prices for other assets
  const otherPriceMap = {};
  const rawOtherPrices = Array.isArray(otherPricesRes?.data) ? otherPricesRes.data : [];
  for (const row of rawOtherPrices) {
    const sym = String(row?.symbol ?? '').trim().toUpperCase();
    if (!sym || otherPriceMap[sym]) continue;
    const val = resolvePriceValue(row);
    if (val !== null) {
      otherPriceMap[sym] = {
        price_thb: val,
        price_date: row?.price_date ?? null,
      };
    }
  }

  const otherMaster = Array.isArray(otherMasterRes?.data) ? otherMasterRes.data : [];
  const otherTx = Array.isArray(otherTxRes?.data) ? otherTxRes.data : [];
  const pvdLogs = Array.isArray(pvdRes?.data) ? pvdRes.data : [];
  const policies = Array.isArray(policiesRes?.data) ? policiesRes.data : [];
  const payments = Array.isArray(paymentsRes?.data) ? paymentsRes.data : [];
  const otherCash = Array.isArray(otherCashRes?.data) ? otherCashRes.data : [];

  // 1. Summary Sheet (v_total_wealth_current + total_wealth_snapshots)
  const rawWealth = Array.isArray(wealthRes?.data) ? wealthRes.data : [];
  let totalCostAll = 0;
  let totalValueAll = 0;
  let totalPnlAll = 0;
  for (const w of rawWealth) {
    const c = toFiniteNumber(w?.total_cost_thb) ?? 0;
    const v = toFiniteNumber(w?.current_value_thb) ?? 0;
    const p = toFiniteNumber(w?.unrealized_pnl_thb) ?? v - c;
    totalCostAll += c;
    totalValueAll += v;
    totalPnlAll += p;
  }
  const totalRoiAll = totalCostAll > 0 ? (totalPnlAll / totalCostAll) * 100 : 0;

  const wealthSummaryRows = rawWealth
    .map((w) => {
      const cls = String(w?.asset_class ?? '').trim().toUpperCase();
      const cost = toFiniteNumber(w?.total_cost_thb) ?? 0;
      const val = toFiniteNumber(w?.current_value_thb) ?? 0;
      const pnl = toFiniteNumber(w?.unrealized_pnl_thb) ?? val - cost;
      const roi = toFiniteNumber(w?.roi_pct) ?? (cost > 0 ? (pnl / cost) * 100 : 0);
      const alloc =
        toFiniteNumber(w?.allocation_pct) ?? (totalValueAll > 0 ? (val / totalValueAll) * 100 : 0);
      return {
        หมวดข้อมูล: 'ภาพรวมปัจจุบัน',
        ประเภทสินทรัพย์: ASSET_CLASS_LABELS[cls] ?? cls,
        'เงินต้นรวม (THB)': roundNum(cost, 2),
        'มูลค่าปัจจุบัน (THB)': roundNum(val, 2),
        'กำไร/ขาดทุน (THB)': roundNum(pnl, 2),
        'ROI (%)': roundNum(roi, 2),
        'สัดส่วน (%)': roundNum(alloc, 2),
        วันที่อัปเดตล่าสุด: w?.last_price_date ?? '-',
      };
    })
    .sort((a, b) => (b['มูลค่าปัจจุบัน (THB)'] || 0) - (a['มูลค่าปัจจุบัน (THB)'] || 0));

  if (wealthSummaryRows.length > 0) {
    wealthSummaryRows.push({
      หมวดข้อมูล: 'รวมทั้งหมด',
      ประเภทสินทรัพย์: 'Total Net Worth',
      'เงินต้นรวม (THB)': roundNum(totalCostAll, 2),
      'มูลค่าปัจจุบัน (THB)': roundNum(totalValueAll, 2),
      'กำไร/ขาดทุน (THB)': roundNum(totalPnlAll, 2),
      'ROI (%)': roundNum(totalRoiAll, 2),
      'สัดส่วน (%)': totalValueAll > 0 ? 100 : 0,
      วันที่อัปเดตล่าสุด: '-',
    });
  }

  const rawSnapshots = Array.isArray(snapshotsRes?.data) ? snapshotsRes.data : [];
  const snapshotRows = rawSnapshots.map((s) => ({
    หมวดข้อมูล: 'Snapshot รายเดือน',
    ประเภทสินทรัพย์: s?.snapshot_date ?? '-',
    'เงินต้นรวม (THB)': '',
    'มูลค่าปัจจุบัน (THB)': roundNum(s?.total_wealth_thb, 2),
    'กำไร/ขาดทุน (THB)': '',
    'ROI (%)': '',
    'สัดส่วน (%)': '',
    วันที่อัปเดตล่าสุด: `หุ้น ${formatNumber(s?.stocks_thb, 0)} | เงินสด ${formatNumber(
      s?.cash_thb,
      0
    )} | ทอง ${formatNumber(s?.gold_thb, 0)} | Crypto ${formatNumber(
      s?.crypto_thb,
      0
    )} | RMF/LTF ${formatNumber(s?.rmf_ltf_thb, 0)} | PVD ${formatNumber(s?.pvd_thb, 0)}`,
  }));

  const summarySheetRows = [...wealthSummaryRows, ...snapshotRows];

  // 2. Stocks Sheet
  const stocksSheetRows = formatHoldingRowsForStocks(stockAnalytics.holdingRows);

  // 3. Crypto_Gold Sheet
  const cgHoldings = computeOtherHoldings(otherMaster, otherTx, otherPriceMap, [
    'CRYPTO',
    'GOLD_TH',
  ]);
  const cgTx = otherTx.filter((t) => {
    const cls = String(t?.asset_class ?? '').trim().toUpperCase();
    return cls === 'CRYPTO' || cls === 'GOLD_TH';
  });
  const cryptoGoldSheetRows = [
    ...cgHoldings.map((h) => ({
      ส่วนข้อมูล: 'ถือครองปัจจุบัน',
      วันที่: h.latestPriceDate ?? '-',
      ประเภท: h.asset_class,
      Symbol: h.symbol,
      รายการ: h.asset_name,
      จำนวน: roundNum(h.netQuantity, h.asset_class === 'CRYPTO' ? 8 : 4),
      'ราคา/ต้นทุนเฉลี่ย': roundNum(h.avgCostThb, 4),
      'มูลค่า/ยอดรวม (THB)': roundNum(h.marketValueThb, 2),
      'กำไร/ขาดทุน (THB)': roundNum(h.unrealizedPnlThb, 2),
      หมายเหตุ: `ราคาล่าสุด ฿${formatNumber(h.latestPriceThb, 2)} | ROI ${formatPercent(h.roiPct)}`,
    })),
    ...cgTx.map((t) => ({
      ส่วนข้อมูล: 'ประวัติซื้อ-ขาย',
      วันที่: t?.tx_date ?? '-',
      ประเภท: `${t?.asset_class ?? ''} (${t?.tx_type ?? ''})`,
      Symbol: t?.symbol ?? '-',
      รายการ: t?.exchange ?? '-',
      จำนวน: roundNum(t?.quantity, 8),
      'ราคา/ต้นทุนเฉลี่ย': roundNum(t?.price_per_unit, 4),
      'มูลค่า/ยอดรวม (THB)': roundNum(t?.total_amount_thb, 2),
      'กำไร/ขาดทุน (THB)': '',
      หมายเหตุ: t?.note ?? '',
    })),
  ];

  // 4. RMF_LTF_PVD Sheet
  const fundHoldings = computeOtherHoldings(otherMaster, otherTx, otherPriceMap, ['RMF', 'LTF']);
  const fundTx = otherTx.filter((t) => {
    const cls = String(t?.asset_class ?? '').trim().toUpperCase();
    return cls === 'RMF' || cls === 'LTF';
  });
  const rmfLtfPvdSheetRows = [
    ...fundHoldings.map((h) => ({
      ส่วนข้อมูล: 'กองทุนถือครอง',
      วันที่: h.latestPriceDate ?? '-',
      ประเภท: h.asset_class,
      กองทุนหรือแผน: `${h.symbol} — ${h.asset_name}`,
      จำนวนหน่วย: roundNum(h.netQuantity, 4),
      'เงินต้น (THB)': roundNum(h.netCostThb, 2),
      'มูลค่าปัจจุบัน (THB)': roundNum(h.marketValueThb, 2),
      'กำไร/ผลประโยชน์ (THB)': roundNum(h.unrealizedPnlThb, 2),
      หมายเหตุ: `ROI ${formatPercent(h.roiPct)}`,
    })),
    ...fundTx.map((t) => ({
      ส่วนข้อมูล: 'ประวัติกองทุน',
      วันที่: t?.tx_date ?? '-',
      ประเภท: `${t?.asset_class ?? ''} (${t?.tx_type ?? ''})`,
      กองทุนหรือแผน: t?.symbol ?? '-',
      จำนวนหน่วย: roundNum(t?.quantity, 4),
      'เงินต้น (THB)': roundNum(t?.total_amount_thb, 2),
      'มูลค่าปัจจุบัน (THB)': '',
      'กำไร/ผลประโยชน์ (THB)': '',
      หมายเหตุ: `${t?.is_tax_deductible ? `ลดหย่อน ${t?.tax_year ?? ''} ` : ''}${t?.note ?? ''}`.trim(),
    })),
    ...pvdLogs.map((l) => {
      const principal =
        (toFiniteNumber(l?.employee_contrib) ?? 0) + (toFiniteNumber(l?.employer_contrib) ?? 0);
      const benefit =
        (toFiniteNumber(l?.employee_benefit) ?? 0) + (toFiniteNumber(l?.employer_benefit) ?? 0);
      const total = toFiniteNumber(l?.total_value) ?? principal + benefit;
      return {
        ส่วนข้อมูล: 'ประวัติ PVD',
        วันที่: l?.record_date ?? '-',
        ประเภท: 'PVD',
        กองทุนหรือแผน: l?.investment_plan || 'ไม่ระบุแผน',
        จำนวนหน่วย: '',
        'เงินต้น (THB)': roundNum(principal, 2),
        'มูลค่าปัจจุบัน (THB)': roundNum(total, 2),
        'กำไร/ผลประโยชน์ (THB)': roundNum(benefit, 2),
        หมายเหตุ: l?.note ?? '',
      };
    }),
  ];

  // 5. Coop_Insurance Sheet
  const coopTx = otherTx.filter(
    (t) => String(t?.asset_class ?? '').trim().toUpperCase() === 'COOP_SHARES'
  );
  const policyById = new Map();
  const paidByPolicyId = new Map();
  for (const p of payments) {
    const pid = p?.policy_id;
    if (pid !== null && pid !== undefined) {
      paidByPolicyId.set(pid, (paidByPolicyId.get(pid) ?? 0) + (toFiniteNumber(p?.amount_thb) ?? 0));
    }
  }
  for (const pol of policies) {
    if (pol?.id !== null && pol?.id !== undefined) {
      policyById.set(pol.id, pol);
    }
  }
  const coopInsuranceSheetRows = [
    ...coopTx.map((t) => ({
      ส่วนข้อมูล: 'หุ้นสหกรณ์',
      วันที่: t?.tx_date ?? '-',
      รายการ: `COOP_SHARES (${t?.tx_type ?? 'BUY'})`,
      หน่วยงานหรือบริษัท: 'สหกรณ์ออมทรัพย์',
      'จำนวน/ทุนประกัน': roundNum(t?.quantity, 2),
      'ยอดเงิน (THB)': roundNum(t?.total_amount_thb, 2),
      ลดหย่อนภาษี: '-',
      หมายเหตุ: t?.note ?? '',
    })),
    ...policies.map((pol) => ({
      ส่วนข้อมูล: 'กรมธรรม์ประกันชีวิต',
      วันที่: pol?.maturity_year ? `ครบกำหนด ${pol.maturity_year}` : '-',
      รายการ: pol?.policy_name ?? '-',
      หน่วยงานหรือบริษัท: pol?.insurer ?? '-',
      'จำนวน/ทุนประกัน': roundNum(pol?.sum_assured, 2),
      'ยอดเงิน (THB)': roundNum(paidByPolicyId.get(pol.id) ?? 0, 2),
      ลดหย่อนภาษี: `เบี้ยรายปี ฿${formatNumber(pol?.annual_premium, 2)}`,
      หมายเหตุ: pol?.note ?? '',
    })),
    ...payments.map((pay) => {
      const pol = policyById.get(pay?.policy_id);
      return {
        ส่วนข้อมูล: 'ประวัติจ่ายเบี้ยประกัน',
        วันที่: pay?.payment_date ?? '-',
        รายการ: pol?.policy_name ?? `กรมธรรม์ #${pay?.policy_id ?? ''}`,
        หน่วยงานหรือบริษัท: pol?.insurer ?? '-',
        'จำนวน/ทุนประกัน': '',
        'ยอดเงิน (THB)': roundNum(pay?.amount_thb, 2),
        ลดหย่อนภาษี: pay?.is_tax_deductible ? `ลดหย่อน ${pay?.tax_year ?? ''}` : 'ไม่ลดหย่อน',
        หมายเหตุ: pay?.note ?? '',
      };
    }),
  ];

  // 6. Cash Sheet
  const stockCashThb = toFiniteNumber(portfolioSummary?.total_cash_thb) ?? 0;
  const cashSheetRows = [
    {
      แหล่งเงินสด: 'เงินสดพอร์ตหุ้น (portfolio_summary)',
      พอร์ต: 'STOCKS',
      สกุลเงิน: 'THB',
      ยอดคงเหลือ: roundNum(stockCashThb, 2),
      'เรต (THB)': 1,
      'ยอดเทียบเท่า (THB)': roundNum(stockCashThb, 2),
      หมายเหตุ: portfolioSummary?.updated_at
        ? `อัปเดต ${String(portfolioSummary.updated_at).slice(0, 10)}`
        : '',
    },
    ...otherCash.map((acc) => {
      const bal = toFiniteNumber(acc?.balance) ?? 0;
      const fx = toFiniteNumber(acc?.fx_rate_thb) ?? 1;
      const thb = toFiniteNumber(acc?.balance_thb) ?? bal * fx;
      return {
        แหล่งเงินสด: acc?.account_name ?? '-',
        พอร์ต: acc?.asset_group ?? '-',
        สกุลเงิน: acc?.currency ?? 'THB',
        ยอดคงเหลือ: roundNum(bal, 4),
        'เรต (THB)': roundNum(fx, 4),
        'ยอดเทียบเท่า (THB)': roundNum(thb, 2),
        หมายเหตุ: acc?.note ?? '',
      };
    }),
  ];

  // 7. Tax_Deduction Sheet
  const taxDeductionSheetRows = buildTaxDeductionRows(fundTx, payments);

  const sheets = [
    { sheetName: 'Summary', rows: summarySheetRows },
    { sheetName: 'Stocks', rows: stocksSheetRows },
    { sheetName: 'Crypto_Gold', rows: cryptoGoldSheetRows },
    { sheetName: 'RMF_LTF_PVD', rows: rmfLtfPvdSheetRows },
    { sheetName: 'Coop_Insurance', rows: coopInsuranceSheetRows },
    { sheetName: 'Cash', rows: cashSheetRows },
    { sheetName: 'Tax_Deduction', rows: taxDeductionSheetRows },
  ];

  // A4 Print Report sections (clean readable tables for PDF)
  const printSections = [
    {
      title: '1. สรุปสัดส่วนความมั่งคั่งรายประเภทสินทรัพย์ (Asset Allocation)',
      columns: ['ประเภทสินทรัพย์', 'เงินต้นรวม (THB)', 'มูลค่าปัจจุบัน (THB)', 'กำไร/ขาดทุน (THB)', 'ROI (%)', 'สัดส่วน (%)'],
      rows: wealthSummaryRows.map((r) => [
        r['ประเภทสินทรัพย์'],
        formatThbAmount(r['เงินต้นรวม (THB)']),
        formatThbAmount(r['มูลค่าปัจจุบัน (THB)']),
        formatSignedThbAmount(r['กำไร/ขาดทุน (THB)']),
        formatPercent(r['ROI (%)']),
        `${formatNumber(r['สัดส่วน (%)'], 2)}%`,
      ]),
      alignRightCols: [1, 2, 3, 4, 5],
    },
    {
      title: '2. พอร์ตหุ้นที่ถือครอง (Stocks)',
      columns: ['Symbol', 'ตลาด', 'จำนวนหุ้น', 'ต้นทุนรวม (THB)', 'มูลค่าปัจจุบัน (THB)', 'กำไร/ขาดทุน (THB)', 'สัดส่วน (%)'],
      rows: stockAnalytics.holdingRows.map((r) => [
        r.symbol,
        r.market ?? '-',
        formatNumber(r.holdingAmount, Number.isInteger(r.holdingAmount) ? 0 : 2),
        formatThbAmount(r.costThb),
        formatThbAmount(r.marketValueThb),
        formatSignedThbAmount(r.unrealizedPnlThb),
        r.weightPct !== null ? `${formatNumber(r.weightPct, 2)}%` : '-',
      ]),
      alignRightCols: [2, 3, 4, 5, 6],
    },
    {
      title: '3. พอร์ต Crypto & ทองคำแท่ง (Holdings)',
      columns: ['Symbol', 'ประเภท', 'จำนวน', 'ต้นทุนรวม (THB)', 'มูลค่าปัจจุบัน (THB)', 'กำไร/ขาดทุน (THB)'],
      rows: cgHoldings.map((h) => [
        h.symbol,
        h.asset_class,
        `${formatNumber(h.netQuantity, h.asset_class === 'CRYPTO' ? 6 : 2)} ${h.unit}`,
        formatThbAmount(h.netCostThb),
        formatThbAmount(h.marketValueThb),
        formatSignedThbAmount(h.unrealizedPnlThb),
      ]),
      alignRightCols: [2, 3, 4, 5],
    },
    {
      title: '4. กองทุน RMF / LTF & กองทุนสำรองเลี้ยงชีพ (PVD)',
      columns: ['รายการ', 'ประเภท', 'เงินต้น (THB)', 'มูลค่าปัจจุบัน (THB)', 'กำไร/ผลประโยชน์ (THB)'],
      rows: [
        ...fundHoldings.map((h) => [
          `${h.symbol} (${h.asset_name})`,
          h.asset_class,
          formatThbAmount(h.netCostThb),
          formatThbAmount(h.marketValueThb),
          formatSignedThbAmount(h.unrealizedPnlThb),
        ]),
        ...(pvdLogs[0]
          ? [
              [
                `PVD (${pvdLogs[0].investment_plan || 'ล่าสุด'}) — ${formatDateTH(pvdLogs[0].record_date)}`,
                'PVD',
                formatThbAmount(
                  (toFiniteNumber(pvdLogs[0].employee_contrib) ?? 0) +
                    (toFiniteNumber(pvdLogs[0].employer_contrib) ?? 0)
                ),
                formatThbAmount(pvdLogs[0].total_value),
                formatSignedThbAmount(
                  (toFiniteNumber(pvdLogs[0].employee_benefit) ?? 0) +
                    (toFiniteNumber(pvdLogs[0].employer_benefit) ?? 0)
                ),
              ],
            ]
          : []),
      ],
      alignRightCols: [2, 3, 4],
    },
    {
      title: '5. เงินสดรอลงทุนทั้งหมด (Cash Balances)',
      columns: ['บัญชี / แหล่งเงินสด', 'พอร์ต', 'ยอดคงเหลือ', 'ยอดเทียบเท่า (THB)'],
      rows: cashSheetRows.map((c) => [
        c['แหล่งเงินสด'],
        c['พอร์ต'],
        `${formatNumber(c['ยอดคงเหลือ'], 2)} ${c['สกุลเงิน']}`,
        formatThbAmount(c['ยอดเทียบเท่า (THB)']),
      ]),
      alignRightCols: [2, 3],
    },
    {
      title: '6. สหกรณ์ออมทรัพย์ & กรมธรรม์ประกันชีวิต',
      columns: ['กรมธรรม์ / รายการ', 'บริษัท / หน่วยงาน', 'ทุนประกัน (THB)', 'เบี้ยสะสมจ่ายแล้ว (THB)', 'ครบกำหนด'],
      rows: policies.map((pol) => [
        pol?.policy_name ?? '-',
        pol?.insurer || '-',
        formatThbAmount(pol?.sum_assured),
        formatThbAmount(paidByPolicyId.get(pol.id) ?? 0),
        pol?.maturity_year ?? '-',
      ]),
      alignRightCols: [2, 3, 4],
    },
    {
      title: '7. สรุปยอดลดหย่อนภาษีรายปี (RMF + ประกันชีวิต)',
      columns: ['ปีภาษี', 'ยอดซื้อ RMF (THB)', 'ยอดเบี้ยประกันชีวิต (THB)', 'ยอดลดหย่อนรวม (THB)'],
      rows: taxDeductionSheetRows.map((t) => [
        String(t['ปีภาษี (ค.ศ.)']),
        formatThbAmount(t['ยอดซื้อ RMF (THB)']),
        formatThbAmount(t['ยอดเบี้ยประกันชีวิต (THB)']),
        formatThbAmount(t['ยอดลดหย่อนภาษีรวม (THB)']),
      ]),
      alignRightCols: [1, 2, 3],
    },
  ];

  return {
    title: 'รายงานสรุปความมั่งคั่งสุทธิฉบับเต็ม (Total Wealth Report)',
    subtitle: 'รวบรวมข้อมูลสินทรัพย์ทั้งหมด: พอร์ตหุ้น, เงินสด, ทองคำ, Crypto, RMF/LTF, PVD, หุ้นสหกรณ์ และประกันชีวิต',
    filenameBase: 'Total_Wealth_Full_Report',
    generatedAt: getBangkokDateTimeString(),
    kpis: [
      { label: 'Net Worth รวม (THB)', value: formatThbAmount(totalValueAll) },
      { label: 'เงินต้นรวม (THB)', value: formatThbAmount(totalCostAll) },
      {
        label: 'กำไร/ขาดทุนสุทธิ (THB)',
        value: formatSignedThbAmount(totalPnlAll),
        tone: totalPnlAll >= 0 ? 'positive' : 'negative',
      },
      {
        label: 'ROI รวม (%)',
        value: formatPercent(totalRoiAll),
        tone: totalRoiAll >= 0 ? 'positive' : 'negative',
      },
    ],
    sheets,
    csvRows: wealthSummaryRows,
    printSections,
  };
}

/**
 * Tab 2: Stocks Report (Read-only from existing dashboard state)
 */
export function buildStocksTabReport({ stocks = [], portfolioSummary = null }) {
  const analytics = buildPortfolioAnalytics(stocks, { portfolioSummary });
  const holdingRowsFormatted = formatHoldingRowsForStocks(analytics.holdingRows);

  const totalCostThb =
    toFiniteNumber(portfolioSummary?.total_cost_thb) ?? analytics.summary.totalCostThb ?? 0;
  const totalCashThb = toFiniteNumber(portfolioSummary?.total_cash_thb) ?? 0;
  const totalMarketValueThb = analytics.summary.totalMarketValueThb ?? 0;
  const totalUnrealizedPnlThb = analytics.summary.totalUnrealizedPnlThb ?? 0;
  const totalRoiPct = analytics.summary.totalRoiPct ?? 0;

  const summarySheetRows = [
    { รายการ: 'มูลค่าหุ้นปัจจุบันรวม (THB)', ค่า: roundNum(totalMarketValueThb, 2) },
    { รายการ: 'เงินลงทุนรวม (Total Cost THB)', ค่า: roundNum(totalCostThb, 2) },
    { รายการ: 'เงินสดคงเหลือพอร์ตหุ้น (Total Cash THB)', ค่า: roundNum(totalCashThb, 2) },
    { รายการ: 'กำไร/ขาดทุนที่ยังไม่รับรู้ (THB)', ค่า: roundNum(totalUnrealizedPnlThb, 2) },
    { รายการ: 'ROI (%)', ค่า: roundNum(totalRoiPct, 2) },
    {
      รายการ: 'ผลตอบแทนที่รับรู้แล้วรวม (Realized THB)',
      ค่า: roundNum(portfolioSummary?.total_realized_thb ?? 0, 2),
    },
    { รายการ: 'จำนวนหุ้นที่ถือครอง (ตัว)', ค่า: analytics.summary.holdingCount },
  ];

  return {
    title: 'รายงานพอร์ตหุ้น (Stock Portfolio Report)',
    subtitle: `สรุปมูลค่าพอร์ตและรายชื่อหลักทรัพย์ที่ถือครอง (${analytics.summary.holdingCount} หลักทรัพย์)`,
    filenameBase: 'Stocks_Portfolio_Report',
    generatedAt: getBangkokDateTimeString(),
    kpis: [
      { label: 'มูลค่าหุ้นปัจจุบัน (THB)', value: formatThbAmount(totalMarketValueThb) },
      { label: 'เงินลงทุนรวม (THB)', value: formatThbAmount(totalCostThb) },
      { label: 'เงินสดคงเหลือ (THB)', value: formatThbAmount(totalCashThb) },
      {
        label: 'Unrealized P&L / ROI',
        value: `${formatSignedThbAmount(totalUnrealizedPnlThb)} (${formatPercent(totalRoiPct)})`,
        tone: totalUnrealizedPnlThb >= 0 ? 'positive' : 'negative',
      },
    ],
    sheets: [
      { sheetName: 'Stocks_Holdings', rows: holdingRowsFormatted },
      { sheetName: 'Stocks_Summary', rows: summarySheetRows },
    ],
    csvRows: holdingRowsFormatted,
    printSections: [
      {
        title: 'รายชื่อหุ้นที่ถือครองปัจจุบัน',
        columns: [
          'Symbol',
          'ตลาด',
          'จำนวนหุ้น',
          'ต้นทุนเฉลี่ย (THB)',
          'ต้นทุนรวม (THB)',
          'มูลค่าปัจจุบัน (THB)',
          'กำไร/ขาดทุน (THB)',
          'ROI%',
        ],
        rows: analytics.holdingRows.map((r) => [
          r.symbol,
          r.market ?? '-',
          formatNumber(r.holdingAmount, Number.isInteger(r.holdingAmount) ? 0 : 2),
          formatThbAmount(r.avgCost),
          formatThbAmount(r.costThb),
          formatThbAmount(r.marketValueThb),
          formatSignedThbAmount(r.unrealizedPnlThb),
          r.roiPct !== null ? formatPercent(r.roiPct) : '-',
        ]),
        alignRightCols: [2, 3, 4, 5, 6, 7],
      },
    ],
  };
}

/**
 * Tab 3: Crypto & Gold Report
 */
export function buildCryptoGoldTabReport({
  holdings = [],
  transactions = [],
  cashAccounts = [],
  totalCashThb = 0,
  filteredSummary = {},
}) {
  const holdingsRows = holdings.map((h) => ({
    Symbol: h.symbol,
    ประเภท: h.asset_class,
    ชื่อสินทรัพย์: h.asset_name,
    หน่วย: h.unit,
    จำนวนถือครอง: roundNum(h.netQuantity, h.asset_class === 'CRYPTO' ? 8 : 4),
    'ต้นทุนเฉลี่ย (THB)': roundNum(h.avgCostThb, 2),
    'ราคาล่าสุด (THB)': roundNum(h.latestPriceThb, 2),
    'เงินต้นรวม (THB)': roundNum(h.netCostThb, 2),
    'มูลค่าปัจจุบัน (THB)': roundNum(h.marketValueThb, 2),
    'กำไร/ขาดทุน (THB)': roundNum(h.unrealizedPnlThb, 2),
    'ROI (%)': roundNum(h.roiPct, 2),
  }));

  const txRows = transactions.map((tx) => ({
    วันที่: tx.tx_date ?? '-',
    ประเภท: tx.tx_type,
    หมวด: tx.asset_class,
    Symbol: tx.symbol,
    กระดาน: tx.exchange ?? '-',
    จำนวน: roundNum(tx.quantity, 8),
    'ราคาต่อหน่วย': roundNum(tx.price_per_unit, 4),
    สกุลเงิน: tx.tx_currency ?? 'THB',
    'เรต THB/USDT': roundNum(tx.fx_rate_thb ?? 1, 4),
    'ค่าธรรมเนียม (THB)': roundNum(tx.fee, 2),
    'ยอดรวม (THB)': roundNum(tx.total_amount_thb, 2),
    หมายเหตุ: tx.note ?? '',
  }));

  const cashRows = cashAccounts.map((acc) => ({
    ชื่อบัญชี: acc.account_name,
    พอร์ต: acc.asset_group,
    สกุลเงิน: acc.currency,
    ยอดคงเหลือ: roundNum(acc.balance, 4),
    'เรต (THB)': roundNum(acc.fx_rate_thb, 4),
    'ยอดเทียบเท่า (THB)': roundNum(acc.balance_thb, 2),
    หมายเหตุ: acc.note ?? '',
  }));

  const totalVal = filteredSummary?.totalValueThb ?? 0;
  const totalCost = filteredSummary?.totalCostThb ?? 0;
  const totalPnl = filteredSummary?.totalPnlThb ?? 0;

  return {
    title: 'รายงานพอร์ต Crypto & ทองคำแท่ง',
    subtitle: 'สรุปยอดถือครอง, เงินสดรอลงทุน และประวัติการซื้อ-ขาย',
    filenameBase: 'Crypto_Gold_Report',
    generatedAt: getBangkokDateTimeString(),
    kpis: [
      { label: 'มูลค่าถือครองรวม (THB)', value: formatThbAmount(totalVal) },
      { label: 'เงินต้นรวม (THB)', value: formatThbAmount(totalCost) },
      {
        label: 'กำไร/ขาดทุน (THB)',
        value: formatSignedThbAmount(totalPnl),
        tone: totalPnl >= 0 ? 'positive' : 'negative',
      },
      { label: 'เงินสดรอลงทุน (THB)', value: formatThbAmount(totalCashThb) },
    ],
    sheets: [
      { sheetName: 'Holdings', rows: holdingsRows },
      { sheetName: 'Transactions', rows: txRows },
      { sheetName: 'Cash_Balances', rows: cashRows },
    ],
    csvRows: holdingsRows,
    printSections: [
      {
        title: '1. พอร์ตถือครอง Crypto & ทองคำแท่ง',
        columns: ['Symbol', 'ประเภท', 'จำนวนถือครอง', 'ต้นทุนรวม (THB)', 'มูลค่าปัจจุบัน (THB)', 'กำไร/ขาดทุน (THB)', 'ROI%'],
        rows: holdings.map((h) => [
          h.symbol,
          h.asset_class,
          `${formatNumber(h.netQuantity, h.asset_class === 'CRYPTO' ? 6 : 2)} ${h.unit}`,
          formatThbAmount(h.netCostThb),
          formatThbAmount(h.marketValueThb),
          formatSignedThbAmount(h.unrealizedPnlThb),
          formatPercent(h.roiPct),
        ]),
        alignRightCols: [2, 3, 4, 5, 6],
      },
      {
        title: '2. บัญชีเงินสดรอลงทุน',
        columns: ['ชื่อบัญชี', 'พอร์ต', 'ยอดคงเหลือ', 'ยอดเทียบเท่า (THB)', 'หมายเหตุ'],
        rows: cashAccounts.map((acc) => [
          acc.account_name,
          acc.asset_group,
          `${formatNumber(acc.balance, 2)} ${acc.currency}`,
          formatThbAmount(acc.balance_thb),
          acc.note || '-',
        ]),
        alignRightCols: [2, 3],
      },
      {
        title: '3. ประวัติซื้อ-ขายล่าสุด',
        columns: ['วันที่', 'ประเภท', 'Symbol', 'จำนวน', 'ยอดรวม (THB)', 'หมายเหตุ'],
        rows: transactions.slice(0, 40).map((tx) => [
          formatDateTH(tx.tx_date),
          tx.tx_type,
          tx.symbol,
          formatNumber(tx.quantity, tx.asset_class === 'CRYPTO' ? 6 : 2),
          formatThbAmount(tx.total_amount_thb),
          tx.note || '-',
        ]),
        alignRightCols: [3, 4],
      },
    ],
  };
}

/**
 * Tab 4: RMF / LTF & PVD Report
 */
export function buildRetirementTabReport({
  holdings = [],
  transactions = [],
  fundSummary = {},
  pvdLogs = [],
  latestPvdLog = null,
  insurancePayments = [],
}) {
  const holdingsRows = holdings.map((h) => ({
    รหัสกองทุน: h.symbol,
    ประเภท: h.asset_class,
    ชื่อกองทุน: h.asset_name,
    จำนวนหน่วย: roundNum(h.netQuantity, 4),
    'ต้นทุนเฉลี่ย (THB)': roundNum(h.avgCostThb, 4),
    'NAV ล่าสุด (THB)': roundNum(h.latestPriceThb, 4),
    'เงินต้นรวม (THB)': roundNum(h.netCostThb, 2),
    'มูลค่าปัจจุบัน (THB)': roundNum(h.marketValueThb, 2),
    'กำไร/ขาดทุน (THB)': roundNum(h.unrealizedPnlThb, 2),
    'ROI (%)': roundNum(h.roiPct, 2),
  }));

  const txRows = transactions.map((tx) => ({
    วันที่: tx.tx_date ?? '-',
    ประเภท: tx.tx_type,
    หมวด: tx.asset_class,
    กองทุน: tx.symbol,
    จำนวนหน่วย: roundNum(tx.quantity, 4),
    'NAV (THB)': roundNum(tx.price_per_unit, 4),
    'ค่าธรรมเนียม (THB)': roundNum(tx.fee, 2),
    'ยอดรวม (THB)': roundNum(tx.total_amount_thb, 2),
    ปีภาษี: tx.tax_year ?? '',
    ลดหย่อนภาษี: tx.is_tax_deductible ? 'ใช่' : 'ไม่ใช่',
    หมายเหตุ: tx.note ?? '',
  }));

  const pvdRows = pvdLogs.map((log) => ({
    วันที่รายงาน: log.record_date ?? '-',
    แผนการลงทุน: log.investment_plan || '-',
    'เงินสะสมพนักงาน (THB)': roundNum(log.employee_contrib, 2),
    'เงินสมทบนายจ้าง (THB)': roundNum(log.employer_contrib, 2),
    'ผลประโยชน์สะสม (THB)': roundNum(log.employee_benefit + log.employer_benefit, 2),
    'มูลค่ารวม (THB)': roundNum(log.total_value, 2),
    หมายเหตุ: log.note ?? '',
  }));

  const taxRows = buildTaxDeductionRows(transactions, insurancePayments);

  const pvdTotalVal = latestPvdLog?.total_value ?? 0;

  return {
    title: 'รายงานกองทุนลดหย่อนภาษี RMF / LTF & PVD',
    subtitle: 'สรุปพอร์ตกองทุน RMF/LTF, กองทุนสำรองเลี้ยงชีพ (PVD) และสรุปลดหย่อนภาษีรายปี',
    filenameBase: 'RMF_LTF_PVD_Report',
    generatedAt: getBangkokDateTimeString(),
    kpis: [
      { label: 'มูลค่า RMF / LTF (THB)', value: formatThbAmount(fundSummary?.totalValueThb ?? 0) },
      { label: 'เงินต้น RMF / LTF (THB)', value: formatThbAmount(fundSummary?.totalCostThb ?? 0) },
      {
        label: 'กำไร/ขาดทุน RMF / LTF',
        value: formatSignedThbAmount(fundSummary?.totalPnlThb ?? 0),
        tone: (fundSummary?.totalPnlThb ?? 0) >= 0 ? 'positive' : 'negative',
      },
      { label: 'มูลค่า PVD ล่าสุด (THB)', value: formatThbAmount(pvdTotalVal) },
    ],
    sheets: [
      { sheetName: 'RMF_LTF_Holdings', rows: holdingsRows },
      { sheetName: 'RMF_LTF_Transactions', rows: txRows },
      { sheetName: 'PVD_History', rows: pvdRows },
      { sheetName: 'Tax_Deduction', rows: taxRows },
    ],
    csvRows: taxRows.length > 0 ? taxRows : holdingsRows,
    printSections: [
      {
        title: '1. สรุปยอดลดหย่อนภาษีรายปี (RMF + ประกันชีวิต)',
        columns: ['ปีภาษี', 'ยอดซื้อ RMF (THB)', 'ยอดเบี้ยประกันชีวิต (THB)', 'ยอดลดหย่อนรวม (THB)'],
        rows: taxRows.map((t) => [
          String(t['ปีภาษี (ค.ศ.)']),
          formatThbAmount(t['ยอดซื้อ RMF (THB)']),
          formatThbAmount(t['ยอดเบี้ยประกันชีวิต (THB)']),
          formatThbAmount(t['ยอดลดหย่อนภาษีรวม (THB)']),
        ]),
        alignRightCols: [1, 2, 3],
      },
      {
        title: '2. กองทุน RMF / LTF ที่ถือครอง',
        columns: ['กองทุน', 'ประเภท', 'จำนวนหน่วย', 'เงินต้น (THB)', 'มูลค่าปัจจุบัน (THB)', 'กำไร/ขาดทุน (THB)'],
        rows: holdings.map((h) => [
          h.symbol,
          h.asset_class,
          formatNumber(h.netQuantity, 4),
          formatThbAmount(h.netCostThb),
          formatThbAmount(h.marketValueThb),
          formatSignedThbAmount(h.unrealizedPnlThb),
        ]),
        alignRightCols: [2, 3, 4, 5],
      },
      {
        title: '3. ประวัติการอัปเดต PVD รายเดือน',
        columns: ['วันที่', 'แผนการลงทุน', 'เงินสะสมพนักงาน', 'เงินสมทบนายจ้าง', 'ผลประโยชน์สะสม', 'มูลค่ารวม (THB)'],
        rows: pvdLogs.slice(0, 24).map((l) => [
          formatDateTH(l.record_date),
          l.investment_plan || '-',
          formatThbAmount(l.employee_contrib),
          formatThbAmount(l.employer_contrib),
          formatSignedThbAmount(l.employee_benefit + l.employer_benefit),
          formatThbAmount(l.total_value),
        ]),
        alignRightCols: [2, 3, 4, 5],
      },
    ],
  };
}

/**
 * Tab 5: Coop Shares & Life Insurance Report
 */
export function buildCoopInsuranceTabReport({
  coopMetrics = {},
  coopTransactions = [],
  policies = [],
  payments = [],
  totalPaidThb = 0,
  totalSumAssuredThb = 0,
}) {
  const coopRows = coopTransactions.map((tx) => ({
    วันที่: tx.tx_date ?? '-',
    ประเภท: tx.tx_type,
    จำนวนหุ้น: roundNum(tx.quantity, 2),
    'ราคาต่อหุ้น (THB)': roundNum(tx.price_per_unit, 2),
    'ยอดรวม (THB)': roundNum(tx.total_amount_thb, 2),
    หมายเหตุ: tx.note ?? '',
  }));

  const policyRows = policies.map((pol) => ({
    ชื่อแผนประกัน: pol.policy_name,
    บริษัทประกัน: pol.insurer || '-',
    'ทุนประกัน (THB)': roundNum(pol.sum_assured, 2),
    'เบี้ยรายปี (THB)': roundNum(pol.annual_premium, 2),
    'เบี้ยสะสมที่จ่ายไปแล้ว (THB)': roundNum(pol.paidTotalThb, 2),
    ปีที่ครบกำหนด: pol.maturity_year ?? '-',
    หมายเหตุ: pol.note ?? '',
  }));

  const paymentRows = payments.map((pay) => ({
    วันที่จ่าย: pay.payment_date ?? '-',
    กรมธรรม์: pay.policy_name,
    บริษัท: pay.insurer || '-',
    'ยอดจ่าย (THB)': roundNum(pay.amount_thb, 2),
    ปีภาษี: pay.tax_year ?? '',
    ลดหย่อนภาษี: pay.is_tax_deductible ? 'ใช่' : 'ไม่ใช่',
    หมายเหตุ: pay.note ?? '',
  }));

  return {
    title: 'รายงานหุ้นสหกรณ์ออมทรัพย์ & ประกันชีวิต',
    subtitle: 'สรุปยอดหุ้นสหกรณ์, กรมธรรม์ประกันชีวิต และประวัติการจ่ายเบี้ยประกัน',
    filenameBase: 'Coop_Insurance_Report',
    generatedAt: getBangkokDateTimeString(),
    kpis: [
      {
        label: 'มูลค่าหุ้นสหกรณ์ (THB)',
        value: formatThbAmount(coopMetrics?.currentValueThb ?? 0),
      },
      {
        label: 'จำนวนหุ้นสหกรณ์สะสม',
        value: `${formatNumber(coopMetrics?.netShares ?? 0, 0)} หุ้น`,
      },
      { label: 'ทุนประกันรวม (THB)', value: formatThbAmount(totalSumAssuredThb) },
      { label: 'เบี้ยประกันสะสมที่จ่ายแล้ว (THB)', value: formatThbAmount(totalPaidThb) },
    ],
    sheets: [
      { sheetName: 'Coop_Shares', rows: coopRows },
      { sheetName: 'Insurance_Policies', rows: policyRows },
      { sheetName: 'Insurance_Payments', rows: paymentRows },
    ],
    csvRows: policyRows.length > 0 ? policyRows : coopRows,
    printSections: [
      {
        title: '1. สรุปกรมธรรม์ประกันชีวิต',
        columns: ['ชื่อแผนประกัน', 'บริษัท', 'ทุนประกัน (THB)', 'เบี้ยรายปี (THB)', 'เบี้ยสะสมจ่ายแล้ว', 'ครบกำหนด'],
        rows: policies.map((pol) => [
          pol.policy_name,
          pol.insurer || '-',
          formatThbAmount(pol.sum_assured),
          formatThbAmount(pol.annual_premium),
          formatThbAmount(pol.paidTotalThb),
          pol.maturity_year ?? '-',
        ]),
        alignRightCols: [2, 3, 4, 5],
      },
      {
        title: '2. ประวัติการจ่ายเบี้ยประกัน',
        columns: ['วันที่', 'กรมธรรม์', 'ยอดจ่าย (THB)', 'ลดหย่อนภาษี', 'หมายเหตุ'],
        rows: payments.slice(0, 40).map((pay) => [
          formatDateTH(pay.payment_date),
          pay.policy_name,
          formatThbAmount(pay.amount_thb),
          pay.is_tax_deductible ? `ลดหย่อน ${pay.tax_year ?? ''}` : '-',
          pay.note || '-',
        ]),
        alignRightCols: [2],
      },
      {
        title: '3. ประวัติการส่งค่าหุ้นสหกรณ์ออมทรัพย์',
        columns: ['วันที่', 'ประเภท', 'จำนวนหุ้น', 'ราคา/หุ้น', 'ยอดรวม (THB)', 'หมายเหตุ'],
        rows: coopTransactions.slice(0, 40).map((tx) => [
          formatDateTH(tx.tx_date),
          tx.tx_type,
          formatNumber(tx.quantity, Number.isInteger(tx.quantity) ? 0 : 2),
          `฿${formatNumber(tx.price_per_unit, 2)}`,
          formatThbAmount(tx.total_amount_thb),
          tx.note || '-',
        ]),
        alignRightCols: [2, 3, 4],
      },
    ],
  };
}
