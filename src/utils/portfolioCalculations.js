/**
 * Pure portfolio calculation utilities using real Supabase data only (Zero Mock Data).
 * All calculations enforce single-currency consistency — never summing different currencies
 * or inventing FX rates when no FX table exists in the database.
 */

import { formatNumber, isSetIndexTicker, toFiniteNumber } from '../lib/formatters';

export const CONCENTRATION_THRESHOLD_PCT = 10;

const CLOSED_STATUS_VALUES = new Set(['closed', 'sold', 'exited', 'ปิดสถานะ']);
const WATCHLIST_STATUS_VALUES = new Set(['', 'watchlist', 'watch', 'watching', 'ติดตาม']);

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

function convertAmount(amount, fromCurrency, targetCurrency, fxRates) {
  if (amount === null) return null;
  if (!targetCurrency || fromCurrency === targetCurrency) return amount;
  if (!fxRates || typeof fxRates !== 'object') return null;

  const directKey = `${fromCurrency}_${targetCurrency}`;
  const directRate = toFiniteNumber(fxRates?.[directKey] ?? fxRates?.[fromCurrency]);
  if (directRate !== null && directRate > 0) {
    return amount * directRate;
  }
  return null;
}

function enrichPositionRow(stock, { isClosed = false, targetCurrency = null, fxRates = null } = {}) {
  const currency = normalizeCurrencyCode(stock);
  const holdingAmount = toFiniteNumber(stock?.holding_amount);
  const avgCost = toFiniteNumber(stock?.avg_cost);
  const latestClose = toFiniteNumber(stock?.latestClose);
  const change1dPct = toFiniteNumber(stock?.change1dPct);

  const totalCostNative =
    holdingAmount !== null && holdingAmount > 0 && avgCost !== null && avgCost >= 0
      ? holdingAmount * avgCost
      : null;

  const marketValueNative =
    holdingAmount !== null && holdingAmount > 0 && latestClose !== null
      ? holdingAmount * latestClose
      : null;

  const totalCost = targetCurrency
    ? convertAmount(totalCostNative, currency, targetCurrency, fxRates)
    : totalCostNative;

  const marketValue = targetCurrency
    ? convertAmount(marketValueNative, currency, targetCurrency, fxRates)
    : marketValueNative;

  const unrealizedPnl =
    marketValue !== null && totalCost !== null ? marketValue - totalCost : null;

  const roiPct =
    unrealizedPnl !== null && totalCost !== null && totalCost > 0
      ? (unrealizedPnl / totalCost) * 100
      : null;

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
    displayCurrency: targetCurrency ?? currency,
    isDr: Boolean(stock?.is_dr),
    isClosed,
    portfolioStatus: stock?.portfolio_status ?? null,
    holdingAmount,
    avgCost,
    latestClose,
    change1dPct,
    totalCost,
    marketValue,
    unrealizedPnl,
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
 * Computes complete portfolio analytics from real Supabase stock items.
 * If `fxRates` (real DB rates) is not provided, calculations remain strictly grouped per currency
 * so multi-currency figures are never mixed with invented FX rates.
 */
export function buildPortfolioAnalytics(stocks, { selectedCurrency = null, fxRates = null } = {}) {
  const safeStocks = Array.isArray(stocks) ? stocks : [];

  const rawHoldings = safeStocks.filter(isHoldingPosition);
  const rawClosed = safeStocks.filter(isClosedPosition);

  // Summarize every currency bucket natively (no FX assumption)
  const currencyMap = new Map();
  for (const stock of rawHoldings) {
    const cur = normalizeCurrencyCode(stock);
    const row = enrichPositionRow(stock, { isClosed: false });

    if (!currencyMap.has(cur)) {
      currencyMap.set(cur, {
        currency: cur,
        holdingCount: 0,
        totalCost: 0,
        hasAnyCost: false,
        totalMarketValue: 0,
        hasAnyValue: false,
      });
    }

    const bucket = currencyMap.get(cur);
    bucket.holdingCount += 1;
    if (row.totalCost !== null) {
      bucket.totalCost += row.totalCost;
      bucket.hasAnyCost = true;
    }
    if (row.marketValue !== null) {
      bucket.totalMarketValue += row.marketValue;
      bucket.hasAnyValue = true;
    }
  }

  const currencySummaries = Array.from(currencyMap.values())
    .map((b) => {
      const totalCost = b.hasAnyCost ? b.totalCost : null;
      const totalMarketValue = b.hasAnyValue ? b.totalMarketValue : null;
      const unrealizedPnl =
        totalMarketValue !== null && totalCost !== null ? totalMarketValue - totalCost : null;
      const roiPct =
        unrealizedPnl !== null && totalCost !== null && totalCost > 0
          ? (unrealizedPnl / totalCost) * 100
          : null;

      return {
        currency: b.currency,
        holdingCount: b.holdingCount,
        totalCost,
        totalMarketValue,
        unrealizedPnl,
        roiPct,
      };
    })
    .sort((a, b) => {
      // Prioritize THB if present and equal count, otherwise sort by holdingCount then market value
      if (b.holdingCount !== a.holdingCount) return b.holdingCount - a.holdingCount;
      return (b.totalMarketValue ?? 0) - (a.totalMarketValue ?? 0);
    });

  const availableCurrencies = currencySummaries.map((c) => c.currency);
  const hasMultipleCurrencies = availableCurrencies.length > 1;
  const hasFxRates = Boolean(fxRates && Object.keys(fxRates).length > 0);

  const activeCurrency =
    selectedCurrency && availableCurrencies.includes(selectedCurrency)
      ? selectedCurrency
      : availableCurrencies[0] ?? null;

  // Select holdings matching activeCurrency (or convert all to THB only if real fxRates are supplied)
  const scopedHoldings = hasFxRates
    ? rawHoldings.map((s) =>
        enrichPositionRow(s, { isClosed: false, targetCurrency: 'THB', fxRates })
      )
    : rawHoldings
        .filter((s) => !activeCurrency || normalizeCurrencyCode(s) === activeCurrency)
        .map((s) => enrichPositionRow(s, { isClosed: false }));

  const scopedClosed = hasFxRates
    ? rawClosed.map((s) =>
        enrichPositionRow(s, { isClosed: true, targetCurrency: 'THB', fxRates })
      )
    : rawClosed
        .filter((s) => !activeCurrency || normalizeCurrencyCode(s) === activeCurrency)
        .map((s) => enrichPositionRow(s, { isClosed: true }));

  const summaryCurrency = hasFxRates ? 'THB' : activeCurrency;

  let sumCost = 0;
  let hasCost = false;
  let sumMarketValue = 0;
  let hasMarketValue = false;

  for (const row of scopedHoldings) {
    if (row.totalCost !== null) {
      sumCost += row.totalCost;
      hasCost = true;
    }
    if (row.marketValue !== null) {
      sumMarketValue += row.marketValue;
      hasMarketValue = true;
    }
  }

  const totalCost = hasCost ? sumCost : null;
  const totalMarketValue = hasMarketValue ? sumMarketValue : null;
  const unrealizedPnl =
    totalMarketValue !== null && totalCost !== null ? totalMarketValue - totalCost : null;
  const roiPct =
    unrealizedPnl !== null && totalCost !== null && totalCost > 0
      ? (unrealizedPnl / totalCost) * 100
      : null;

  // Compute % weight per holding strictly within matching currency
  let overweightCount = 0;
  const holdingRows = scopedHoldings
    .map((row) => {
      const weightPct =
        row.marketValue !== null && totalMarketValue !== null && totalMarketValue > 0
          ? (row.marketValue / totalMarketValue) * 100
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

  // Sector allocation grouped & sorted descending
  const sectorMap = new Map();
  for (const row of holdingRows) {
    const sectorName = row.sector;
    if (!sectorMap.has(sectorName)) {
      sectorMap.set(sectorName, {
        sector: sectorName,
        marketValue: 0,
        count: 0,
      });
    }
    const entry = sectorMap.get(sectorName);
    entry.count += 1;
    if (row.marketValue !== null) {
      entry.marketValue += row.marketValue;
    }
  }

  const sectorAllocation = Array.from(sectorMap.values())
    .filter((item) => item.marketValue > 0)
    .map((item) => ({
      ...item,
      weightPct:
        totalMarketValue !== null && totalMarketValue > 0
          ? (item.marketValue / totalMarketValue) * 100
          : 0,
    }))
    .sort((a, b) => b.marketValue - a.marketValue);

  const weightBarData = holdingRows
    .filter((row) => row.weightPct !== null)
    .map((row) => ({
      id: row.id,
      symbol: row.symbol,
      market: row.market,
      weightPct: Number(row.weightPct.toFixed(2)),
      marketValue: row.marketValue,
      currency: row.displayCurrency,
      isOverweight: row.isOverweight,
    }));

  return {
    totalHoldingCountAllCurrencies: rawHoldings.length,
    totalClosedCountAllCurrencies: rawClosed.length,
    availableCurrencies,
    activeCurrency: summaryCurrency,
    hasMultipleCurrencies,
    hasFxRates,
    currencySummaries,
    activeSummary: {
      currency: summaryCurrency,
      holdingCount: holdingRows.length,
      totalCost,
      totalMarketValue,
      unrealizedPnl,
      roiPct,
      overweightCount,
    },
    holdingRows,
    closedRows: scopedClosed,
    sectorAllocation,
    weightBarData,
  };
}
