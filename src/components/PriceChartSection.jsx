import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Flame, LineChart as LineChartIcon, Loader2, TrendingUp } from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  formatCompactNumber,
  formatDateTH,
  formatPercent,
  formatPrice,
  formatShortChartDate,
  toFiniteNumber,
} from '../lib/formatters';
import {
  computeStockPositionMetrics,
  formatApproxLocalCost,
  formatThbAmount,
  isHoldingPosition,
} from '../utils/portfolioCalculations';
import { enrichWithEMAs, sliceSeriesByMonths } from '../utils/indicators';
import { DeltaPill, MarketBadge } from './Badges';

const MAX_CHART_TRADING_DAYS = 120;
const EMA_QUERY_LIMIT = 600;
const TIMEFRAME_OPTIONS = [
  { value: 30, label: '30D' },
  { value: 60, label: '60D' },
  { value: 120, label: '120D' },
];
const EMA_TIMEFRAME_OPTIONS = [
  { id: '3M', label: '3M', months: 3 },
  { id: '6M', label: '6M', months: 6 },
  { id: '1Y', label: '1Y', months: 12 },
];
const EMA_INDICATOR_SPECS = [
  { key: 'ema50', label: 'EMA 50', lightColor: '#31A24C', darkColor: '#3FB950' },
  { key: 'ema120', label: 'EMA 120', lightColor: '#F2A918', darkColor: '#F7B928' },
  { key: 'ema200', label: 'EMA 200', lightColor: '#E41E3F', darkColor: '#F85149' },
];

function normalizePriceRows(rows, maxRows = MAX_CHART_TRADING_DAYS) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const dedupedByDate = new Map();

  for (const row of rows) {
    const tradeDate = row?.trade_date;
    const closePrice = toFiniteNumber(row?.close_price);
    if (!tradeDate || closePrice === null) continue;

    dedupedByDate.set(String(tradeDate), {
      trade_date: String(tradeDate),
      currency: row?.currency ?? null,
      open_price: toFiniteNumber(row?.open_price),
      high_price: toFiniteNumber(row?.high_price),
      low_price: toFiniteNumber(row?.low_price),
      close_price: closePrice,
      volume: toFiniteNumber(row?.volume),
      data_source: row?.data_source ?? null,
    });
  }

  return Array.from(dedupedByDate.values())
    .sort((a, b) => a.trade_date.localeCompare(b.trade_date))
    .slice(-maxRows);
}

function ChartTooltip({
  active,
  payload,
  currency,
  avgCostChartPrice = null,
  enableEmaIndicators = false,
  emaVisibility = null,
  isDark = false,
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const diffVsAvgCostPct =
    avgCostChartPrice !== null &&
    avgCostChartPrice > 0 &&
    point?.close_price !== null &&
    Number.isFinite(point?.close_price)
      ? ((point.close_price - avgCostChartPrice) / avgCostChartPrice) * 100
      : null;

  const closeDotColor = isDark ? '#2E89FF' : '#0064E0';
  const activeEmaSpecs = enableEmaIndicators
    ? EMA_INDICATOR_SPECS.filter((spec) => Boolean(emaVisibility?.[spec.key]))
    : [];

  return (
    <div className="min-w-[215px] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5 text-xs text-[var(--text-primary)] shadow-[var(--shadow-floating)] md:text-sm">
      <p className="mb-1.5 border-b border-[var(--border-hairline)] pb-1 font-semibold text-[var(--text-primary)]">
        {formatDateTH(point?.trade_date)}
      </p>
      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
            {enableEmaIndicators && (
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: closeDotColor }}
              />
            )}
            ราคาปิด
          </span>
          <span className="font-semibold text-[var(--text-primary)]">
            {formatPrice(point?.close_price, currency)}
          </span>
        </div>
        {activeEmaSpecs.length > 0 && (
          <div className="space-y-1 border-t border-[var(--border-hairline)] pt-1">
            {activeEmaSpecs.map((spec) => {
              const rawVal = point?.[spec.key];
              const validVal =
                rawVal !== null && rawVal !== undefined && Number.isFinite(Number(rawVal))
                  ? Number(rawVal)
                  : null;
              const dotColor = isDark ? spec.darkColor : spec.lightColor;
              return (
                <div key={spec.key} className="flex items-center justify-between gap-4">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: dotColor }}
                    />
                    {spec.label}
                  </span>
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {validVal !== null ? formatPrice(validVal, currency) : '-'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
        {point?.open_price !== null && point?.open_price !== undefined && (
          <div className="flex items-center justify-between gap-4 border-t border-[var(--border-hairline)] pt-1">
            <span className="text-[var(--text-muted)]">เปิด</span>
            <span className="text-[var(--text-secondary)]">
              {formatPrice(point.open_price, currency)}
            </span>
          </div>
        )}
        {point?.high_price !== null &&
          point?.high_price !== undefined &&
          point?.low_price !== null &&
          point?.low_price !== undefined && (
            <div className="flex items-center justify-between gap-4">
              <span className="text-[var(--text-muted)]">สูงสุด / ต่ำสุด</span>
              <span className="text-[var(--text-secondary)]">
                {formatPrice(point.high_price, currency)} / {formatPrice(point.low_price, currency)}
              </span>
            </div>
          )}
        {point?.volume !== null && point?.volume !== undefined && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-[var(--text-muted)]">ปริมาณซื้อขาย</span>
            <span className="text-[var(--text-secondary)]">
              {formatCompactNumber(point.volume)}
            </span>
          </div>
        )}
        {diffVsAvgCostPct !== null && (
          <div className="flex items-center justify-between gap-4 border-t border-[var(--border-hairline)] pt-1">
            <span className="text-[var(--text-muted)]">เทียบทุนเฉลี่ย</span>
            <span
              className={`font-semibold ${
                diffVsAvgCostPct >= 0
                  ? 'text-[var(--color-success)]'
                  : 'text-[var(--color-critical)]'
              }`}
            >
              {formatPercent(diffVsAvgCostPct)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function PriceChartSection({
  stocks,
  selectedTickerId,
  topMoverId,
  onSelectTicker,
  portfolioSummary = null,
  hideTickerSelector = false,
  enableEmaIndicators = false,
  isDark = false,
}) {
  const selectedStock = useMemo(
    () => (Array.isArray(stocks) ? stocks.find((s) => s?.id === selectedTickerId) ?? stocks[0] ?? null : null),
    [stocks, selectedTickerId]
  );

  const activeTickerId = selectedStock?.id ?? null;
  const queryLimit = enableEmaIndicators ? EMA_QUERY_LIMIT : MAX_CHART_TRADING_DAYS;

  const [timeframeDays, setTimeframeDays] = useState(MAX_CHART_TRADING_DAYS);
  const [emaRangeId, setEmaRangeId] = useState('6M');
  const [emaVisibility, setEmaVisibility] = useState({
    ema50: true,
    ema120: true,
    ema200: true,
  });

  const [priceQueryState, setPriceQueryState] = useState({
    tickerId: null,
    limit: null,
    rows: [],
    loading: false,
    error: null,
  });

  // Lazy-load stock_prices for the selected ticker_id only:
  // Overview mode loads latest 120 trading days; Stock Detail EMA mode loads up to 600 trading days (~2+ years)
  // in descending order, then reverses/sorts chronologically (ASC) so EMA 50/120/200 warm up on full history.
  useEffect(() => {
    if (!activeTickerId || !supabase) {
      setPriceQueryState({ tickerId: null, limit: null, rows: [], loading: false, error: null });
      return undefined;
    }

    let cancelled = false;
    setPriceQueryState((prev) => ({
      tickerId: activeTickerId,
      limit: queryLimit,
      rows: prev.tickerId === activeTickerId && prev.limit === queryLimit ? prev.rows : [],
      loading: true,
      error: null,
    }));

    (async () => {
      try {
        const { data, error } = await supabase
          .from('stock_prices')
          .select(
            'id, ticker_id, trade_date, currency, open_price, high_price, low_price, close_price, volume, data_source'
          )
          .eq('ticker_id', activeTickerId)
          .order('trade_date', { ascending: false })
          .limit(queryLimit);

        if (error) throw error;
        if (cancelled) return;

        // Reverse descending result and normalize chronologically (oldest -> newest)
        const reversed = Array.isArray(data) ? [...data].reverse() : [];
        const sortedAsc = normalizePriceRows(reversed, queryLimit);
        setPriceQueryState({
          tickerId: activeTickerId,
          limit: queryLimit,
          rows: sortedAsc,
          loading: false,
          error: null,
        });
      } catch (err) {
        if (cancelled) return;
        console.error('Failed to query stock_prices for chart:', err);
        setPriceQueryState({
          tickerId: activeTickerId,
          limit: queryLimit,
          rows: [],
          loading: false,
          error: err?.message ?? 'ไม่สามารถโหลดข้อมูลราคาย้อนหลังได้',
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeTickerId, queryLimit]);

  const fallbackHistory = useMemo(
    () => normalizePriceRows(selectedStock?.priceHistory ?? [], queryLimit),
    [selectedStock, queryLimit]
  );

  const isLoadingHistory =
    Boolean(activeTickerId && supabase) &&
    (priceQueryState.tickerId !== activeTickerId ||
      priceQueryState.limit !== queryLimit ||
      priceQueryState.loading);

  // Full chronologically sorted (ASC) history held in memory (switching timeframes slices without re-querying)
  const fullHistory = useMemo(() => {
    if (!activeTickerId) return [];
    if (
      priceQueryState.tickerId === activeTickerId &&
      priceQueryState.limit === queryLimit &&
      !priceQueryState.loading
    ) {
      if (!priceQueryState.error) {
        return priceQueryState.rows;
      }
      return fallbackHistory;
    }
    return [];
  }, [activeTickerId, queryLimit, priceQueryState, fallbackHistory]);

  // Compute EMA 50 / EMA 120 / EMA 200 on the FULL 2-year (ASC) series BEFORE slicing to 3M / 6M / 1Y
  const enrichedFullHistory = useMemo(
    () => (enableEmaIndicators ? enrichWithEMAs(fullHistory, 'close_price') : fullHistory),
    [enableEmaIndicators, fullHistory]
  );

  const selectedEmaRange = useMemo(
    () => EMA_TIMEFRAME_OPTIONS.find((opt) => opt.id === emaRangeId) ?? EMA_TIMEFRAME_OPTIONS[1],
    [emaRangeId]
  );

  const visibleHistory = useMemo(() => {
    if (enableEmaIndicators) {
      return sliceSeriesByMonths(enrichedFullHistory, selectedEmaRange.months);
    }
    return enrichedFullHistory.slice(-timeframeDays);
  }, [enableEmaIndicators, enrichedFullHistory, selectedEmaRange.months, timeframeDays]);

  const toggleEmaLine = (key) => {
    setEmaVisibility((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const hasEnoughHistory = visibleHistory.length >= 2;
  const isTopMover = Boolean(selectedStock && topMoverId && selectedStock.id === topMoverId);

  const latestPoint =
    enrichedFullHistory.length > 0 ? enrichedFullHistory[enrichedFullHistory.length - 1] : null;
  const prevPoint =
    enrichedFullHistory.length > 1 ? enrichedFullHistory[enrichedFullHistory.length - 2] : null;

  const displayLatestClose =
    latestPoint?.close_price ?? toFiniteNumber(selectedStock?.latestClose);
  const displayLatestTradeDate =
    latestPoint?.trade_date ?? selectedStock?.latestTradeDate ?? null;
  const displayChange1dPct = useMemo(() => {
    if (latestPoint && prevPoint && prevPoint.close_price !== 0) {
      return ((latestPoint.close_price - prevPoint.close_price) / prevPoint.close_price) * 100;
    }
    return toFiniteNumber(selectedStock?.change1dPct);
  }, [latestPoint, prevPoint, selectedStock?.change1dPct]);

  // Period performance over the selected timeframe (30D / 60D / 120D)
  const periodChangePct = useMemo(() => {
    if (visibleHistory.length < 2) return null;
    const first = visibleHistory[0]?.close_price;
    const last = visibleHistory[visibleHistory.length - 1]?.close_price;
    if (!first || first <= 0 || last === null || last === undefined) return null;
    return ((last - first) / first) * 100;
  }, [visibleHistory]);

  // High / Low from the active range (visibleHistory in EMA mode, full 120D dataset in overview mode)
  const rangeSourceRows = enableEmaIndicators ? visibleHistory : fullHistory;
  const range120d = useMemo(() => {
    if (rangeSourceRows.length === 0) {
      return { high: null, highDate: null, low: null, lowDate: null };
    }

    let high = null;
    let highDate = null;
    let low = null;
    let lowDate = null;

    for (const point of rangeSourceRows) {
      const hiCandidate =
        point?.high_price !== null && point?.high_price > 0
          ? point.high_price
          : point?.close_price;
      const loCandidate =
        point?.low_price !== null && point?.low_price > 0
          ? point.low_price
          : point?.close_price;

      if (hiCandidate !== null && Number.isFinite(hiCandidate)) {
        if (high === null || hiCandidate > high) {
          high = hiCandidate;
          highDate = point?.trade_date ?? null;
        }
      }
      if (loCandidate !== null && Number.isFinite(loCandidate)) {
        if (low === null || loCandidate < low) {
          low = loCandidate;
          lowDate = point?.trade_date ?? null;
        }
      }
    }

    return { high, highDate, low, lowDate };
  }, [rangeSourceRows]);

  // Determine stroke color per DESIGN.md Cobalt Minimal palette
  const trendPctForStroke = periodChangePct ?? displayChange1dPct;
  const strokeColor =
    trendPctForStroke === null || trendPctForStroke === 0
      ? isDark
        ? '#2E89FF'
        : '#0064E0'
      : trendPctForStroke > 0
        ? isDark
          ? '#3FB950'
          : '#31A24C'
        : isDark
          ? '#F85149'
          : '#E41E3F';

  // Unrealized P&L vs avg_cost (FX-adjusted via portfolio_summary), Target Upside, and Target Downside
  const isHolding = useMemo(() => isHoldingPosition(selectedStock), [selectedStock]);
  const positionMetrics = useMemo(
    () =>
      computeStockPositionMetrics(selectedStock, {
        portfolioSummary,
        latestCloseOverride: displayLatestClose,
      }),
    [selectedStock, portfolioSummary, displayLatestClose]
  );
  const vsAvgCostPct = positionMetrics?.pnlPct ?? null;
  const approxLocalAvgCost = formatApproxLocalCost(
    positionMetrics?.avgCostLocal,
    positionMetrics?.currency
  );

  // Local-currency Avg Cost for Recharts ReferenceLine (only shown when currently holding the stock;
  // THB uses avg_cost directly, HKD/USD uses FX-converted avgCostLocal from portfolio_summary).
  const avgCostChartPrice = useMemo(() => {
    if (!isHolding) return null;
    if (positionMetrics?.currency === 'THB') {
      const thb = positionMetrics?.avgCostThb ?? null;
      return thb !== null && thb > 0 ? thb : null;
    }
    const local = positionMetrics?.avgCostLocal ?? null;
    return local !== null && local > 0 ? local : null;
  }, [isHolding, positionMetrics?.currency, positionMetrics?.avgCostThb, positionMetrics?.avgCostLocal]);

  const targetUpside = useMemo(() => {
    const val = toFiniteNumber(selectedStock?.target_upside);
    return val !== null && val > 0 ? val : null;
  }, [selectedStock?.target_upside]);

  const targetDownside = useMemo(() => {
    const val = toFiniteNumber(selectedStock?.target_downside);
    return val !== null && val > 0 ? val : null;
  }, [selectedStock?.target_downside]);

  const vsUpsidePct = useMemo(() => {
    const close = displayLatestClose;
    if (close === null || targetUpside === null || close <= 0) return null;
    return ((targetUpside - close) / close) * 100;
  }, [displayLatestClose, targetUpside]);

  const vsDownsidePct = useMemo(() => {
    const close = displayLatestClose;
    if (close === null || targetDownside === null || close <= 0) return null;
    return ((targetDownside - close) / close) * 100;
  }, [displayLatestClose, targetDownside]);

  // Auto-scale Y-axis domain to encompass visible price history, active EMA lines, avgCostChartPrice, target_upside, and target_downside
  const yAxisDomain = useMemo(() => {
    const values = [];

    for (const point of visibleHistory) {
      if (point?.close_price !== null && Number.isFinite(point?.close_price)) {
        values.push(point.close_price);
      }
      if (enableEmaIndicators) {
        for (const spec of EMA_INDICATOR_SPECS) {
          if (!emaVisibility[spec.key]) continue;
          const emaVal = point?.[spec.key];
          if (emaVal !== null && emaVal !== undefined && Number.isFinite(emaVal)) {
            values.push(emaVal);
          }
        }
      }
    }

    if (avgCostChartPrice !== null) values.push(avgCostChartPrice);
    if (targetUpside !== null) values.push(targetUpside);
    if (targetDownside !== null) values.push(targetDownside);

    if (values.length === 0) return ['auto', 'auto'];

    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);

    if (minVal === maxVal) {
      const pad = minVal === 0 ? 1 : Math.abs(minVal) * 0.05;
      return [Math.max(0, minVal - pad), maxVal + pad];
    }

    const pad = (maxVal - minVal) * 0.08;
    const domainMin = minVal >= 0 ? Math.max(0, minVal - pad) : minVal - pad;
    const domainMax = maxVal + pad;

    return [domainMin, domainMax];
  }, [
    visibleHistory,
    enableEmaIndicators,
    emaVisibility,
    avgCostChartPrice,
    targetUpside,
    targetDownside,
  ]);

  const closeLineStroke = isDark ? '#2E89FF' : '#0064E0';
  const gridStroke = 'var(--border-hairline)';
  const axisStroke = 'var(--border-hairline)';
  const tickFill = 'var(--text-muted)';
  const cursorStroke = 'var(--border-input)';
  const dotStroke = 'var(--bg-card)';
  const avgCostLineStroke = isDark ? '#5AA3FF' : '#0064E0';
  const avgCostLabelFill = isDark ? '#5AA3FF' : '#0064E0';
  const upsideLineStroke = isDark ? '#3FB950' : '#31A24C';
  const upsideLabelFill = isDark ? '#3FB950' : '#31A24C';
  const downsideLineStroke = '#F7B928';
  const downsideLabelFill = isDark ? '#F7B928' : '#9A6700';
  const gradientId = `priceAreaGradient-${activeTickerId ?? 'default'}`;

  return (
    <section
      aria-label={
        enableEmaIndicators
          ? 'กราฟราคาปิดและเส้นค่าเฉลี่ยเคลื่อนที่ EMA'
          : 'กราฟราคาปิดย้อนหลัง 120 วัน'
      }
      className="card-executive p-5 sm:p-6"
    >
      {/* Top Bar: Stock Header + Dropdown */}
      <div className="flex flex-col gap-4 border-b border-[var(--border-hairline)] pb-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs md:text-sm font-semibold tracking-[0.02em] text-[var(--text-muted)]">
              {enableEmaIndicators
                ? 'กราฟราคาปิดและเส้นค่าเฉลี่ยเคลื่อนที่ (EMA)'
                : 'กราฟราคาปิดย้อนหลัง 120 วันทำการ'}
            </span>
            {isTopMover && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--brand-primary)]/30 bg-[var(--brand-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-primary)]">
                <Flame className="h-3 w-3" />
                Top Mover (1D)
              </span>
            )}
          </div>

          {selectedStock ? (
            <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="font-display text-xl md:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                {selectedStock.symbol}
              </h2>
              <MarketBadge market={selectedStock.market} />
              <span className="text-xs md:text-sm font-medium text-[var(--text-secondary)]">
                {selectedStock.company_name ?? '—'}
              </span>
              {selectedStock.sector && (
                <span className="text-xs md:text-sm text-[var(--text-muted)]">
                  • {selectedStock.sector}
                </span>
              )}
            </div>
          ) : (
            <p className="mt-2 text-sm text-[var(--text-muted)]">ไม่มีข้อมูลหุ้นให้แสดงกราฟ</p>
          )}
        </div>

        {/* Right Controls: Timeframe Switcher + Optional Ticker Selector */}
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-end lg:items-end">
          <div className="flex flex-col gap-1">
            <span className="text-xs md:text-sm font-medium text-[var(--text-muted)]">
              ช่วงเวลากราฟ
            </span>
            {enableEmaIndicators ? (
              <div
                role="group"
                aria-label="เลือกช่วงเวลาแสดงกราฟราคา"
                className="inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] p-0.5"
              >
                {EMA_TIMEFRAME_OPTIONS.map((opt) => {
                  const isActive = emaRangeId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setEmaRangeId(opt.id)}
                      className={`cursor-pointer rounded-full px-3.5 py-1 text-xs md:text-sm font-semibold tabular-nums transition-colors ${
                        isActive
                          ? 'bg-[var(--btn-ink)] text-[var(--btn-on-ink)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div
                role="group"
                aria-label="เลือกช่วงเวลาแสดงกราฟราคา"
                className="inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] p-0.5"
              >
                {TIMEFRAME_OPTIONS.map((opt) => {
                  const isActive = timeframeDays === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setTimeframeDays(opt.value)}
                      className={`cursor-pointer rounded-full px-3.5 py-1 text-xs md:text-sm font-semibold tabular-nums transition-colors ${
                        isActive
                          ? 'bg-[var(--btn-ink)] text-[var(--btn-on-ink)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {!hideTickerSelector && (
            <div className="w-full sm:w-72">
              <label
                htmlFor="chart-ticker-select"
                className="mb-1 block text-xs md:text-sm font-medium text-[var(--text-muted)]"
              >
                เลือกหุ้นที่ต้องการดูกราฟ
              </label>
              <select
                id="chart-ticker-select"
                value={selectedStock?.id ?? ''}
                onChange={(e) => onSelectTicker(e.target.value)}
                disabled={stocks.length === 0}
                className="input-executive w-full cursor-pointer px-3 py-2 text-xs md:text-sm font-medium tabular-nums disabled:cursor-not-allowed disabled:opacity-60"
              >
                {stocks.length === 0 ? (
                  <option value="">ไม่มีรายการหุ้น</option>
                ) : (
                  stocks.map((item) => {
                    const pctText =
                      item?.change1dPct !== null && item?.change1dPct !== undefined
                        ? ` (${formatPercent(item.change1dPct)})`
                        : '';
                    const topTag = item?.id === topMoverId ? ' ★ Top Mover' : '';
                    return (
                      <option key={item.id} value={item.id}>
                        {item?.symbol ?? '—'} [{item?.market ?? 'N/A'}] — {item?.company_name ?? ''}
                        {pctText}
                        {topTag}
                      </option>
                    );
                  })
                )}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Selected Ticker Telemetry Row */}
      {selectedStock && (
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
          <div>
            <p className="text-xs md:text-sm font-medium text-slate-600 dark:text-slate-400">
              ราคาปิดล่าสุด
              {displayLatestTradeDate
                ? ` (${formatDateTH(displayLatestTradeDate)})`
                : ''}
            </p>
            <div className="mt-0.5 flex items-center gap-2.5">
              <span className="font-display text-xl md:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-50">
                {formatPrice(displayLatestClose, selectedStock?.currency)}
              </span>
              <DeltaPill valuePct={displayChange1dPct} size="md" />
            </div>
          </div>

          {periodChangePct !== null && (
            <div className="border-l border-slate-200 pl-5 dark:border-slate-800">
              <p className="text-xs md:text-sm font-medium text-slate-600 dark:text-slate-400">
                เปลี่ยนแปลง ({enableEmaIndicators ? selectedEmaRange.label : `${timeframeDays}D`} •{' '}
                {visibleHistory.length} วันทำการ)
              </p>
              <p
                className={`mt-1 text-base md:text-lg font-bold tabular-nums ${
                  periodChangePct > 0
                    ? 'text-[#10B981] dark:text-emerald-400'
                    : periodChangePct < 0
                      ? 'text-[#F43F5E] dark:text-rose-400'
                      : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {formatPercent(periodChangePct)}
              </p>
            </div>
          )}

          {range120d.high !== null && range120d.low !== null && (
            <div className="border-l border-slate-200 pl-5 dark:border-slate-800">
              <p className="text-xs md:text-sm font-medium text-slate-600 dark:text-slate-400">
                สูงสุด / ต่ำสุด ({enableEmaIndicators ? selectedEmaRange.label : '120D'})
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-1.5 text-base md:text-lg font-semibold tabular-nums">
                <span className="text-[#10B981] dark:text-emerald-400">
                  {formatPrice(range120d.high, selectedStock?.currency)}
                </span>
                <span className="text-xs md:text-sm text-slate-400 dark:text-slate-500">/</span>
                <span className="text-[#F43F5E] dark:text-rose-400">
                  {formatPrice(range120d.low, selectedStock?.currency)}
                </span>
              </div>
            </div>
          )}

          {positionMetrics?.avgCostThb !== null && positionMetrics?.avgCostThb !== undefined && (
            <div className="border-l border-slate-200 pl-5 dark:border-slate-800">
              <p className="flex items-center gap-1.5 text-xs md:text-sm font-medium text-slate-600 dark:text-slate-400">
                {avgCostChartPrice !== null ? (
                  <span
                    aria-hidden="true"
                    className="inline-block w-3 border-t-2 border-dashed border-[#6366F1] dark:border-[#818CF8]"
                  />
                ) : (
                  <TrendingUp className="h-3.5 w-3.5" />
                )}
                ต้นทุนเฉลี่ย (Avg Cost)
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums">
                <span className="text-base md:text-lg font-semibold text-slate-900 dark:text-slate-50">
                  {formatThbAmount(positionMetrics.avgCostThb)}
                </span>
                {vsAvgCostPct !== null ? (
                  <span
                    className={`text-xs md:text-sm font-semibold ${
                      vsAvgCostPct >= 0
                        ? 'text-[#10B981] dark:text-emerald-400'
                        : 'text-[#F43F5E] dark:text-rose-400'
                    }`}
                  >
                    ({formatPercent(vsAvgCostPct)})
                  </span>
                ) : (
                  <span className="text-xs md:text-sm font-semibold text-slate-400 dark:text-slate-500">
                    (-)
                  </span>
                )}
              </div>
              {approxLocalAvgCost && (
                <p className="mt-0.5 text-xs font-normal text-slate-500 tabular-nums dark:text-slate-400">
                  {approxLocalAvgCost}
                </p>
              )}
            </div>
          )}

          {targetUpside !== null && (
            <div className="border-l border-slate-200 pl-5 dark:border-slate-800">
              <p className="flex items-center gap-1.5 text-xs md:text-sm font-medium text-slate-600 dark:text-slate-400">
                <span
                  aria-hidden="true"
                  className="inline-block w-3 border-t-2 border-dashed border-[#10B981]"
                />
                Target Upside
              </p>
              <div className="mt-1 flex items-center gap-2 tabular-nums">
                <span className="text-base md:text-lg font-semibold text-[#10B981] dark:text-emerald-400">
                  {formatPrice(targetUpside, selectedStock?.currency)}
                </span>
                {vsUpsidePct !== null && (
                  <span
                    className={`text-xs md:text-sm font-semibold ${
                      vsUpsidePct >= 0
                        ? 'text-[#10B981] dark:text-emerald-400'
                        : 'text-[#F43F5E] dark:text-rose-400'
                    }`}
                  >
                    (Upside {formatPercent(vsUpsidePct)})
                  </span>
                )}
              </div>
            </div>
          )}

          {targetDownside !== null && (
            <div className="border-l border-slate-200 pl-5 dark:border-slate-800">
              <p className="flex items-center gap-1.5 text-xs md:text-sm font-medium text-slate-600 dark:text-slate-400">
                <span
                  aria-hidden="true"
                  className="inline-block w-3 border-t-2 border-dashed border-[#F97316]"
                />
                Target Downside
              </p>
              <div className="mt-1 flex items-center gap-2 tabular-nums">
                <span className="text-base md:text-lg font-semibold text-[#C2410C] dark:text-orange-400">
                  {formatPrice(targetDownside, selectedStock?.currency)}
                </span>
                {vsDownsidePct !== null && (
                  <span
                    className={`text-xs md:text-sm font-semibold ${
                      vsDownsidePct <= 0
                        ? 'text-[#F43F5E] dark:text-rose-400'
                        : 'text-[#10B981] dark:text-emerald-400'
                    }`}
                  >
                    (Downside {formatPercent(vsDownsidePct)})
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* EMA Toggle Pill Chips (Stock Detail Mode only) */}
      {enableEmaIndicators && selectedStock && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--border-hairline)] pt-3.5">
          <div
            role="group"
            aria-label="เปิด-ปิดเส้นตัวชี้วัด EMA"
            className="flex flex-wrap items-center gap-2"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] tabular-nums">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: closeLineStroke }}
              />
              <span>ราคาปิด</span>
            </span>

            {EMA_INDICATOR_SPECS.map((spec) => {
              const isOn = Boolean(emaVisibility[spec.key]);
              const lineColor = isDark ? spec.darkColor : spec.lightColor;
              const latestEmaVal = latestPoint?.[spec.key];
              const hasValidLatest =
                latestEmaVal !== null &&
                latestEmaVal !== undefined &&
                Number.isFinite(Number(latestEmaVal));

              return (
                <button
                  key={spec.key}
                  type="button"
                  aria-pressed={isOn}
                  onClick={() => toggleEmaLine(spec.key)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tabular-nums transition-all ${
                    isOn
                      ? 'border-[var(--border-input)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-muted)] opacity-60 hover:opacity-90'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full transition-opacity"
                    style={{
                      backgroundColor: lineColor,
                      opacity: isOn ? 1 : 0.4,
                    }}
                  />
                  <span className={isOn ? '' : 'line-through'}>{spec.label}</span>
                  {isOn && (
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">
                      {hasValidLatest
                        ? formatPrice(Number(latestEmaVal), selectedStock?.currency)
                        : '-'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {!isLoadingHistory && enrichedFullHistory.length > 0 && (
            <span className="text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
              ฐานคำนวณ EMA: {enrichedFullHistory.length} วันทำการ
              {enrichedFullHistory.length < 200 ? ' (ข้อมูล < 200 วัน)' : ''}
            </span>
          )}
        </div>
      )}

      {/* Recharts Price / EMA Chart */}
      <div className="mt-5 h-72 w-full min-w-0 sm:h-80">
        {isLoadingHistory ? (
          <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-4 text-center">
            <Loader2 className="mb-2 h-6 w-6 animate-spin text-[var(--brand-primary)]" />
            <p className="text-xs font-medium text-[var(--text-muted)] md:text-sm">
              {enableEmaIndicators
                ? 'กำลังโหลดข้อมูลราคาปิดย้อนหลัง 2 ปีเพื่อคำนวณ EMA...'
                : 'กำลังโหลดข้อมูลราคาปิดย้อนหลัง 120 วันทำการ...'}
            </p>
          </div>
        ) : hasEnoughHistory ? (
          <ResponsiveContainer width="100%" height="100%">
            {enableEmaIndicators ? (
              <LineChart data={visibleHistory} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="trade_date"
                  tickFormatter={formatShortChartDate}
                  tick={{
                    fill: tickFill,
                    fontSize: 12,
                    style: { fontVariantNumeric: 'tabular-nums' },
                  }}
                  axisLine={{ stroke: axisStroke }}
                  tickLine={false}
                  minTickGap={36}
                />
                <YAxis
                  domain={yAxisDomain}
                  padding={{ top: 12, bottom: 12 }}
                  orientation="right"
                  tickFormatter={(val) =>
                    selectedStock?.currency?.toUpperCase() === 'JPY'
                      ? Math.round(val).toLocaleString('en-US')
                      : Number(val).toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })
                  }
                  tick={{
                    fill: tickFill,
                    fontSize: 12,
                    style: { fontVariantNumeric: 'tabular-nums' },
                  }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                />
                <Tooltip
                  content={
                    <ChartTooltip
                      currency={selectedStock?.currency}
                      avgCostChartPrice={avgCostChartPrice}
                      enableEmaIndicators
                      emaVisibility={emaVisibility}
                      isDark={isDark}
                    />
                  }
                  cursor={{ stroke: cursorStroke, strokeWidth: 1, strokeDasharray: '3 3' }}
                />
                {avgCostChartPrice !== null && (
                  <ReferenceLine
                    y={avgCostChartPrice}
                    stroke={avgCostLineStroke}
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    ifOverflow="extendDomain"
                    label={{
                      value: `ทุนเฉลี่ย ${formatPrice(avgCostChartPrice, selectedStock?.currency)}`,
                      position: 'insideTopRight',
                      fill: avgCostLabelFill,
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  />
                )}
                {targetUpside !== null && (
                  <ReferenceLine
                    y={targetUpside}
                    stroke={upsideLineStroke}
                    strokeDasharray="5 4"
                    strokeWidth={1.5}
                    ifOverflow="extendDomain"
                    label={{
                      value: `Target Upside ${formatPrice(targetUpside, selectedStock?.currency)}`,
                      position: 'insideTopLeft',
                      fill: upsideLabelFill,
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  />
                )}
                {targetDownside !== null && (
                  <ReferenceLine
                    y={targetDownside}
                    stroke={downsideLineStroke}
                    strokeDasharray="5 4"
                    strokeWidth={1.5}
                    ifOverflow="extendDomain"
                    label={{
                      value: `Target Downside ${formatPrice(targetDownside, selectedStock?.currency)}`,
                      position: 'insideBottomLeft',
                      fill: downsideLabelFill,
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="close_price"
                  name="ราคาปิด"
                  stroke={closeLineStroke}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{
                    r: 4,
                    fill: closeLineStroke,
                    stroke: dotStroke,
                    strokeWidth: 2,
                  }}
                  isAnimationActive={false}
                />
                {EMA_INDICATOR_SPECS.map((spec) => {
                  if (!emaVisibility[spec.key]) return null;
                  const lineColor = isDark ? spec.darkColor : spec.lightColor;
                  return (
                    <Line
                      key={spec.key}
                      type="monotone"
                      dataKey={spec.key}
                      name={spec.label}
                      stroke={lineColor}
                      strokeWidth={1.5}
                      dot={false}
                      connectNulls={false}
                      activeDot={{
                        r: 3,
                        fill: lineColor,
                        stroke: dotStroke,
                        strokeWidth: 1.5,
                      }}
                      isAnimationActive={false}
                    />
                  );
                })}
              </LineChart>
            ) : (
              <AreaChart data={visibleHistory} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={strokeColor} stopOpacity={isDark ? 0.24 : 0.18} />
                    <stop offset="100%" stopColor={strokeColor} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="trade_date"
                  tickFormatter={formatShortChartDate}
                  tick={{
                    fill: tickFill,
                    fontSize: 12,
                    style: { fontVariantNumeric: 'tabular-nums' },
                  }}
                  axisLine={{ stroke: axisStroke }}
                  tickLine={false}
                  minTickGap={36}
                />
                <YAxis
                  domain={yAxisDomain}
                  padding={{ top: 12, bottom: 12 }}
                  orientation="right"
                  tickFormatter={(val) =>
                    selectedStock?.currency?.toUpperCase() === 'JPY'
                      ? Math.round(val).toLocaleString('en-US')
                      : Number(val).toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })
                  }
                  tick={{
                    fill: tickFill,
                    fontSize: 12,
                    style: { fontVariantNumeric: 'tabular-nums' },
                  }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                />
                <Tooltip
                  content={
                    <ChartTooltip
                      currency={selectedStock?.currency}
                      avgCostChartPrice={avgCostChartPrice}
                    />
                  }
                  cursor={{ stroke: cursorStroke, strokeWidth: 1, strokeDasharray: '3 3' }}
                />
                {avgCostChartPrice !== null && (
                  <ReferenceLine
                    y={avgCostChartPrice}
                    stroke={avgCostLineStroke}
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    ifOverflow="extendDomain"
                    label={{
                      value: `ทุนเฉลี่ย ${formatPrice(avgCostChartPrice, selectedStock?.currency)}`,
                      position: 'insideTopRight',
                      fill: avgCostLabelFill,
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  />
                )}
                {targetUpside !== null && (
                  <ReferenceLine
                    y={targetUpside}
                    stroke={upsideLineStroke}
                    strokeDasharray="5 4"
                    strokeWidth={1.5}
                    ifOverflow="extendDomain"
                    label={{
                      value: `Target Upside ${formatPrice(targetUpside, selectedStock?.currency)}`,
                      position: 'insideTopLeft',
                      fill: upsideLabelFill,
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  />
                )}
                {targetDownside !== null && (
                  <ReferenceLine
                    y={targetDownside}
                    stroke={downsideLineStroke}
                    strokeDasharray="5 4"
                    strokeWidth={1.5}
                    ifOverflow="extendDomain"
                    label={{
                      value: `Target Downside ${formatPrice(targetDownside, selectedStock?.currency)}`,
                      position: 'insideBottomLeft',
                      fill: downsideLabelFill,
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="close_price"
                  stroke={strokeColor}
                  strokeWidth={2}
                  fill={`url(#${gradientId})`}
                  dot={false}
                  activeDot={{
                    r: 4,
                    fill: strokeColor,
                    stroke: dotStroke,
                    strokeWidth: 2,
                  }}
                  isAnimationActive={false}
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-4 text-center">
            <LineChartIcon className="mb-2 h-7 w-7 text-[var(--text-muted)]" />
            <p className="text-sm font-semibold text-[var(--text-primary)] md:text-base">
              ยังไม่มีข้อมูลราคาย้อนหลังเพียงพอสำหรับแสดงกราฟ
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums md:text-sm">
              {selectedStock
                ? fullHistory.length === 1
                  ? `พบข้อมูลราคาปิดของ ${selectedStock.symbol} เพียง 1 วันทำการในตาราง stock_prices (ต้องการอย่างน้อย 2 วันทำการ)`
                  : `ไม่พบข้อมูลราคาย้อนหลังสำหรับ ${selectedStock.symbol} ในตาราง stock_prices`
                : 'กรุณาเลือกหลักทรัพย์หรือตรวจสอบข้อมูลใน Supabase'}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
