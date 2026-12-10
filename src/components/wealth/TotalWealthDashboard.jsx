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
    color: '#0284C7',
    targetTab: 'stocks',
  },
  CASH: {
    label: 'เงินสด (Cash)',
    shortLabel: 'Cash',
    color: '#10B981',
    targetTab: 'stocks',
  },
  CASH_OTHER: {
    label: 'เงินสด (Crypto & ทองคำ)',
    shortLabel: 'เงินสด (C&G)',
    color: '#06B6D4',
    targetTab: 'crypto_gold',
  },
  GOLD_TH: {
    label: 'ทองคำไทย (Gold)',
    shortLabel: 'Gold TH',
    color: '#F59E0B',
    targetTab: 'crypto_gold',
  },
  CRYPTO: {
    label: 'คริปโต (Crypto)',
    shortLabel: 'Crypto',
    color: '#8B5CF6',
    targetTab: 'crypto_gold',
  },
  RMF: {
    label: 'กองทุน RMF',
    shortLabel: 'RMF',
    color: '#14B8A6',
    targetTab: 'funds_pvd',
  },
  LTF: {
    label: 'กองทุน LTF',
    shortLabel: 'LTF',
    color: '#0EA5E9',
    targetTab: 'funds_pvd',
  },
  PVD: {
    label: 'กองทุนสำรองเลี้ยงชีพ (PVD)',
    shortLabel: 'PVD',
    color: '#6366F1',
    targetTab: 'funds_pvd',
  },
  COOP_SHARES: {
    label: 'หุ้นสหกรณ์',
    shortLabel: 'หุ้นสหกรณ์',
    color: '#F97316',
    targetTab: 'coop_insurance',
  },
  INSURANCE: {
    label: 'ประกันชีวิต',
    shortLabel: 'ประกันชีวิต',
    color: '#EC4899',
    targetTab: 'coop_insurance',
  },
};

function getAssetClassMeta(assetClass) {
  const key = String(assetClass ?? '').trim().toUpperCase();
  return (
    ASSET_CLASS_META[key] ?? {
      label: key || 'อื่นๆ',
      shortLabel: key || 'Other',
      color: '#64748B',
      targetTab: null,
    }
  );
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
    <div className="min-w-[200px] rounded-lg border border-slate-200 bg-white p-3 text-xs md:text-sm text-slate-900 shadow-lg dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-50">
      <div className="flex items-center gap-2 border-b border-slate-200 pb-1.5 dark:border-slate-700">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: item.color }}
        />
        <span className="font-semibold text-slate-900 dark:text-slate-50">{item.label}</span>
      </div>
      <div className="mt-2 space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-400">มูลค่าปัจจุบัน</span>
          <span className="font-semibold text-slate-900 dark:text-slate-50">
            {formatThbAmount(item.current_value_thb)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-400">สัดส่วน</span>
          <span className="font-semibold text-[#0284C7] dark:text-sky-400">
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
    <div className="min-w-[220px] rounded-lg border border-slate-200 bg-white p-3 text-xs md:text-sm text-slate-900 shadow-lg dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-50">
      <p className="mb-1.5 border-b border-slate-200 pb-1 font-semibold text-slate-900 dark:border-slate-700 dark:text-slate-50">
        {formatDateTH(point.snapshot_date)}
      </p>
      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="font-semibold text-slate-700 dark:text-slate-300">Total Wealth</span>
          <span className="font-display font-bold text-[#0284C7] dark:text-sky-400">
            {formatThbAmount(point.total_wealth_thb)}
          </span>
        </div>
        {breakdownItems.length > 0 && (
          <div className="mt-1.5 space-y-1 border-t border-slate-100 pt-1.5 dark:border-slate-800">
            {breakdownItems.map((b) => (
              <div key={b.key} className="flex items-center justify-between gap-4 text-xs">
                <span className="text-slate-500 dark:text-slate-400">{b.label}</span>
                <span className="font-medium text-slate-700 dark:text-slate-200">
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card-executive h-32 p-5">
            <div className="h-3.5 w-28 rounded bg-slate-200 dark:bg-slate-700" />
            <div className="mt-4 h-7 w-36 rounded bg-slate-200 dark:bg-slate-700" />
            <div className="mt-4 h-3 w-24 rounded bg-slate-100 dark:bg-slate-800" />
          </div>
        ))}
      </div>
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
      const meta = getAssetClassMeta(row.asset_class);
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
  }, [wealthRows, summary?.netWorthThb]);

  const allocationChartData = useMemo(
    () => enrichedRows.filter((row) => row.current_value_thb > 0),
    [enrichedRows]
  );

  const gridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const axisStroke = isDark ? '#334155' : '#E2E8F0';
  const tickFill = isDark ? '#94A3B8' : '#475569';
  const pieStroke = isDark ? '#111827' : '#FFFFFF';
  const dotStroke = isDark ? '#111827' : '#FFFFFF';

  const pnlColorClass =
    summary.totalPnlThb > 0
      ? 'text-[#10B981] dark:text-emerald-400'
      : summary.totalPnlThb < 0
        ? 'text-[#F43F5E] dark:text-rose-400'
        : 'text-slate-900 dark:text-slate-50';

  const roiColorClass =
    summary.totalRoiPct === null
      ? 'text-slate-400 dark:text-slate-500'
      : summary.totalRoiPct > 0
        ? 'text-[#10B981] dark:text-emerald-400'
        : summary.totalRoiPct < 0
          ? 'text-[#F43F5E] dark:text-rose-400'
          : 'text-slate-900 dark:text-slate-50';

  const isInitialLoading = loading && wealthRows.length === 0 && snapshots.length === 0;

  return (
    <div className="space-y-6">
      {/* Header + Refresh Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-[#0284C7] dark:text-sky-400" />
            <h2 className="font-display text-xl md:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Total Wealth Dashboard
            </h2>
          </div>
          <p className="mt-0.5 text-xs md:text-sm text-slate-600 dark:text-slate-400">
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
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs md:text-sm font-semibold text-slate-800 shadow-xs transition-colors hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:focus:ring-offset-[#090D16]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#0284C7] dark:text-sky-400 ${loading ? 'animate-spin' : ''}`}
            />
            <span>{loading ? 'กำลังอัปเดต...' : 'รีเฟรชข้อมูล'}</span>
          </button>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs md:text-sm text-[#BE123C] dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>เกิดข้อผิดพลาดในการโหลด Total Wealth: {error}</span>
          </div>
          <button
            type="button"
            onClick={refetch}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#FECDD3] bg-white px-3 py-1 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2] dark:border-rose-500/50 dark:bg-slate-800 dark:text-rose-300"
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
          {/* Row 1: 4 Summary KPI Cards */}
          <section
            aria-label="สรุปภาพรวมความมั่งคั่งสุทธิ"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            {/* Card 1: Net Worth */}
            <div className="card-executive flex flex-col justify-between p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
                  Net Worth รวม (THB)
                </span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#BAE6FD] bg-[#E0F2FE] text-[#0284C7] dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-400">
                  <Wallet className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-50">
                {formatThbAmount(summary.netWorthThb)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                ครอบคลุม {enrichedRows.length} ประเภทสินทรัพย์
              </p>
            </div>

            {/* Card 2: Total Cost */}
            <div className="card-executive flex flex-col justify-between p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
                  เงินต้นรวม (THB)
                </span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <Coins className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-50">
                {formatThbAmount(summary.totalCostThb)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                ต้นทุนเงินลงทุนสะสมทั้งหมด
              </p>
            </div>

            {/* Card 3: Total Unrealized P&L */}
            <div className="card-executive flex flex-col justify-between p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
                  กำไร/ขาดทุนสุทธิ (THB)
                </span>
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                    summary.totalPnlThb >= 0
                      ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400'
                      : 'border-[#FECDD3] bg-[#FFF1F2] text-[#F43F5E] dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400'
                  }`}
                >
                  {summary.totalPnlThb >= 0 ? (
                    <TrendingUp className="h-4 w-4" />
                  ) : (
                    <TrendingDown className="h-4 w-4" />
                  )}
                </span>
              </div>
              <p
                className={`mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight tabular-nums ${pnlColorClass}`}
              >
                {formatSignedThbAmount(summary.totalPnlThb)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                มูลค่าปัจจุบันเทียบเงินต้นรวม
              </p>
            </div>

            {/* Card 4: Total ROI % */}
            <div className="card-executive flex flex-col justify-between p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
                  ROI รวม (%)
                </span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[#0284C7] dark:border-slate-700 dark:bg-slate-800 dark:text-sky-400">
                  <Percent className="h-4 w-4" />
                </span>
              </div>
              <p
                className={`mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight tabular-nums ${roiColorClass}`}
              >
                {summary.totalRoiPct !== null ? formatPercent(summary.totalRoiPct) : '—'}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                อัตราผลตอบแทนรวมทุกสินทรัพย์
              </p>
            </div>
          </section>

          {/* Row 2: 2 Recharts Charts (Asset Allocation + Wealth Growth) */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Chart 1: Asset Allocation Donut Chart */}
            <div className="card-executive flex flex-col p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <PieChartIcon className="h-4 w-4 text-[#0284C7] dark:text-sky-400" />
                  <h3 className="font-display text-base md:text-lg font-bold text-slate-900 dark:text-slate-50">
                    สัดส่วนสินทรัพย์ (Asset Allocation)
                  </h3>
                </div>
                <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  THB &amp; %
                </span>
              </div>

              {allocationChartData.length === 0 ? (
                <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 text-center dark:border-slate-700 dark:bg-slate-800/80">
                  <PieChartIcon className="mb-2 h-6 w-6 text-slate-400 dark:text-slate-500" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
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
                        className="flex items-center justify-between gap-2 rounded-md bg-slate-50 px-2.5 py-1.5 text-xs md:text-sm dark:bg-slate-800/80"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                            {item.shortLabel}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-baseline gap-2 tabular-nums">
                          <span className="font-semibold text-slate-900 dark:text-slate-50">
                            {formatNumber(item.allocationPct, 1)}%
                          </span>
                          <span className="hidden text-xs text-slate-500 dark:text-slate-400 xl:inline">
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
              <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-[#10B981] dark:text-emerald-400" />
                  <h3 className="font-display text-base md:text-lg font-bold text-slate-900 dark:text-slate-50">
                    การเติบโตความมั่งคั่ง (Wealth Growth)
                  </h3>
                </div>
                <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  รายเดือน (THB)
                </span>
              </div>

              {snapshots.length === 0 ? (
                <div className="flex h-60 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-5 text-center dark:border-slate-700 dark:bg-slate-800/80">
                  <CalendarClock className="mb-2.5 h-7 w-7 text-[#0284C7] dark:text-sky-400" />
                  <p className="text-sm md:text-base font-semibold text-slate-800 dark:text-slate-100">
                    ยังไม่มีข้อมูลประวัติ Wealth Snapshot รายเดือน
                  </p>
                  <p className="mt-1 max-w-sm text-xs md:text-sm text-slate-600 dark:text-slate-400">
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
                            stopColor="#0284C7"
                            stopOpacity={isDark ? 0.3 : 0.2}
                          />
                          <stop offset="100%" stopColor="#0284C7" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis
                        dataKey="snapshot_date"
                        tickFormatter={formatShortMonthTH}
                        tick={{ fill: tickFill, fontSize: 12 }}
                        axisLine={{ stroke: axisStroke }}
                        tickLine={false}
                      />
                      <YAxis
                        orientation="right"
                        tickFormatter={formatCompactThbAxis}
                        tick={{ fill: tickFill, fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                        width={64}
                      />
                      <Tooltip content={<GrowthTooltip />} />
                      <Area
                        type="monotone"
                        dataKey="total_wealth_thb"
                        stroke="#0284C7"
                        strokeWidth={2}
                        fill="url(#totalWealthGrowthGradient)"
                        dot={{ r: 3.5, fill: '#0284C7', stroke: dotStroke, strokeWidth: 2 }}
                        activeDot={{ r: 5, fill: '#38BDF8', stroke: dotStroke, strokeWidth: 2 }}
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
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div>
                <h3 className="font-display text-base md:text-lg font-bold text-slate-900 dark:text-slate-50">
                  สรุปรายประเภทสินทรัพย์
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  คลิกที่แถวเพื่อสลับไปยังหน้าจัดการสินทรัพย์ประเภทนั้น
                </p>
              </div>
              <span className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
                ทั้งหมด {enrichedRows.length} ประเภท
              </span>
            </div>

            {enrichedRows.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                ไม่พบข้อมูลใน View `v_total_wealth_current`
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[740px] border-collapse text-left text-xs md:text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400">
                      <th className="px-5 py-3">ประเภท</th>
                      <th className="px-4 py-3 text-right">เงินต้น</th>
                      <th className="px-4 py-3 text-right">มูลค่าปัจจุบัน</th>
                      <th className="px-4 py-3 text-right">กำไร/ขาดทุน</th>
                      <th className="px-4 py-3 text-right">ROI%</th>
                      <th className="px-4 py-3 text-right">สัดส่วน%</th>
                      <th className="px-5 py-3 text-right">อัปเดตล่าสุด</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {enrichedRows.map((row) => {
                      const clickable = Boolean(onNavigateTab && row.targetTab);
                      const rowPnlTone =
                        row.unrealized_pnl_thb > 0
                          ? 'text-[#10B981] dark:text-emerald-400'
                          : row.unrealized_pnl_thb < 0
                            ? 'text-[#F43F5E] dark:text-rose-400'
                            : 'text-slate-600 dark:text-slate-300';
                      const rowRoiTone =
                        row.roi_pct === null
                          ? 'text-slate-400 dark:text-slate-500'
                          : row.roi_pct > 0
                            ? 'text-[#10B981] dark:text-emerald-400'
                            : row.roi_pct < 0
                              ? 'text-[#F43F5E] dark:text-rose-400'
                              : 'text-slate-600 dark:text-slate-300';

                      return (
                        <tr
                          key={row.asset_class}
                          onClick={() => {
                            if (clickable) onNavigateTab(row.targetTab);
                          }}
                          className={`transition-colors ${
                            clickable
                              ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/70'
                              : ''
                          }`}
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: row.color }}
                              />
                              <span className="font-semibold text-slate-900 dark:text-slate-50">
                                {row.label}
                              </span>
                              {clickable && (
                                <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-right font-medium text-slate-700 tabular-nums dark:text-slate-300">
                            {formatThbAmount(row.total_cost_thb)}
                          </td>
                          <td className="px-4 py-3.5 text-right font-semibold text-slate-900 tabular-nums dark:text-slate-50">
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
                          <td className="px-4 py-3.5 text-right font-medium text-slate-700 tabular-nums dark:text-slate-300">
                            {formatNumber(row.allocationPct, 2)}%
                          </td>
                          <td className="px-5 py-3.5 text-right text-xs text-slate-500 tabular-nums dark:text-slate-400">
                            {row.last_price_date ? formatDateTH(row.last_price_date) : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-slate-200 bg-slate-50 font-semibold dark:border-slate-700 dark:bg-slate-800/80">
                      <td className="px-5 py-3.5 text-slate-900 dark:text-slate-50">
                        รวมทั้งหมด (Total)
                      </td>
                      <td className="px-4 py-3.5 text-right text-slate-900 tabular-nums dark:text-slate-50">
                        {formatThbAmount(summary.totalCostThb)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-slate-900 tabular-nums dark:text-slate-50">
                        {formatThbAmount(summary.netWorthThb)}
                      </td>
                      <td className={`px-4 py-3.5 text-right tabular-nums ${pnlColorClass}`}>
                        {formatSignedThbAmount(summary.totalPnlThb)}
                      </td>
                      <td className={`px-4 py-3.5 text-right tabular-nums ${roiColorClass}`}>
                        {summary.totalRoiPct !== null ? formatPercent(summary.totalRoiPct) : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-right text-slate-900 tabular-nums dark:text-slate-50">
                        {summary.netWorthThb > 0 ? '100.00%' : '0.00%'}
                      </td>
                      <td className="px-5 py-3.5 text-right text-slate-400">—</td>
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
