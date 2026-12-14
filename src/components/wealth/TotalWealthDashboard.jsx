import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowUpRight,
  CalendarClock,
  Coins,
  Layers,
  Percent,
  PieChart as PieChartIcon,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useTotalWealth } from '../../hooks/useTotalWealth';
import { formatDateTH, formatNumber, formatPercent, toFiniteNumber } from '../../lib/formatters';
import { formatSignedThbAmount, formatThbAmount } from '../../utils/portfolioCalculations';
import { buildFullWealthReport } from '../../utils/buildFullWealthReport';
import { ExportMenu } from './ExportMenu';

const ASSET_CLASS_META = {
  STOCKS: {
    label: 'หุ้น (Stocks)',
    shortLabel: 'Stocks',
    color: '#0064E0',
    darkColor: '#2E89FF',
    targetTab: 'stocks',
  },
  CASH: {
    label: 'เงินสด (Cash)',
    shortLabel: 'Cash',
    color: '#31A24C',
    darkColor: '#3FB950',
    targetTab: 'stocks',
  },
  CASH_OTHER: {
    label: 'เงินสด (Crypto & ทองคำ)',
    shortLabel: 'เงินสด (C&G)',
    color: '#5AA3FF',
    darkColor: '#5AA3FF',
    targetTab: 'crypto_gold',
  },
  GOLD_TH: {
    label: 'ทองคำไทย (Gold)',
    shortLabel: 'Gold TH',
    color: '#F7B928',
    darkColor: '#F7B928',
    targetTab: 'crypto_gold',
  },
  CRYPTO: {
    label: 'คริปโต (Crypto)',
    shortLabel: 'Crypto',
    color: '#2E89FF',
    darkColor: '#5AA3FF',
    targetTab: 'crypto_gold',
  },
  RMF: {
    label: 'กองทุน RMF',
    shortLabel: 'RMF',
    color: '#0457CB',
    darkColor: '#0064E0',
    targetTab: 'funds_pvd',
  },
  LTF: {
    label: 'กองทุน LTF',
    shortLabel: 'LTF',
    color: '#5AA3FF',
    darkColor: '#8595A4',
    targetTab: 'funds_pvd',
  },
  PVD: {
    label: 'กองทุนสำรองเลี้ยงชีพ (PVD)',
    shortLabel: 'PVD',
    color: '#3FB950',
    darkColor: '#3FB950',
    targetTab: 'funds_pvd',
  },
  COOP_SHARES: {
    label: 'หุ้นสหกรณ์',
    shortLabel: 'หุ้นสหกรณ์',
    color: '#F2A918',
    darkColor: '#F2A918',
    targetTab: 'coop_insurance',
  },
  INSURANCE: {
    label: 'ประกันชีวิต',
    shortLabel: 'ประกันชีวิต',
    color: '#5D6C7B',
    darkColor: '#8595A4',
    targetTab: 'coop_insurance',
  },
};

function getAssetClassMeta(assetClass, isDark = false) {
  const key = String(assetClass ?? '').trim().toUpperCase();
  const entry = ASSET_CLASS_META[key];
  if (!entry) {
    return {
      label: key || 'อื่นๆ',
      shortLabel: key || 'Other',
      color: isDark ? '#8595A4' : '#5D6C7B',
      targetTab: null,
    };
  }
  return {
    ...entry,
    color: isDark ? entry.darkColor || entry.color : entry.color,
  };
}

function formatShortMonthTH(dateString) {
  if (!dateString) return '';
  const parts = String(dateString).split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (!Number.isNaN(date.getTime())) {
      return new Intl.DateTimeFormat('th-TH', {
        month: 'short',
        year: '2-digit',
      }).format(date);
    }
  }
  return String(dateString);
}

function formatCompactThbAxis(value) {
  const num = toFiniteNumber(value);
  if (num === null) return '';
  if (Math.abs(num) >= 1_000_000) {
    return `฿${(num / 1_000_000).toFixed(1)}M`;
  }
  if (Math.abs(num) >= 1_000) {
    return `฿${Math.round(num / 1_000)}K`;
  }
  return `฿${Math.round(num)}`;
}

function AllocationTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="min-w-[200px] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5 text-xs text-[var(--text-primary)] shadow-[var(--shadow-floating)] md:text-sm">
      <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] pb-1.5">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: item.color }}
        />
        <span className="font-semibold text-[var(--text-primary)]">{item.label}</span>
      </div>
      <div className="mt-2 space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[var(--text-muted)]">มูลค่าปัจจุบัน</span>
          <span className="font-semibold text-[var(--text-primary)]">
            {formatThbAmount(item.current_value_thb)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[var(--text-muted)]">สัดส่วน</span>
          <span className="font-semibold text-[var(--brand-primary)]">
            {formatNumber(item.allocationPct, 2)}%
          </span>
        </div>
      </div>
    </div>
  );
}

function GrowthTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const breakdownItems = [
    { key: 'stocks_thb', label: 'หุ้น (Stocks)', value: point.stocks_thb },
    { key: 'cash_thb', label: 'เงินสด (Cash)', value: point.cash_thb },
    { key: 'gold_thb', label: 'ทองคำ (Gold)', value: point.gold_thb },
    { key: 'crypto_thb', label: 'คริปโต (Crypto)', value: point.crypto_thb },
    { key: 'rmf_ltf_thb', label: 'RMF / LTF', value: point.rmf_ltf_thb },
    { key: 'pvd_thb', label: 'PVD', value: point.pvd_thb },
  ].filter((b) => b.value > 0);

  return (
    <div className="min-w-[220px] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5 text-xs text-[var(--text-primary)] shadow-[var(--shadow-floating)] md:text-sm">
      <p className="mb-1.5 border-b border-[var(--border-hairline)] pb-1 font-semibold text-[var(--text-primary)]">
        {formatDateTH(point.snapshot_date)}
      </p>
      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="font-semibold text-[var(--text-secondary)]">Total Wealth</span>
          <span className="font-display font-bold text-[var(--brand-primary)]">
            {formatThbAmount(point.total_wealth_thb)}
          </span>
        </div>
        {breakdownItems.length > 0 && (
          <div className="mt-1.5 space-y-1 border-t border-[var(--border-hairline)] pt-1.5">
            {breakdownItems.map((b) => (
              <div key={b.key} className="flex items-center justify-between gap-4 text-xs">
                <span className="text-[var(--text-muted)]">{b.label}</span>
                <span className="font-medium text-[var(--text-secondary)]">
                  {formatThbAmount(b.value)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function WealthDashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-52 rounded-[32px] border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] p-6" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card-executive h-80 p-6" />
        <div className="card-executive h-80 p-6" />
      </div>
      <div className="card-executive h-64 p-6" />
    </div>
  );
}

export function TotalWealthDashboard({ isDark = false, onNavigateTab }) {
  const { wealthRows, snapshots, summary, loading, error, refetch } = useTotalWealth();

  const enrichedRows = useMemo(() => {
    const netWorth = summary?.netWorthThb ?? 0;
    return wealthRows.map((row) => {
      const meta = getAssetClassMeta(row.asset_class, isDark);
      const allocationPct =
        row.allocation_pct !== null
          ? row.allocation_pct
          : netWorth > 0
            ? (row.current_value_thb / netWorth) * 100
            : 0;
      return {
        ...row,
        ...meta,
        allocationPct,
      };
    });
  }, [wealthRows, summary?.netWorthThb, isDark]);

  const allocationChartData = useMemo(
    () => enrichedRows.filter((row) => row.current_value_thb > 0),
    [enrichedRows]
  );

  const gridStroke = 'var(--border-hairline)';
  const axisStroke = 'var(--border-hairline)';
  const tickFill = 'var(--text-muted)';
  const pieStroke = 'var(--bg-card)';
  const dotStroke = 'var(--bg-card)';
  const growthStroke = isDark ? '#2E89FF' : '#0064E0';

  const pnlColorClass =
    summary.totalPnlThb > 0
      ? 'text-[var(--color-success)]'
      : summary.totalPnlThb < 0
        ? 'text-[var(--color-critical)]'
        : 'text-[var(--text-primary)]';

  const roiColorClass =
    summary.totalRoiPct === null
      ? 'text-[var(--text-muted)]'
      : summary.totalRoiPct > 0
        ? 'text-[var(--color-success)]'
        : summary.totalRoiPct < 0
          ? 'text-[var(--color-critical)]'
          : 'text-[var(--text-primary)]';

  const isInitialLoading = loading && wealthRows.length === 0 && snapshots.length === 0;

  return (
    <div className="space-y-6">
      {/* Header + Export / Refresh Pill Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-[var(--brand-primary)]" />
            <h2 className="font-display text-xl md:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Total Wealth Dashboard
            </h2>
          </div>
          <p className="mt-0.5 text-xs md:text-sm text-[var(--text-muted)]">
            ภาพรวมสินทรัพย์สุทธิ (Net Worth) แยกตามประเภทสินทรัพย์และแนวโน้มการเติบโต
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu
            label="Export / Report (ทั้งหมด)"
            getReportData={buildFullWealthReport}
          />
          <button
            type="button"
            onClick={refetch}
            disabled={loading}
            className="btn-pill-outline text-xs md:text-sm"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[var(--brand-primary)] ${loading ? 'animate-spin' : ''}`}
            />
            <span>{loading ? 'กำลังอัปเดต...' : 'รีเฟรชข้อมูล'}</span>
          </button>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-critical)]/30 bg-[var(--color-critical)]/10 px-4 py-3 text-xs md:text-sm text-[var(--color-critical)]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>เกิดข้อผิดพลาดในการโหลด Total Wealth: {error}</span>
          </div>
          <button
            type="button"
            onClick={refetch}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--color-critical)]/35 bg-[var(--bg-card)] px-3.5 py-1 text-xs font-semibold text-[var(--color-critical)] hover:bg-[var(--color-critical)]/10"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>ลองใหม่</span>
          </button>
        </div>
      )}

      {isInitialLoading ? (
        <WealthDashboardSkeleton />
      ) : (
        <>
          {/* Row 1: Cobalt Minimal Hero Net Worth Card */}
          <section
            aria-label="สรุปภาพรวมความมั่งคั่งสุทธิ"
            className="relative overflow-hidden rounded-[32px] border border-white/15 p-6 text-white sm:p-8"
            style={{
              background: 'linear-gradient(135deg, #0A1317 0%, #072959 52%, #0064E0 100%)',
            }}
          >
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide text-white/90">
                    <Wallet className="h-3.5 w-3.5" />
                    <span>TOTAL NET WORTH</span>
                  </span>

                  <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-2">
                    <p className="font-display text-3xl font-bold tracking-tight text-white tabular-nums sm:text-4xl lg:text-5xl">
                      {formatThbAmount(summary.netWorthThb)}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs sm:text-sm font-semibold tabular-nums ${
                        summary.totalPnlThb >= 0
                          ? 'border-[#3FB950]/45 bg-[#3FB950]/20 text-[#86EFAC]'
                          : 'border-[#F85149]/45 bg-[#F85149]/20 text-[#FCA5A5]'
                      }`}
                    >
                      {summary.totalPnlThb >= 0 ? (
                        <TrendingUp className="h-3.5 w-3.5" />
                      ) : (
                        <TrendingDown className="h-3.5 w-3.5" />
                      )}
                      <span>{formatSignedThbAmount(summary.totalPnlThb)}</span>
                      {summary.totalRoiPct !== null && (
                        <span>({formatPercent(summary.totalRoiPct)})</span>
                      )}
                    </span>
                  </div>

                  <p className="mt-2 text-xs sm:text-sm text-white/75 tabular-nums">
                    ครอบคลุม {enrichedRows.length} ประเภทสินทรัพย์ • เงินต้นลงทุนสะสมรวม{' '}
                    <strong className="font-semibold text-white">
                      {formatThbAmount(summary.totalCostThb)}
                    </strong>
                  </p>
                </div>

                {onNavigateTab && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigateTab('stocks')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#0A1317] transition-colors hover:bg-[#F1F4F7]"
                    >
                      <span>ดูพอร์ตหุ้น</span>
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('tax_deduction')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-white/20"
                    >
                      <span>ลดหย่อนภาษี</span>
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* 4 Sub-KPI Translucent Cards */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-xs">
                  <div className="flex items-center justify-between text-[11px] sm:text-xs font-medium text-white/75">
                    <span>Net Worth รวม (THB)</span>
                    <Wallet className="h-3.5 w-3.5 text-white/70" />
                  </div>
                  <p className="font-display mt-1.5 truncate text-base sm:text-lg font-bold text-white tabular-nums">
                    {formatThbAmount(summary.netWorthThb)}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-xs">
                  <div className="flex items-center justify-between text-[11px] sm:text-xs font-medium text-white/75">
                    <span>เงินต้นรวม (THB)</span>
                    <Coins className="h-3.5 w-3.5 text-white/70" />
                  </div>
                  <p className="font-display mt-1.5 truncate text-base sm:text-lg font-bold text-white tabular-nums">
                    {formatThbAmount(summary.totalCostThb)}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-xs">
                  <div className="flex items-center justify-between text-[11px] sm:text-xs font-medium text-white/75">
                    <span>กำไร/ขาดทุนสุทธิ</span>
                    {summary.totalPnlThb >= 0 ? (
                      <TrendingUp className="h-3.5 w-3.5 text-[#86EFAC]" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5 text-[#FCA5A5]" />
                    )}
                  </div>
                  <p
                    className={`font-display mt-1.5 truncate text-base sm:text-lg font-bold tabular-nums ${
                      summary.totalPnlThb >= 0 ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'
                    }`}
                  >
                    {formatSignedThbAmount(summary.totalPnlThb)}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-xs">
                  <div className="flex items-center justify-between text-[11px] sm:text-xs font-medium text-white/75">
                    <span>ROI รวม (%)</span>
                    <Percent className="h-3.5 w-3.5 text-white/70" />
                  </div>
                  <p
                    className={`font-display mt-1.5 truncate text-base sm:text-lg font-bold tabular-nums ${
                      summary.totalRoiPct !== null && summary.totalRoiPct >= 0
                        ? 'text-[#86EFAC]'
                        : summary.totalRoiPct !== null && summary.totalRoiPct < 0
                          ? 'text-[#FCA5A5]'
                          : 'text-white'
                    }`}
                  >
                    {summary.totalRoiPct !== null ? formatPercent(summary.totalRoiPct) : '—'}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Row 2: 2 Recharts Charts (Asset Allocation + Wealth Growth) */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Chart 1: Asset Allocation Donut Chart */}
            <div className="card-executive flex flex-col p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                <div className="flex items-center gap-2">
                  <PieChartIcon className="h-4 w-4 text-[var(--brand-primary)]" />
                  <h3 className="font-display text-base md:text-lg font-bold text-[var(--text-primary)]">
                    สัดส่วนสินทรัพย์ (Asset Allocation)
                  </h3>
                </div>
                <span className="text-xs text-[var(--text-muted)] tabular-nums">
                  THB &amp; %
                </span>
              </div>

              {allocationChartData.length === 0 ? (
                <div className="flex h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-4 text-center">
                  <PieChartIcon className="mb-2 h-6 w-6 text-[var(--text-muted)]" />
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    ยังไม่มีข้อมูลสัดส่วนสินทรัพย์ใน v_total_wealth_current
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
                  <div className="h-60 w-full min-w-0 sm:col-span-6">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={allocationChartData}
                          dataKey="current_value_thb"
                          nameKey="label"
                          cx="50%"
                          cy="50%"
                          innerRadius="56%"
                          outerRadius="84%"
                          paddingAngle={2}
                          stroke={pieStroke}
                          strokeWidth={2}
                          isAnimationActive={false}
                        >
                          {allocationChartData.map((entry) => (
                            <Cell key={entry.asset_class} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip content={<AllocationTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Custom Responsive Legend */}
                  <div className="space-y-2 sm:col-span-6">
                    {allocationChartData.map((item) => (
                      <div
                        key={item.asset_class}
                        className="flex items-center justify-between gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-3 py-1.5 text-xs md:text-sm"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="truncate font-medium text-[var(--text-secondary)]">
                            {item.shortLabel}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-baseline gap-2 tabular-nums">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {formatNumber(item.allocationPct, 1)}%
                          </span>
                          <span className="hidden text-xs text-[var(--text-muted)] xl:inline">
                            {formatThbAmount(item.current_value_thb)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Chart 2: Wealth Growth AreaChart */}
            <div className="card-executive flex flex-col p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-[var(--color-success)]" />
                  <h3 className="font-display text-base md:text-lg font-bold text-[var(--text-primary)]">
                    การเติบโตความมั่งคั่ง (Wealth Growth)
                  </h3>
                </div>
                <span className="text-xs text-[var(--text-muted)] tabular-nums">
                  รายเดือน (THB)
                </span>
              </div>

              {snapshots.length === 0 ? (
                <div className="flex h-60 flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-5 text-center">
                  <CalendarClock className="mb-2.5 h-7 w-7 text-[var(--brand-primary)]" />
                  <p className="text-sm md:text-base font-semibold text-[var(--text-primary)]">
                    ยังไม่มีข้อมูลประวัติ Wealth Snapshot รายเดือน
                  </p>
                  <p className="mt-1 max-w-sm text-xs md:text-sm text-[var(--text-muted)]">
                    ระบบจะบันทึก Snapshot อัตโนมัติทุกวันสิ้นเดือน (เวลาไทย) หรือสั่งบันทึกผ่าน
                    GitHub Actions Workflow ได้ทันที
                  </p>
                </div>
              ) : (
                <div className="h-60 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={snapshots}
                      margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
                    >
                      <defs>
                        <linearGradient id="totalWealthGrowthGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop
                            offset="0%"
                            stopColor={growthStroke}
                            stopOpacity={isDark ? 0.3 : 0.2}
                          />
                          <stop offset="100%" stopColor={growthStroke} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis
                        dataKey="snapshot_date"
                        tickFormatter={formatShortMonthTH}
                        tick={{
                          fill: tickFill,
                          fontSize: 12,
                          style: { fontVariantNumeric: 'tabular-nums' },
                        }}
                        axisLine={{ stroke: axisStroke }}
                        tickLine={false}
                      />
                      <YAxis
                        orientation="right"
                        tickFormatter={formatCompactThbAxis}
                        tick={{
                          fill: tickFill,
                          fontSize: 12,
                          style: { fontVariantNumeric: 'tabular-nums' },
                        }}
                        axisLine={false}
                        tickLine={false}
                        width={64}
                      />
                      <Tooltip
                        content={<GrowthTooltip />}
                        cursor={{ stroke: 'var(--border-input)', strokeWidth: 1, strokeDasharray: '3 3' }}
                      />
                      <Area
                        type="monotone"
                        dataKey="total_wealth_thb"
                        stroke={growthStroke}
                        strokeWidth={2}
                        fill="url(#totalWealthGrowthGradient)"
                        dot={{ r: 3.5, fill: growthStroke, stroke: dotStroke, strokeWidth: 2 }}
                        activeDot={{ r: 5, fill: '#5AA3FF', stroke: dotStroke, strokeWidth: 2 }}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </section>

          {/* Row 3: Asset Class Summary Table */}
          <section className="card-executive overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-4">
              <div>
                <h3 className="font-display text-base md:text-lg font-bold text-[var(--text-primary)]">
                  สรุปรายประเภทสินทรัพย์
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  คลิกที่แถวเพื่อสลับไปยังหน้าจัดการสินทรัพย์ประเภทนั้น
                </p>
              </div>
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-muted)] tabular-nums">
                ทั้งหมด {enrichedRows.length} ประเภท
              </span>
            </div>

            {enrichedRows.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                ไม่พบข้อมูลใน View `v_total_wealth_current`
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[740px] border-collapse text-left text-xs md:text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      <th className="px-5 py-3">ประเภท</th>
                      <th className="px-4 py-3 text-right">เงินต้น</th>
                      <th className="px-4 py-3 text-right">มูลค่าปัจจุบัน</th>
                      <th className="px-4 py-3 text-right">กำไร/ขาดทุน</th>
                      <th className="px-4 py-3 text-right">ROI%</th>
                      <th className="px-4 py-3 text-right">สัดส่วน%</th>
                      <th className="px-5 py-3 text-right">อัปเดตล่าสุด</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {enrichedRows.map((row) => {
                      const clickable = Boolean(onNavigateTab && row.targetTab);
                      const rowPnlTone =
                        row.unrealized_pnl_thb > 0
                          ? 'text-[var(--color-success)]'
                          : row.unrealized_pnl_thb < 0
                            ? 'text-[var(--color-critical)]'
                            : 'text-[var(--text-secondary)]';
                      const rowRoiTone =
                        row.roi_pct === null
                          ? 'text-[var(--text-muted)]'
                          : row.roi_pct > 0
                            ? 'text-[var(--color-success)]'
                            : row.roi_pct < 0
                              ? 'text-[var(--color-critical)]'
                              : 'text-[var(--text-secondary)]';

                      return (
                        <tr
                          key={row.asset_class}
                          onClick={() => {
                            if (clickable) onNavigateTab(row.targetTab);
                          }}
                          className={`bg-[var(--bg-card)] transition-colors ${
                            clickable ? 'cursor-pointer hover:bg-[var(--bg-surface-soft)]' : ''
                          }`}
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: row.color }}
                              />
                              <span className="font-semibold text-[var(--text-primary)]">
                                {row.label}
                              </span>
                              {clickable && (
                                <ArrowUpRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-right font-medium text-[var(--text-secondary)] tabular-nums">
                            {formatThbAmount(row.total_cost_thb)}
                          </td>
                          <td className="px-4 py-3.5 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                            {formatThbAmount(row.current_value_thb)}
                          </td>
                          <td
                            className={`px-4 py-3.5 text-right font-semibold tabular-nums ${rowPnlTone}`}
                          >
                            {formatSignedThbAmount(row.unrealized_pnl_thb)}
                          </td>
                          <td
                            className={`px-4 py-3.5 text-right font-semibold tabular-nums ${rowRoiTone}`}
                          >
                            {row.roi_pct !== null ? formatPercent(row.roi_pct) : '—'}
                          </td>
                          <td className="px-4 py-3.5 text-right font-medium text-[var(--text-secondary)] tabular-nums">
                            {formatNumber(row.allocationPct, 2)}%
                          </td>
                          <td className="px-5 py-3.5 text-right text-xs text-[var(--text-muted)] tabular-nums">
                            {row.last_price_date ? formatDateTH(row.last_price_date) : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] font-semibold">
                      <td className="px-5 py-3.5 text-[var(--text-primary)]">
                        รวมทั้งหมด (Total)
                      </td>
                      <td className="px-4 py-3.5 text-right text-[var(--text-primary)] tabular-nums">
                        {formatThbAmount(summary.totalCostThb)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-[var(--text-primary)] tabular-nums">
                        {formatThbAmount(summary.netWorthThb)}
                      </td>
                      <td className={`px-4 py-3.5 text-right tabular-nums ${pnlColorClass}`}>
                        {formatSignedThbAmount(summary.totalPnlThb)}
                      </td>
                      <td className={`px-4 py-3.5 text-right tabular-nums ${roiColorClass}`}>
                        {summary.totalRoiPct !== null ? formatPercent(summary.totalRoiPct) : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-right text-[var(--text-primary)] tabular-nums">
                        {summary.netWorthThb > 0 ? '100.00%' : '0.00%'}
                      </td>
                      <td className="px-5 py-3.5 text-right text-[var(--text-muted)]">—</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
