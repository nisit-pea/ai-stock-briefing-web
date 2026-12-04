/**
 * Pure portfolio calculation utilities using real Supabase data only (Zero Mock Data).
 * Converts foreign-currency market values (HKD, USD) to THB using real FX rates from
 * `portfolio_summary` (`fx_hkd_thb`, `fx_usd_thb`). Never hardcodes or invents FX rates.
 *
 * Note: `avg_cost` from `watchlist_tickers` is already stored in THB (`costThb = holding_amount * avg_cost`).
 */

import { formatNumber, formatPrice, isSetIndexTicker, toFiniteNumber } from '../lib/formatters';

export const CONCENTRATION_THRESHOLD_PCT = 10;

const CLOSED_STATUS_VALUES = new Set(['closed', 'sold', 'exited', 'ปิดสถานะ']);
const WATCHLIST_STATUS_VALUES = new Set(['', 'watchlist', 'watch', 'watching', 'ติดตาม']);

export function formatThbAmount(value) {
  const num = toFiniteNumber(value);
  if (num === null) return '-';
  const sign = num < 0 ? '-' : '';
  return `${sign}฿${formatNumber(Math.abs(num), 2)}`;
}

export function formatSignedThbAmount(value) {
  const num = toFiniteNumber(value);
  if (num === null) return '-';
  const sign = num > 0 ? '+' : num < 0 ? '-' : '';
  return `${sign}฿${formatNumber(Math.abs(num), 2)}`;
}

export function formatApproxLocalCost(avgCostLocal, currency) {
  const num = toFiniteNumber(avgCostLocal);
  if (num === null) return null;
  const cur = String(currency ?? '').trim().toUpperCase();
  if (!cur || cur === 'THB' || cur === 'UNKNOWN') return null;
  return `≈ ${formatPrice(num, cur)}`;
}

export function isClosedPosition(stock) {
  if (!stock || isSetIndexTicker(stock)) return false;
  const status = String(stock?.portfolio_status ?? '').trim().toLowerCase();
  if (CLOSED_STATUS_VALUES.has(status)) return true;

  const holding = toFiniteNumber(stock?.holding_amount);
  return holding !== null && holding <= 0 && !WATCHLIST_STATUS_VALUES.has(status);
}

export function isHoldingPosition(stock) {
  if (!stock || isSetIndexTicker(stock)) return false;
  if (isClosedPosition(stock)) return false;
  const holding = toFiniteNumber(stock?.holding_amount);
  return holding !== null && holding > 0;
}

export function normalizeCurrencyCode(stock) {
  const raw = String(stock?.currency ?? '').trim().toUpperCase();
  return raw || 'UNKNOWN';
}

export function resolveFxRateToThb(currency, portfolioSummary) {
  const cur = String(currency ?? '').trim().toUpperCase();
  if (cur === 'THB') return 1;
  if (cur === 'HKD') {
    const rate = toFiniteNumber(portfolioSummary?.fx_hkd_thb);
    return rate !== null && rate > 0 ? rate : null;
  }
  if (cur === 'USD') {
    const rate = toFiniteNumber(portfolioSummary?.fx_usd_thb);
    return rate !== null && rate > 0 ? rate : null;
  }
  return null;
}

export function formatCompactMarketCap(value, currency) {
  const num = toFiniteNumber(value);
  if (num === null || num <= 0) return '-';

  let formatted;
  if (num >= 1e12) {
    formatted = `${formatNumber(num / 1e12, 2)}T`;
  } else if (num >= 1e9) {
    formatted = `${formatNumber(num / 1e9, 2)}B`;
  } else if (num >= 1e6) {
    formatted = `${formatNumber(num / 1e6, 2)}M`;
  } else {
    formatted = new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 2,
    }).format(num);
  }

  const cur = String(currency ?? '').trim().toUpperCase();
  return cur ? `${formatted} ${cur}` : formatted;
}

export function computeTargetRangeMetrics(latestClose, rawDownside, rawUpside) {
  const close = toFiniteNumber(latestClose);
  const dVal = toFiniteNumber(rawDownside);
  const uVal = toFiniteNumber(rawUpside);

  const targetDownside = dVal !== null && dVal > 0 ? dVal : null;
  const targetUpside = uVal !== null && uVal > 0 ? uVal : null;

  const upsidePct =
    close !== null && close > 0 && targetUpside !== null
      ? ((targetUpside - close) / close) * 100
      : null;

  const downsidePct =
    close !== null && close > 0 && targetDownside !== null
      ? ((targetDownside - close) / close) * 100
      : null;

  let positionPct = null;
  let zone = 'none';

  if (
    close !== null &&
    targetDownside !== null &&
    targetUpside !== null &&
    targetUpside > targetDownside
  ) {
    const rawPct = ((close - targetDownside) / (targetUpside - targetDownside)) * 100;
    positionPct = Math.max(0, Math.min(100, rawPct));
    if (rawPct > 100) zone = 'above_upside';
    else if (rawPct < 0) zone = 'below_downside';
    else zone = 'in_range';
  }

  return {
    targetDownside,
    targetUpside,
    upsidePct,
    downsidePct,
    positionPct,
    zone,
  };
}

/**
 * Single source of truth for per-stock FX-converted Avg Cost and Unrealized P&L / ROI %.
 * - `avg_cost` in `watchlist_tickers` is stored in THB.
 * - `close_price` (`latestClose`) is in the stock's local trading currency (`THB`, `HKD`, `USD`, etc.).
 * - `fxRate` comes strictly from `portfolioSummary` (`THB` -> 1, `HKD` -> `fx_hkd_thb`, `USD` -> `fx_usd_thb`).
 *   Never hardcodes FX rates; returns `null` when unavailable.
 */
export function computeStockPositionMetrics(
  stock,
  { portfolioSummary = null, latestCloseOverride = undefined } = {}
) {
  const currency = normalizeCurrencyCode(stock);
  const isForeignCurrency = currency !== 'THB' && currency !== 'UNKNOWN';
  const fxRate = resolveFxRateToThb(currency, portfolioSummary);

  const closePrice = toFiniteNumber(
    latestCloseOverride !== undefined ? latestCloseOverride : stock?.latestClose
  );
  const avgCostThb = toFiniteNumber(stock?.avg_cost);
  const holdingAmount = toFiniteNumber(stock?.holding_amount);

  const closePriceThb =
    closePrice !== null && fxRate !== null ? closePrice * fxRate : null;

  const rawAvgCostLocal = Number(stock?.avg_cost_local);
  const trueAvgCostLocal = Number.isFinite(rawAvgCostLocal) ? rawAvgCostLocal : 0;

  const avgCostLocal =
    holdingAmount !== null && holdingAmount > 0 && trueAvgCostLocal > 0
      ? trueAvgCostLocal
      : avgCostThb !== null
        ? fxRate !== null && fxRate > 0
          ? avgCostThb / fxRate
          : isForeignCurrency
            ? null
            : avgCostThb
        : null;

  const costThb =
    holdingAmount !== null && holdingAmount > 0 && avgCostThb !== null && avgCostThb >= 0
      ? holdingAmount * avgCostThb
      : null;

  const marketValueLocal =
    holdingAmount !== null && holdingAmount > 0 && closePrice !== null
      ? holdingAmount * closePrice
      : null;

  const marketValueThb =
    holdingAmount !== null && holdingAmount > 0 && closePriceThb !== null
      ? holdingAmount * closePriceThb
      : null;

  const pnlThb =
    closePriceThb !== null &&
    avgCostThb !== null &&
    holdingAmount !== null &&
    holdingAmount > 0
      ? (closePriceThb - avgCostThb) * holdingAmount
      : null;

  const pnlPct =
    closePriceThb !== null && avgCostThb !== null && avgCostThb > 0
      ? ((closePriceThb - avgCostThb) / avgCostThb) * 100
      : null;

  return {
    currency,
    isForeignCurrency,
    fxRate,
    closePrice,
    closePriceThb,
    avgCostThb,
    avgCostLocal,
    holdingAmount,
    costThb,
    marketValueLocal,
    marketValueThb,
    pnlThb,
    pnlPct,
  };
}

function enrichPositionRow(stock, { isClosed = false, portfolioSummary = null } = {}) {
  const metrics = computeStockPositionMetrics(stock, { portfolioSummary });
  const {
    currency,
    isForeignCurrency,
    fxRate,
    closePrice: latestClose,
    closePriceThb,
    avgCostThb: avgCost,
    avgCostLocal,
    holdingAmount,
    costThb,
    marketValueLocal,
    marketValueThb,
    pnlThb: unrealizedPnlThb,
    pnlPct: roiPct,
  } = metrics;
  const change1dPct = toFiniteNumber(stock?.change1dPct);

  const peRatio = toFiniteNumber(stock?.pe_ratio);
  const pbvRatio = toFiniteNumber(stock?.pbv_ratio);
  const dividendYield = toFiniteNumber(stock?.dividend_yield);
  const marketCap = toFiniteNumber(stock?.market_cap);
  const valuationCurrency = stock?.valuation_currency ?? stock?.currency ?? null;
  const isUnderlyingValuation = stock?.valuation_source === 'yahoo_finance_underlying';

  const targetRange = computeTargetRangeMetrics(
    latestClose,
    stock?.target_downside,
    stock?.target_upside
  );

  return {
    stock,
    id: stock?.id ?? null,
    symbol: stock?.symbol ?? '—',
    companyName: stock?.company_name?.trim() || '-',
    market: stock?.market ?? null,
    sector: stock?.sector?.trim() || 'ไม่ระบุกลุ่มอุตสาหกรรม',
    currency,
    isForeignCurrency,
    fxRate,
    isDr: Boolean(stock?.is_dr),
    isClosed,
    portfolioStatus: stock?.portfolio_status ?? null,
    holdingAmount,
    avgCost,
    avgCostLocal,
    latestClose,
    closePriceThb,
    change1dPct,
    costThb,
    marketValueLocal,
    marketValueThb,
    unrealizedPnlThb,
    roiPct,
    weightPct: null,
    isOverweight: false,
    targetRange,
    peRatio,
    pbvRatio,
    dividendYield,
    marketCap,
    valuationCurrency,
    isUnderlyingValuation,
  };
}

/**
 * Computes complete unified THB portfolio analytics using real Supabase `stocks`
 * and real FX rates from `portfolioSummary` (`fx_hkd_thb`, `fx_usd_thb`).
 */
export function buildPortfolioAnalytics(stocks, { portfolioSummary = null } = {}) {
  const safeStocks = Array.isArray(stocks) ? stocks : [];

  const rawHoldings = safeStocks.filter(isHoldingPosition);
  const rawClosed = safeStocks.filter(isClosedPosition);

  const fxHkdThb = toFiniteNumber(portfolioSummary?.fx_hkd_thb);
  const fxUsdThb = toFiniteNumber(portfolioSummary?.fx_usd_thb);

  const enrichedHoldings = rawHoldings.map((s) =>
    enrichPositionRow(s, { isClosed: false, portfolioSummary })
  );
  const enrichedClosed = rawClosed.map((s) =>
    enrichPositionRow(s, { isClosed: true, portfolioSummary })
  );

  let sumCostThb = 0;
  let hasCostThb = false;
  let sumMarketValueThb = 0;
  let hasMarketValueThb = false;
  let sumUnrealizedPnlThb = 0;
  let hasUnrealizedPnlThb = false;
  let sumCostForPnlThb = 0;
  const missingFxCurrencySet = new Set();

  for (const row of enrichedHoldings) {
    if (row.costThb !== null) {
      sumCostThb += row.costThb;
      hasCostThb = true;
    }
    if (row.marketValueThb !== null) {
      sumMarketValueThb += row.marketValueThb;
      hasMarketValueThb = true;
    } else if (row.marketValueLocal !== null && row.fxRate === null) {
      missingFxCurrencySet.add(row.currency);
    }
    if (row.unrealizedPnlThb !== null) {
      sumUnrealizedPnlThb += row.unrealizedPnlThb;
      hasUnrealizedPnlThb = true;
      if (row.costThb !== null) {
        sumCostForPnlThb += row.costThb;
      }
    }
  }

  const totalCostThb = hasCostThb ? sumCostThb : null;
  const totalMarketValueThb = hasMarketValueThb ? sumMarketValueThb : null;
  const totalUnrealizedPnlThb = hasUnrealizedPnlThb ? sumUnrealizedPnlThb : null;
  const totalRoiPct =
    totalUnrealizedPnlThb !== null && sumCostForPnlThb > 0
      ? (totalUnrealizedPnlThb / sumCostForPnlThb) * 100
      : null;

  // Compute % weight per holding in unified THB
  let overweightCount = 0;
  const holdingRows = enrichedHoldings
    .map((row) => {
      const weightPct =
        row.marketValueThb !== null &&
        totalMarketValueThb !== null &&
        totalMarketValueThb > 0
          ? (row.marketValueThb / totalMarketValueThb) * 100
          : null;
      const isOverweight = weightPct !== null && weightPct > CONCENTRATION_THRESHOLD_PCT;
      if (isOverweight) overweightCount += 1;

      return {
        ...row,
        weightPct,
        isOverweight,
      };
    })
    .sort((a, b) => (b.weightPct ?? -1) - (a.weightPct ?? -1));

  // Sector allocation grouped & sorted descending in THB
  const sectorMap = new Map();
  for (const row of holdingRows) {
    const sectorName = row.sector;
    if (!sectorMap.has(sectorName)) {
      sectorMap.set(sectorName, {
        sector: sectorName,
        marketValueThb: 0,
        count: 0,
      });
    }
    const entry = sectorMap.get(sectorName);
    entry.count += 1;
    if (row.marketValueThb !== null) {
      entry.marketValueThb += row.marketValueThb;
    }
  }

  const sectorAllocation = Array.from(sectorMap.values())
    .filter((item) => item.marketValueThb > 0)
    .map((item) => ({
      ...item,
      weightPct:
        totalMarketValueThb !== null && totalMarketValueThb > 0
          ? (item.marketValueThb / totalMarketValueThb) * 100
          : 0,
    }))
    .sort((a, b) => b.marketValueThb - a.marketValueThb);

  const weightBarData = holdingRows
    .filter((row) => row.weightPct !== null)
    .map((row) => ({
      id: row.id,
      symbol: row.symbol,
      market: row.market,
      weightPct: Number(row.weightPct.toFixed(2)),
      marketValueThb: row.marketValueThb,
      isOverweight: row.isOverweight,
    }));

  return {
    fxRates: {
      fxHkdThb: fxHkdThb !== null && fxHkdThb > 0 ? fxHkdThb : null,
      fxUsdThb: fxUsdThb !== null && fxUsdThb > 0 ? fxUsdThb : null,
    },
    missingFxCurrencies: Array.from(missingFxCurrencySet),
    summary: {
      holdingCount: holdingRows.length,
      closedCount: enrichedClosed.length,
      totalCostThb,
      totalMarketValueThb,
      totalUnrealizedPnlThb,
      totalRoiPct,
      overweightCount,
    },
    holdingRows,
    closedRows: enrichedClosed,
    sectorAllocation,
    weightBarData,
  };
}
