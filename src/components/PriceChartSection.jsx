import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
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
} from '../utils/portfolioCalculations';
import { DeltaPill, MarketBadge } from './Badges';

const MAX_CHART_TRADING_DAYS = 120;

function normalizePriceRows(rows) {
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
    .slice(-MAX_CHART_TRADING_DAYS);
}

function ChartTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="flyout-executive min-w-[190px] p-3 text-xs md:text-sm">
      <p className="mb-1.5 border-b border-slate-200 pb-1 font-semibold text-slate-900 dark:border-slate-700 dark:text-slate-50">
        {formatDateTH(point.trade_date)}
      </p>
      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-400">ราคาปิด</span>
          <span className="font-semibold text-slate-900 dark:text-slate-50">
            {formatPrice(point.close_price, currency)}
          </span>
        </div>
        {point.open_price !== null && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-600 dark:text-slate-400">เปิด</span>
            <span className="text-slate-700 dark:text-slate-200">
              {formatPrice(point.open_price, currency)}
            </span>
          </div>
        )}
        {point.high_price !== null && point.low_price !== null && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-600 dark:text-slate-400">สูงสุด / ต่ำสุด</span>
            <span className="text-slate-700 dark:text-slate-200">
              {formatPrice(point.high_price, currency)} / {formatPrice(point.low_price, currency)}
            </span>
          </div>
        )}
        {point.volume !== null && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-600 dark:text-slate-400">ปริมาณซื้อขาย</span>
            <span className="text-slate-700 dark:text-slate-200">
              {formatCompactNumber(point.volume)}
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
  isDark = false,
}) {
  const selectedStock = useMemo(
    () => stocks.find((s) => s.id === selectedTickerId) ?? stocks[0] ?? null,
    [stocks, selectedTickerId]
  );

  const [priceQueryState, setPriceQueryState] = useState({
    tickerId: null,
    rows: [],
    loading: false,
    error: null,
  });

  // Query stock_prices directly for the selected ticker's latest 120 trading days
  // and sort chronologically ascending (oldest -> newest) for chart rendering.
  useEffect(() => {
    const tickerId = selectedStock?.id ?? null;
    if (!tickerId || !supabase) {
      setPriceQueryState({ tickerId: null, rows: [], loading: false, error: null });
      return undefined;
    }

    let cancelled = false;
    setPriceQueryState((prev) => ({
      tickerId,
      rows: prev.tickerId === tickerId ? prev.rows : [],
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
          .eq('ticker_id', tickerId)
          .order('trade_date', { ascending: false })
          .limit(MAX_CHART_TRADING_DAYS);

        if (error) throw error;
        if (cancelled) return;

        // Sort ascending: true (oldest -> newest) after grabbing the latest 120 trading days
        const sortedAsc = normalizePriceRows(data);
        setPriceQueryState({
          tickerId,
          rows: sortedAsc,
          loading: false,
          error: null,
        });
      } catch (err) {
        if (cancelled) return;
        console.error('Failed to query stock_prices for chart:', err);
        setPriceQueryState({
          tickerId,
          rows: [],
          loading: false,
          error: err?.message ?? 'ไม่สามารถโหลดข้อมูลราคาย้อนหลังได้',
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedStock]);

  const fallbackHistory = useMemo(
    () => normalizePriceRows(selectedStock?.priceHistory ?? []),
    [selectedStock]
  );

  const isLoadingHistory =
    Boolean(selectedStock?.id && supabase) &&
    (priceQueryState.tickerId !== selectedStock.id || priceQueryState.loading);

  const history = useMemo(() => {
    if (!selectedStock?.id) return [];
    if (priceQueryState.tickerId === selectedStock.id && !priceQueryState.loading) {
      if (!priceQueryState.error) {
        return priceQueryState.rows;
      }
      return fallbackHistory;
    }
    return fallbackHistory;
  }, [selectedStock?.id, priceQueryState, fallbackHistory]);

  const hasHistory = history.length > 0;
  const isTopMover = Boolean(selectedStock && topMoverId && selectedStock.id === topMoverId);

  const latestPoint = history.length > 0 ? history[history.length - 1] : null;
  const prevPoint = history.length > 1 ? history[history.length - 2] : null;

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

  // Determine stroke color per DESIGN.md: #10B981 gain, #F43F5E decline, #0284C7 neutral
  const strokeColor =
    displayChange1dPct === null || displayChange1dPct === 0
      ? '#0284C7'
      : displayChange1dPct > 0
        ? '#10B981'
        : '#F43F5E';

  // Period performance over the displayed 120-day window
  const periodChangePct = useMemo(() => {
    if (history.length < 2) return null;
    const first = history[0]?.close_price;
    const last = history[history.length - 1]?.close_price;
    if (!first || !last) return null;
    return ((last - first) / first) * 100;
  }, [history]);

  // Unrealized P&L vs avg_cost (FX-adjusted via portfolio_summary), Target Upside, and Target Downside
  const positionMetrics = useMemo(
    () =>
      computeStockPositionMetrics(selectedStock, {
        portfolioSummary,
        latestCloseOverride: displayLatestClose,
      }),
    [selectedStock, portfolioSummary, displayLatestClose]
  );
  const vsAvgCostPct = positionMetrics.pnlPct;
  const approxLocalAvgCost = formatApproxLocalCost(
    positionMetrics.avgCostLocal,
    positionMetrics.currency
  );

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

  // Auto-scale Y-axis domain to encompass price history, target_upside, and target_downside
  const yAxisDomain = useMemo(() => {
    const values = history
      .map((point) => point.close_price)
      .filter((val) => val !== null && Number.isFinite(val));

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
  }, [history, targetUpside, targetDownside]);

  const gridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const axisStroke = isDark ? '#334155' : '#E2E8F0';
  const tickFill = isDark ? '#94A3B8' : '#64748B';
  const cursorStroke = isDark ? '#475569' : '#CBD5E1';
  const dotStroke = isDark ? '#111827' : '#FFFFFF';
  const upsideLabelFill = isDark ? '#34D399' : '#047857';
  const downsideLabelFill = isDark ? '#FB923C' : '#C2410C';

  return (
    <section aria-label="กราฟราคาปิดย้อนหลัง 120 วัน" className="card-executive p-5 sm:p-6">
      {/* Top Bar: Stock Header + Dropdown */}
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 dark:border-slate-800 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs md:text-sm font-semibold tracking-[0.02em] text-slate-600 dark:text-slate-400">
              กราฟราคาปิดย้อนหลัง 120 วันทำการ
            </span>
            {isTopMover && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-2.5 py-0.5 text-xs font-semibold text-[#0369A1] dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300">
                <Flame className="h-3 w-3" />
                Top Mover (1D)
              </span>
            )}
          </div>

          {selectedStock ? (
            <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="font-display text-xl md:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                {selectedStock.symbol}
              </h2>
              <MarketBadge market={selectedStock.market} />
              <span className="text-xs md:text-sm font-medium text-slate-600 dark:text-slate-300">
                {selectedStock.company_name ?? '—'}
              </span>
              {selectedStock.sector && (
                <span className="text-xs md:text-sm text-slate-500 dark:text-slate-400">
                  • {selectedStock.sector}
                </span>
              )}
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">ไม่มีข้อมูลหุ้นให้แสดงกราฟ</p>
          )}
        </div>

        {/* Ticker Selector Dropdown */}
        {!hideTickerSelector && (
          <div className="w-full sm:w-80 lg:w-72">
            <label
              htmlFor="chart-ticker-select"
              className="mb-1 block text-xs font-semibold tracking-wide text-slate-600 dark:text-slate-400"
            >
              เลือกหุ้นที่ต้องการดูกราฟ
            </label>
            <select
              id="chart-ticker-select"
              value={selectedStock?.id ?? ''}
              onChange={(e) => onSelectTicker(e.target.value)}
              disabled={stocks.length === 0}
              className="input-executive w-full cursor-pointer px-3 py-2 text-xs md:text-sm font-medium tabular-nums disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {stocks.length === 0 ? (
                <option value="">ไม่มีรายการหุ้น</option>
              ) : (
                stocks.map((item) => {
                  const pctText =
                    item.change1dPct !== null ? ` (${formatPercent(item.change1dPct)})` : '';
                  const topTag = item.id === topMoverId ? ' ★ Top Mover' : '';
                  return (
                    <option key={item.id} value={item.id}>
                      {item.symbol} [{item.market ?? 'N/A'}] — {item.company_name ?? ''}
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
                {formatPrice(displayLatestClose, selectedStock.currency)}
              </span>
              <DeltaPill valuePct={displayChange1dPct} size="md" />
            </div>
          </div>

          {periodChangePct !== null && (
            <div className="border-l border-slate-200 pl-5 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                เปลี่ยนแปลงช่วง {history.length} วันทำการ
              </p>
              <p
                className={`mt-1 text-sm md:text-base font-bold tabular-nums ${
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

          {!isLoadingHistory && history.length === 1 && (
            <div className="border-l border-slate-200 pl-5 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                จำนวนข้อมูลราคาย้อนหลัง
              </p>
              <p className="mt-1 text-xs md:text-sm font-medium text-slate-600 tabular-nums dark:text-slate-400">
                มีข้อมูล 1 วันทำการในระบบ
              </p>
            </div>
          )}

          {positionMetrics.avgCostThb !== null && (
            <div className="border-l border-slate-200 pl-5 dark:border-slate-800">
              <p className="flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                <TrendingUp className="h-3.5 w-3.5" />
                ต้นทุนเฉลี่ย (Avg Cost)
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums">
                <span className="text-sm md:text-base font-semibold text-slate-900 dark:text-slate-50">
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
              <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                <span
                  aria-hidden="true"
                  className="inline-block w-3 border-t-2 border-dashed border-[#10B981]"
                />
                Target Upside
              </p>
              <div className="mt-1 flex items-center gap-2 tabular-nums">
                <span className="text-sm md:text-base font-semibold text-[#10B981] dark:text-emerald-400">
                  {formatPrice(targetUpside, selectedStock.currency)}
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
              <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                <span
                  aria-hidden="true"
                  className="inline-block w-3 border-t-2 border-dashed border-[#F97316]"
                />
                Target Downside
              </p>
              <div className="mt-1 flex items-center gap-2 tabular-nums">
                <span className="text-sm md:text-base font-semibold text-[#C2410C] dark:text-orange-400">
                  {formatPrice(targetDownside, selectedStock.currency)}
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

      {/* Recharts Area/Line Chart */}
      <div className="mt-5 w-full h-72 sm:h-80 min-w-0">
        {isLoadingHistory && !hasHistory ? (
          <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 text-center dark:border-slate-700 dark:bg-slate-800/80">
            <Loader2 className="mb-2 h-6 w-6 animate-spin text-[#0284C7] dark:text-sky-400" />
            <p className="text-xs md:text-sm font-medium text-slate-600 dark:text-slate-400">
              กำลังโหลดข้อมูลราคาปิดย้อนหลัง 120 วันทำการ...
            </p>
          </div>
        ) : hasHistory ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={history} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
              <defs>
                <linearGradient id="priceAreaGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={strokeColor} stopOpacity={isDark ? 0.24 : 0.18} />
                  <stop offset="100%" stopColor={strokeColor} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis
                dataKey="trade_date"
                tickFormatter={formatShortChartDate}
                tick={{ fill: tickFill, fontSize: 12 }}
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
                tick={{ fill: tickFill, fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                width={68}
              />
              <Tooltip
                content={<ChartTooltip currency={selectedStock?.currency} />}
                cursor={{ stroke: cursorStroke, strokeWidth: 1, strokeDasharray: '3 3' }}
              />
              {targetUpside !== null && (
                <ReferenceLine
                  y={targetUpside}
                  stroke="#10B981"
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
                  stroke="#F97316"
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
                strokeWidth={1.75}
                fill="url(#priceAreaGradient)"
                dot={
                  history.length === 1
                    ? {
                        r: 4,
                        fill: strokeColor,
                        stroke: dotStroke,
                        strokeWidth: 2,
                      }
                    : false
                }
                activeDot={{
                  r: 4,
                  fill: strokeColor,
                  stroke: dotStroke,
                  strokeWidth: 2,
                }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 text-center dark:border-slate-700 dark:bg-slate-800/80">
            <LineChartIcon className="mb-2 h-7 w-7 text-slate-400 dark:text-slate-500" />
            <p className="text-sm md:text-base font-semibold text-slate-700 dark:text-slate-200">
              ยังไม่มีข้อมูลราคาปิดย้อนหลังในตาราง stock_prices
            </p>
            <p className="mt-1 text-xs md:text-sm text-slate-600 dark:text-slate-400">
              {selectedStock
                ? `ไม่พบข้อมูลราคาสำหรับ ${selectedStock.symbol}`
                : 'กรุณาเลือกหลักทรัพย์หรือตรวจสอบข้อมูลใน Supabase'}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
