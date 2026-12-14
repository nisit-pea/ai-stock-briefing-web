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
      ? 'text-[var(--text-muted)]'
      : pnl > 0
        ? 'text-[var(--color-success)]'
        : pnl < 0
          ? 'text-[var(--color-critical)]'
          : 'text-[var(--text-primary)]';

  const realizedPnlColor =
    realizedPnl === null || realizedPnl === 0
      ? 'text-[var(--text-muted)]'
      : realizedPnl > 0
        ? 'text-[var(--color-success)]'
        : 'text-[var(--color-critical)]';

  const roiColor =
    roi === null
      ? 'text-[var(--text-muted)]'
      : roi > 0
        ? 'text-[var(--color-success)]'
        : roi < 0
          ? 'text-[var(--color-critical)]'
          : 'text-[var(--text-secondary)]';

  const yoyColor =
    yoy === null
      ? 'text-[var(--text-muted)]'
      : yoy > 0
        ? 'text-[var(--color-success)]'
        : yoy < 0
          ? 'text-[var(--color-critical)]'
          : 'text-[var(--text-secondary)]';

  return (
    <div className="min-w-[240px] max-w-[300px] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5 text-xs text-[var(--text-primary)] shadow-[var(--shadow-floating)] md:text-sm">
      {/* Year & Latest Snapshot Date */}
      <div className="flex items-baseline justify-between gap-3 border-b border-[var(--border-hairline)] pb-2">
        <span className="font-display text-sm font-bold text-[var(--text-primary)] tabular-nums md:text-base">
          ปี {item.snapshot_year}
        </span>
        <span className="text-xs text-[var(--text-muted)] tabular-nums">
          {item.snapshot_date ? formatDateTH(item.snapshot_date) : '-'}
        </span>
      </div>

      {/* Portfolio Breakdown */}
      <div className="mt-2.5 space-y-1.5 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="font-medium text-[var(--text-secondary)]">มูลค่าพอร์ตรวม</span>
          <span className="font-bold text-[var(--brand-primary)]">
            {formatThb(item.total_port_thb)}
          </span>
        </div>

        <div className="space-y-1 border-l-2 border-[var(--border-hairline)] pl-2.5 text-xs">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[var(--text-muted)]">มูลค่าหุ้น</span>
            <span className="font-medium text-[var(--text-secondary)]">
              {formatThb(item.total_value_thb)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-[var(--text-muted)]">เงินสด</span>
            <span className="font-medium text-[var(--text-secondary)]">
              {formatThb(item.total_cash_thb)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 pt-1">
          <span className="text-[var(--text-muted)]">ต้นทุนรวม</span>
          <span className="font-semibold text-[var(--text-primary)]">
            {formatThb(item.total_cost_thb)}
          </span>
        </div>

        <div className="border-t border-[var(--border-hairline)] pt-2">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[var(--text-muted)]">กำไร/ขาดทุน</span>
            <span className={`font-bold ${pnlColor}`}>{formatSignedThb(pnl)}</span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-4">
            <span className="text-[var(--text-muted)]">กำไร/ขาดทุนขาย (Realized)</span>
            <span className={`font-semibold ${realizedPnlColor}`}>
              {realizedPnl !== null ? formatSignedThb(realizedPnl) : '-'}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-4">
            <span className="text-[var(--text-muted)]">ROI %</span>
            <span className={`font-semibold ${roiColor}`}>
              {roi !== null ? formatPercent(roi) : '-'}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-4">
            <span className="text-[var(--text-muted)]">เติบโตเทียบปีก่อน (YoY)</span>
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
    return 'text-[var(--text-muted)]';
  }
  return value > 0
    ? 'text-[var(--color-success)]'
    : 'text-[var(--color-critical)]';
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
    <div className="min-w-[240px] max-w-[300px] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5 text-xs text-[var(--text-primary)] shadow-[var(--shadow-floating)] md:text-sm">
      {/* Year & Latest Snapshot Date */}
      <div className="flex items-baseline justify-between gap-3 border-b border-[var(--border-hairline)] pb-2">
        <span className="font-display text-sm font-bold text-[var(--text-primary)] tabular-nums md:text-base">
          ปี {item.snapshot_year}
        </span>
        <span className="text-xs text-[var(--text-muted)] tabular-nums">
          {item.snapshot_date ? formatDateTH(item.snapshot_date) : '-'}
        </span>
      </div>

      {/* P&L Breakdown */}
      <div className="mt-2.5 space-y-1.5 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: unrealizedColor }}
            />
            Unrealized PnL
          </span>
          <span className={`font-semibold ${getSignedTone(unrealizedPnl)}`}>
            {unrealizedPnl !== null ? formatSignedThb(unrealizedPnl) : '-'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: realizedColor }}
            />
            Total Realized
          </span>
          <span className={`font-semibold ${getSignedTone(realizedPnl)}`}>
            {realizedPnl !== null ? formatSignedThb(realizedPnl) : '-'}
          </span>
        </div>

        <div className="border-t border-[var(--border-hairline)] pt-2">
          <div className="flex items-center justify-between gap-4">
            <span className="font-medium text-[var(--text-secondary)]">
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

  const chartGridStroke = 'var(--border-hairline)';
  const chartAxisStroke = 'var(--border-hairline)';
  const chartZeroLineStroke = 'var(--border-input)';
  const chartTickFill = 'var(--text-muted)';
  const chartYearTickFill = 'var(--text-secondary)';
  const chartCursorFill = isDark ? 'rgba(46, 137, 255, 0.10)' : 'rgba(0, 100, 224, 0.06)';
  const costBarFill = isDark ? '#8595A4' : '#5D6C7B';
  const portBarFill = isDark ? '#2E89FF' : '#0064E0';
  const unrealizedBarFill = isDark ? '#2E89FF' : '#0064E0';
  const realizedBarFill = isDark ? '#3FB950' : '#31A24C';

  const isPnlMode = chartMode === 'pnl';

  return (
    <section
      aria-label="กราฟมูลค่าพอร์ตรายปี"
      className="card-executive p-4 sm:p-5"
    >
      <div className="mb-3 space-y-2.5 border-b border-[var(--border-hairline)] pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[var(--brand-primary)]" />
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)] md:text-base">
              การเติบโตมูลค่าพอร์ตรายปี (Yearly Portfolio Growth)
            </h3>
          </div>

          <div
            role="tablist"
            aria-label="โหมดกราฟรายปี"
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isPnlMode}
              onClick={() => setChartMode('value')}
              className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                !isPnlMode
                  ? 'bg-[var(--btn-ink)] text-[var(--btn-on-ink)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              มูลค่าพอร์ต
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isPnlMode}
              onClick={() => setChartMode('pnl')}
              className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                isPnlMode
                  ? 'bg-[var(--btn-ink)] text-[var(--btn-on-ink)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              กำไร/ขาดทุน
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center gap-3">
            {isPnlMode ? (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: unrealizedBarFill }}
                  />
                  Unrealized PnL
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-full"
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
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: costBarFill }}
                  />
                  ต้นทุนรวม
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: portBarFill }}
                  />
                  มูลค่าพอร์ตรวม (หุ้น + เงินสด)
                </span>
              </>
            )}
          </div>
          <span className="rounded-full bg-[var(--bg-surface-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text-secondary)]">
            THB
          </span>
        </div>
      </div>

      {error ? (
        <div
          role="status"
          className="flex h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-[color-mix(in_srgb,var(--color-warning)_45%,transparent)] bg-[var(--bg-surface-soft)] px-4 text-center"
        >
          <AlertCircle className="mb-2 h-6 w-6 text-[var(--color-attention)] dark:text-[var(--color-warning)]" />
          <p className="text-xs font-medium text-[var(--text-primary)] md:text-sm">
            ไม่สามารถโหลดข้อมูลกราฟมูลค่าพอร์ตรายปีได้ในขณะนี้
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            ข้อมูลพอร์ตส่วนอื่นยังคงแสดงผลตามปกติ
          </p>
        </div>
      ) : chartData.length === 0 ? (
        <div className="flex h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-4 text-center">
          <Inbox className="mb-2 h-6 w-6 text-[var(--text-muted)]" />
          <p className="text-xs font-medium text-[var(--text-muted)] md:text-sm">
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
                  tick={{
                    fill: chartYearTickFill,
                    fontSize: 12,
                    fontWeight: 600,
                    style: { fontVariantNumeric: 'tabular-nums' },
                  }}
                  axisLine={{ stroke: chartAxisStroke }}
                  tickLine={false}
                />
                <YAxis
                  width={66}
                  tickFormatter={formatCompactThbAxis}
                  tick={{
                    fill: chartTickFill,
                    fontSize: 12,
                    style: { fontVariantNumeric: 'tabular-nums' },
                  }}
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
                  radius={[6, 6, 0, 0]}
                  maxBarSize={48}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="realized_pnl_thb"
                  name="Total Realized"
                  fill={realizedBarFill}
                  radius={[6, 6, 0, 0]}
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
                  tick={{
                    fill: chartYearTickFill,
                    fontSize: 12,
                    fontWeight: 600,
                    style: { fontVariantNumeric: 'tabular-nums' },
                  }}
                  axisLine={{ stroke: chartAxisStroke }}
                  tickLine={false}
                />
                <YAxis
                  width={66}
                  tickFormatter={formatCompactThbAxis}
                  tick={{
                    fill: chartTickFill,
                    fontSize: 12,
                    style: { fontVariantNumeric: 'tabular-nums' },
                  }}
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
                  radius={[6, 6, 0, 0]}
                  maxBarSize={48}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="total_port_thb"
                  name="มูลค่าพอร์ตรวม"
                  fill={portBarFill}
                  radius={[6, 6, 0, 0]}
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
