import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, Inbox, TrendingUp } from 'lucide-react';
import {
  formatDateTH,
  formatNumber,
  formatPercent,
  toFiniteNumber,
} from '../lib/formatters';

function formatThb(value) {
  const num = toFiniteNumber(value);
  if (num === null) return '-';
  const sign = num < 0 ? '-' : '';
  return `${sign}฿${formatNumber(Math.abs(num), 2)}`;
}

function formatSignedThb(value) {
  const num = toFiniteNumber(value);
  if (num === null) return '-';
  const sign = num > 0 ? '+' : num < 0 ? '-' : '';
  return `${sign}฿${formatNumber(Math.abs(num), 2)}`;
}

function formatCompactThbAxis(value) {
  const num = toFiniteNumber(value);
  if (num === null) return '';
  if (num === 0) return '฿0';
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000;
    const formatted = Number.isInteger(m) ? String(m) : m.toFixed(1).replace(/\.0$/, '');
    return `${sign}฿${formatted}M`;
  }
  if (abs >= 1_000) {
    const k = abs / 1_000;
    const formatted = abs >= 10_000 ? String(Math.round(k)) : k.toFixed(1).replace(/\.0$/, '');
    return `${sign}฿${formatted}K`;
  }
  return `${sign}฿${Math.round(abs)}`;
}

function YearlyGrowthTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  const pnl = toFiniteNumber(item?.unrealized_pnl_thb);
  const realizedPnl = toFiniteNumber(item?.realized_pnl_thb);
  const roi = toFiniteNumber(item?.roi_pct);
  const yoy = toFiniteNumber(item?.yoy_growth_pct);

  const pnlColor =
    pnl === null
      ? 'text-slate-400 dark:text-slate-500'
      : pnl > 0
        ? 'text-[#10B981] dark:text-emerald-400'
        : pnl < 0
          ? 'text-[#F43F5E] dark:text-rose-400'
          : 'text-slate-900 dark:text-slate-50';

  const realizedPnlColor =
    realizedPnl === null || realizedPnl === 0
      ? 'text-slate-400 dark:text-slate-500'
      : realizedPnl > 0
        ? 'text-[#10B981] dark:text-emerald-400'
        : 'text-[#F43F5E] dark:text-rose-400';

  const roiColor =
    roi === null
      ? 'text-slate-400 dark:text-slate-500'
      : roi > 0
        ? 'text-[#10B981] dark:text-emerald-400'
        : roi < 0
          ? 'text-[#F43F5E] dark:text-rose-400'
          : 'text-slate-700 dark:text-slate-300';

  const yoyColor =
    yoy === null
      ? 'text-slate-400 dark:text-slate-500'
      : yoy > 0
        ? 'text-[#10B981] dark:text-emerald-400'
        : yoy < 0
          ? 'text-[#F43F5E] dark:text-rose-400'
          : 'text-slate-700 dark:text-slate-300';

  return (
    <div className="min-w-[240px] max-w-[300px] rounded-lg border border-slate-200 bg-white p-3.5 text-xs md:text-sm text-slate-900 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      {/* Year & Latest Snapshot Date */}
      <div className="flex items-baseline justify-between gap-3 border-b border-slate-200 pb-2 dark:border-slate-700">
        <span className="font-display text-sm md:text-base font-bold text-slate-900 tabular-nums dark:text-slate-50">
          ปี {item.snapshot_year}
        </span>
        <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
          {item.snapshot_date ? formatDateTH(item.snapshot_date) : '-'}
        </span>
      </div>

      {/* Portfolio Breakdown */}
      <div className="mt-2.5 space-y-1.5 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="font-medium text-slate-700 dark:text-slate-300">มูลค่าพอร์ตรวม</span>
          <span className="font-bold text-[#0284C7] dark:text-sky-400">
            {formatThb(item.total_port_thb)}
          </span>
        </div>

        <div className="space-y-1 border-l-2 border-slate-200 pl-2.5 text-xs dark:border-slate-700">
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400">มูลค่าหุ้น</span>
            <span className="font-medium text-slate-800 dark:text-slate-200">
              {formatThb(item.total_value_thb)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400">เงินสด</span>
            <span className="font-medium text-slate-800 dark:text-slate-200">
              {formatThb(item.total_cash_thb)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 pt-1">
          <span className="text-slate-600 dark:text-slate-400">ต้นทุนรวม</span>
          <span className="font-semibold text-slate-900 dark:text-slate-50">
            {formatThb(item.total_cost_thb)}
          </span>
        </div>

        <div className="border-t border-slate-200/80 pt-2 dark:border-slate-700/80">
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-600 dark:text-slate-400">กำไร/ขาดทุน</span>
            <span className={`font-bold ${pnlColor}`}>{formatSignedThb(pnl)}</span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-4">
            <span className="text-slate-600 dark:text-slate-400">กำไร/ขาดทุนขาย (Realized)</span>
            <span className={`font-semibold ${realizedPnlColor}`}>
              {realizedPnl !== null ? formatSignedThb(realizedPnl) : '-'}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-4">
            <span className="text-slate-600 dark:text-slate-400">ROI %</span>
            <span className={`font-semibold ${roiColor}`}>
              {roi !== null ? formatPercent(roi) : '-'}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-4">
            <span className="text-slate-600 dark:text-slate-400">เติบโตเทียบปีก่อน (YoY)</span>
            <span className={`font-semibold ${yoyColor}`}>
              {yoy !== null ? formatPercent(yoy) : '-'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function getSignedTone(value) {
  if (value === null || value === 0) {
    return 'text-slate-400 dark:text-slate-500';
  }
  return value > 0
    ? 'text-[#10B981] dark:text-emerald-400'
    : 'text-[#F43F5E] dark:text-rose-400';
}

function YearlyPnlTooltip({ active, payload, unrealizedColor, realizedColor }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  const unrealizedPnl = toFiniteNumber(item?.unrealized_pnl_thb);
  const realizedPnl = toFiniteNumber(item?.realized_pnl_thb);
  const netPnl =
    unrealizedPnl === null && realizedPnl === null
      ? null
      : (unrealizedPnl ?? 0) + (realizedPnl ?? 0);

  return (
    <div className="min-w-[240px] max-w-[300px] rounded-lg border border-slate-200 bg-white p-3.5 text-xs md:text-sm text-slate-900 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      {/* Year & Latest Snapshot Date */}
      <div className="flex items-baseline justify-between gap-3 border-b border-slate-200 pb-2 dark:border-slate-700">
        <span className="font-display text-sm md:text-base font-bold text-slate-900 tabular-nums dark:text-slate-50">
          ปี {item.snapshot_year}
        </span>
        <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
          {item.snapshot_date ? formatDateTH(item.snapshot_date) : '-'}
        </span>
      </div>

      {/* P&L Breakdown */}
      <div className="mt-2.5 space-y-1.5 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-xs"
              style={{ backgroundColor: unrealizedColor }}
            />
            Unrealized PnL
          </span>
          <span className={`font-semibold ${getSignedTone(unrealizedPnl)}`}>
            {unrealizedPnl !== null ? formatSignedThb(unrealizedPnl) : '-'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-xs"
              style={{ backgroundColor: realizedColor }}
            />
            Total Realized
          </span>
          <span className={`font-semibold ${getSignedTone(realizedPnl)}`}>
            {realizedPnl !== null ? formatSignedThb(realizedPnl) : '-'}
          </span>
        </div>

        <div className="border-t border-slate-200/80 pt-2 dark:border-slate-700/80">
          <div className="flex items-center justify-between gap-4">
            <span className="font-medium text-slate-700 dark:text-slate-200">
              รวมกำไร/ขาดทุนสุทธิ
            </span>
            <span className={`font-bold ${getSignedTone(netPnl)}`}>
              {netPnl !== null ? formatSignedThb(netPnl) : '-'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PortfolioYearlyGrowthChart({ data = [], error = null, isDark = false }) {
  const [chartMode, setChartMode] = useState('value'); // 'value' | 'pnl'

  const chartData = useMemo(() => {
    if (!Array.isArray(data)) return [];
    return data
      .filter((row) => row?.snapshot_year !== null && row?.snapshot_year !== undefined)
      .map((row) => ({
        ...row,
        snapshotYearLabel: String(row.snapshot_year),
        total_cost_thb: toFiniteNumber(row?.total_cost_thb),
        total_value_thb: toFiniteNumber(row?.total_value_thb),
        total_cash_thb: toFiniteNumber(row?.total_cash_thb),
        total_port_thb: toFiniteNumber(row?.total_port_thb),
        unrealized_pnl_thb: toFiniteNumber(row?.unrealized_pnl_thb),
        realized_pnl_thb: toFiniteNumber(row?.realized_pnl_thb),
        roi_pct: toFiniteNumber(row?.roi_pct),
        yoy_growth_pct: toFiniteNumber(row?.yoy_growth_pct),
      }));
  }, [data]);

  const chartGridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const chartAxisStroke = isDark ? '#334155' : '#E2E8F0';
  const chartZeroLineStroke = isDark ? '#64748B' : '#94A3B8';
  const chartTickFill = isDark ? '#94A3B8' : '#475569';
  const chartYearTickFill = isDark ? '#F8FAFC' : '#0F172A';
  const chartCursorFill = isDark ? 'rgba(56, 189, 248, 0.1)' : 'rgba(2, 132, 199, 0.06)';
  const costBarFill = isDark ? '#64748B' : '#94A3B8';
  const portBarFill = isDark ? '#38BDF8' : '#0284C7';
  const unrealizedBarFill = isDark ? '#38BDF8' : '#0284C7';
  const realizedBarFill = isDark ? '#34D399' : '#10B981';

  const isPnlMode = chartMode === 'pnl';

  return (
    <section
      aria-label="กราฟมูลค่าพอร์ตรายปี"
      className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/50 sm:p-5"
    >
      <div className="mb-3 space-y-2.5 border-b border-slate-200 pb-3 dark:border-slate-700/80">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#0284C7] dark:text-sky-400" />
            <h3 className="font-display text-sm md:text-base font-bold text-slate-900 dark:text-slate-50">
              การเติบโตมูลค่าพอร์ตรายปี (Yearly Portfolio Growth)
            </h3>
          </div>

          <div
            role="tablist"
            aria-label="โหมดกราฟรายปี"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900/70"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isPnlMode}
              onClick={() => setChartMode('value')}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                !isPnlMode
                  ? 'bg-[#0284C7] text-white shadow-xs dark:bg-sky-500'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-50'
              }`}
            >
              มูลค่าพอร์ต
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isPnlMode}
              onClick={() => setChartMode('pnl')}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                isPnlMode
                  ? 'bg-[#0284C7] text-white shadow-xs dark:bg-sky-500'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-50'
              }`}
            >
              กำไร/ขาดทุน
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex flex-wrap items-center gap-3">
            {isPnlMode ? (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: unrealizedBarFill }}
                  />
                  Unrealized PnL
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: realizedBarFill }}
                  />
                  Total Realized
                </span>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: costBarFill }}
                  />
                  ต้นทุนรวม
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: portBarFill }}
                  />
                  มูลค่าพอร์ตรวม (หุ้น + เงินสด)
                </span>
              </>
            )}
          </div>
          <span className="rounded bg-slate-200/80 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
            THB
          </span>
        </div>
      </div>

      {error ? (
        <div
          role="status"
          className="flex h-56 flex-col items-center justify-center rounded-lg border border-dashed border-amber-300 bg-white px-4 text-center dark:border-amber-500/40 dark:bg-slate-900/50"
        >
          <AlertCircle className="mb-2 h-6 w-6 text-amber-500 dark:text-amber-400" />
          <p className="text-xs md:text-sm font-medium text-slate-700 dark:text-slate-200">
            ไม่สามารถโหลดข้อมูลกราฟมูลค่าพอร์ตรายปีได้ในขณะนี้
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            ข้อมูลพอร์ตส่วนอื่นยังคงแสดงผลตามปกติ
          </p>
        </div>
      ) : chartData.length === 0 ? (
        <div className="flex h-56 flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-4 text-center dark:border-slate-700 dark:bg-slate-900/50">
          <Inbox className="mb-2 h-6 w-6 text-slate-400 dark:text-slate-500" />
          <p className="text-xs md:text-sm font-medium text-slate-600 dark:text-slate-400">
            ยังไม่มีข้อมูลสรุปมูลค่าพอร์ตรายปีในฐานข้อมูล
          </p>
        </div>
      ) : (
        <div className="h-64 w-full sm:h-72">
          <ResponsiveContainer width="100%" height="100%">
            {isPnlMode ? (
              <BarChart
                key="yearly-pnl-chart"
                data={chartData}
                margin={{ top: 12, right: 16, left: 4, bottom: 4 }}
                barGap={8}
                barCategoryGap="28%"
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={chartGridStroke}
                  vertical={false}
                />
                <XAxis
                  dataKey="snapshotYearLabel"
                  tick={{ fill: chartYearTickFill, fontSize: 12, fontWeight: 600 }}
                  axisLine={{ stroke: chartAxisStroke }}
                  tickLine={false}
                />
                <YAxis
                  width={66}
                  tickFormatter={formatCompactThbAxis}
                  tick={{ fill: chartTickFill, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <ReferenceLine
                  y={0}
                  stroke={chartZeroLineStroke}
                  strokeWidth={1.5}
                />
                <Tooltip
                  content={
                    <YearlyPnlTooltip
                      unrealizedColor={unrealizedBarFill}
                      realizedColor={realizedBarFill}
                    />
                  }
                  cursor={{ fill: chartCursorFill }}
                />
                <Bar
                  dataKey="unrealized_pnl_thb"
                  name="Unrealized PnL"
                  fill={unrealizedBarFill}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="realized_pnl_thb"
                  name="Total Realized"
                  fill={realizedBarFill}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                  isAnimationActive={false}
                />
              </BarChart>
            ) : (
              <BarChart
                key="yearly-value-chart"
                data={chartData}
                margin={{ top: 12, right: 16, left: 4, bottom: 4 }}
                barGap={8}
                barCategoryGap="28%"
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={chartGridStroke}
                  vertical={false}
                />
                <XAxis
                  dataKey="snapshotYearLabel"
                  tick={{ fill: chartYearTickFill, fontSize: 12, fontWeight: 600 }}
                  axisLine={{ stroke: chartAxisStroke }}
                  tickLine={false}
                />
                <YAxis
                  width={66}
                  tickFormatter={formatCompactThbAxis}
                  tick={{ fill: chartTickFill, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={<YearlyGrowthTooltip />}
                  cursor={{ fill: chartCursorFill }}
                />
                <Bar
                  dataKey="total_cost_thb"
                  name="ต้นทุนรวม"
                  fill={costBarFill}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="total_port_thb"
                  name="มูลค่าพอร์ตรวม"
                  fill={portBarFill}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                  isAnimationActive={false}
                />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
