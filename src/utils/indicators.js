/**
 * Technical indicator utilities (client-side calculation).
 * Input series MUST be ordered chronologically ascending (oldest -> newest).
 */

function extractNumericValue(item, valueKey) {
  if (item === null || item === undefined) return null;
  const raw = typeof valueKey === 'function' ? valueKey(item) : item?.[valueKey];
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

/**
 * Calculate Exponential Moving Average (EMA) on a chronologically sorted (ASC) series.
 *
 * - Initial seed at index (period - 1) is the Simple Moving Average (SMA) of the first `period` valid values.
 * - Subsequent values follow: EMA_t = P_t * k + EMA_{t-1} * (1 - k), where k = 2 / (period + 1).
 * - Returns `null` for all indices before `period` valid samples are accumulated (never draws misleading partial EMA).
 *
 * @param {Array<object>} series - Chronologically sorted (ASC) data rows.
 * @param {number} period - EMA period N (e.g., 50, 120, 200).
 * @param {string|function} [valueKey='close_price'] - Property name or accessor for price value.
 * @returns {Array<number|null>} Array aligned 1:1 with `series`.
 */
export function calculateEMA(series, period, valueKey = 'close_price') {
  if (!Array.isArray(series) || series.length === 0) return [];
  const n = Math.floor(Number(period));
  if (!Number.isFinite(n) || n <= 0) {
    return series.map(() => null);
  }

  const k = 2 / (n + 1);
  const result = new Array(series.length).fill(null);

  let validCount = 0;
  let seedSum = 0;
  let prevEma = null;

  for (let i = 0; i < series.length; i += 1) {
    const price = extractNumericValue(series[i], valueKey);
    if (price === null || price <= 0) {
      result[i] = null;
      continue;
    }

    if (prevEma === null) {
      seedSum += price;
      validCount += 1;

      if (validCount === n) {
        prevEma = seedSum / n;
        result[i] = Number(prevEma.toFixed(4));
      } else {
        result[i] = null;
      }
    } else {
      prevEma = price * k + prevEma * (1 - k);
      result[i] = Number(prevEma.toFixed(4));
    }
  }

  return result;
}

/**
 * Enrich chronologically sorted (ASC) price rows with `ema50`, `ema120`, and `ema200`.
 * Always invoke on the FULL historical dataset (~2 years / 500-600 rows) BEFORE slicing
 * to shorter display windows (3M / 6M / 1Y).
 *
 * @param {Array<object>} rows - Chronologically sorted (ASC) price rows.
 * @param {string|function} [valueKey='close_price'] - Property name or accessor for close price.
 * @returns {Array<object>} New array with `ema50`, `ema120`, `ema200` keys attached.
 */
export function enrichWithEMAs(rows, valueKey = 'close_price') {
  if (!Array.isArray(rows) || rows.length === 0) return [];

  const ema50Series = calculateEMA(rows, 50, valueKey);
  const ema120Series = calculateEMA(rows, 120, valueKey);
  const ema200Series = calculateEMA(rows, 200, valueKey);

  return rows.map((row, idx) => ({
    ...row,
    ema50: ema50Series[idx] ?? null,
    ema120: ema120Series[idx] ?? null,
    ema200: ema200Series[idx] ?? null,
  }));
}

/**
 * Slice a chronologically sorted (ASC) series to the last `months` calendar months
 * relative to the latest `trade_date` in the dataset.
 *
 * @param {Array<object>} rows - Chronologically sorted (ASC) rows with `trade_date` (YYYY-MM-DD).
 * @param {number} months - Number of months to keep (e.g., 3, 6, 12).
 * @returns {Array<object>}
 */
export function sliceSeriesByMonths(rows, months) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const monthCount = Number(months);
  if (!Number.isFinite(monthCount) || monthCount <= 0) return rows;

  const latestTradeDate = rows[rows.length - 1]?.trade_date;
  if (!latestTradeDate) return rows;

  const parts = String(latestTradeDate).slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some((p) => !Number.isFinite(p))) {
    return rows;
  }

  const [year, month, day] = parts;
  const cutoffDate = new Date(Date.UTC(year, month - 1 - monthCount, day));
  const cutoffIso = cutoffDate.toISOString().slice(0, 10);

  const sliced = rows.filter((row) => String(row?.trade_date ?? '') >= cutoffIso);
  return sliced.length >= 2 ? sliced : rows;
}
