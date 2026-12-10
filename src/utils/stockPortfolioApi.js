import { supabase } from '../lib/supabase';

export function extractYearFromDate(dateStr) {
  const str = String(dateStr ?? '').trim();
  const match = str.match(/^(\d{4})-/);
  if (match) {
    const yr = Number(match[1]);
    if (Number.isFinite(yr) && yr >= 1900 && yr <= 2200) return yr;
  }
  return new Date().getFullYear();
}

export function derivePriceSymbol(symbol, market) {
  const sym = String(symbol ?? '').trim().toUpperCase();
  if (!sym) return '';
  if (sym.includes('.')) return sym;

  const mkt = String(market ?? '').trim().toUpperCase();
  if (mkt === 'SET' || mkt === 'MAI') {
    return `${sym}.BK`;
  }
  if (mkt === 'HKEX' || mkt === 'HK') {
    if (/^\d+$/.test(sym)) {
      return `${sym.padStart(4, '0')}.HK`;
    }
    return `${sym}.HK`;
  }
  if (mkt === 'TSE' || mkt === 'JP') {
    return `${sym}.T`;
  }
  if (mkt === 'KOSDAQ' || mkt === 'KR') {
    return `${sym}.KQ`;
  }
  return sym;
}

export function inferMarketFromCurrency(currency) {
  const cur = String(currency ?? '').trim().toUpperCase();
  if (cur === 'USD') return 'US';
  if (cur === 'HKD') return 'HKEX';
  if (cur === 'JPY') return 'TSE';
  if (cur === 'KRW') return 'KOSDAQ';
  return 'SET';
}

export async function recalculateStockPortfolio() {
  if (!supabase) {
    throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
  }
  const { data, error } = await supabase.rpc('recalculate_stock_portfolio', {
    p_dry_run: false,
  });
  if (error) {
    throw new Error(
      `บันทึกข้อมูลแล้ว แต่คำนวณพอร์ตใหม่ไม่สำเร็จ (recalculate_stock_portfolio): ${error.message}`
    );
  }
  return data;
}

export async function findWatchlistTickerBySymbol(symbol) {
  if (!supabase) {
    throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
  }
  const sym = String(symbol ?? '').trim().toUpperCase();
  if (!sym) return null;

  const { data, error } = await supabase
    .from('watchlist_tickers')
    .select(
      'id, symbol, market, currency, company_name, avg_cost, avg_cost_local, holding_amount, portfolio_status, is_active'
    )
    .eq('symbol', sym)
    .maybeSingle();

  if (error) throw error;
  return data ?? null;
}

export async function createDefaultWatchlistTicker({
  symbol,
  currency = 'THB',
  market = null,
  portfolioStatus = 'Watchlist',
}) {
  if (!supabase) {
    throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
  }
  const sym = String(symbol ?? '').trim().toUpperCase();
  const cur = String(currency ?? 'THB').trim().toUpperCase() || 'THB';
  const resolvedMarket = market || inferMarketFromCurrency(cur);
  const priceSymbol = derivePriceSymbol(sym, resolvedMarket);
  const nowIso = new Date().toISOString();

  const { data, error } = await supabase
    .from('watchlist_tickers')
    .insert({
      symbol: sym,
      market: resolvedMarket,
      currency: cur,
      company_name: sym,
      sector: null,
      price_symbol: priceSymbol,
      news_symbol: sym,
      is_dr: false,
      portfolio_status: portfolioStatus,
      target_upside: null,
      target_downside: null,
      is_active: true,
      updated_at: nowIso,
    })
    .select('id, symbol')
    .single();

  if (error) throw error;
  return data;
}
