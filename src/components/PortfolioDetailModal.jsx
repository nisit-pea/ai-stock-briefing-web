import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BarChart2,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Coins,
  Inbox,
  Info,
  PieChart as PieChartIcon,
  Plus,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  formatDateTimeTH,
  formatNumber,
  formatPercent,
  formatPrice,
  toFiniteNumber,
} from '../lib/formatters';
import {
  buildPortfolioAnalytics,
  CONCENTRATION_THRESHOLD_PCT,
  formatApproxLocalCost,
  formatCompactMarketCap,
} from '../utils/portfolioCalculations';
import { DeltaPill, MarketBadge } from './Badges';
import { PortfolioYearlyGrowthChart } from './PortfolioYearlyGrowthChart';

const SECTOR_COLORS = [
  '#0284C7',
  '#10B981',
  '#6366F1',
  '#F59E0B',
  '#0EA5E9',
  '#8B5CF6',
  '#14B8A6',
  '#EC4899',
  '#64748B',
];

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

function formatLocalMarketValue(value, currency) {
  const num = toFiniteNumber(value);
  if (num === null) return null;
  const cur = String(currency ?? '').trim().toUpperCase();
  if (!cur || cur === 'UNKNOWN') return formatNumber(num, 2);
  const formatted = formatPrice(num, cur);
  return formatted.endsWith(cur) ? formatted : `${formatted} ${cur}`;
}

function SectorTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="min-w-[180px] rounded-lg border border-slate-200 bg-white p-3 text-xs md:text-sm text-slate-900 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      <p className="font-semibold text-slate-900 dark:text-slate-50">{item.sector}</p>
      <div className="mt-1.5 space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-400">มูลค่า</span>
          <span className="font-semibold text-slate-900 dark:text-slate-50">
            {formatThb(item.marketValueThb)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-400">สัดส่วน</span>
          <span className="font-semibold text-[#0284C7] dark:text-sky-400">
            {formatNumber(item.weightPct, 2)}%
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-400">จำนวนหุ้น</span>
          <span className="text-slate-700 dark:text-slate-300">{item.count} ตัว</span>
        </div>
      </div>
    </div>
  );
}

function WeightTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="min-w-[185px] rounded-lg border border-slate-200 bg-white p-3 text-xs md:text-sm text-slate-900 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      <div className="flex items-center justify-between gap-2">
        <span className="font-display font-bold text-slate-900 dark:text-slate-50">
          {item.symbol}
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
            item.isOverweight
              ? 'bg-[#FFF1F2] text-[#BE123C] dark:bg-rose-500/15 dark:text-rose-400'
              : 'bg-[#ECFDF5] text-[#047857] dark:bg-emerald-500/15 dark:text-emerald-400'
          }`}
        >
          {item.isOverweight ? 'เกิน 10%' : 'ปกติ'}
        </span>
      </div>
      <div className="mt-1.5 space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-400">น้ำหนักพอร์ต</span>
          <span
            className={`font-semibold ${
              item.isOverweight
                ? 'text-[#F43F5E] dark:text-rose-400'
                : 'text-[#0284C7] dark:text-sky-400'
            }`}
          >
            {formatNumber(item.weightPct, 2)}%
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-400">มูลค่าตลาด</span>
          <span className="font-semibold text-slate-900 dark:text-slate-50">
            {formatThb(item.marketValueThb)}
          </span>
        </div>
      </div>
    </div>
  );
}

function TargetRangeCell({ targetRange, currency }) {
  const { targetDownside, targetUpside, upsidePct, positionPct, zone } = targetRange ?? {};
  const cur = currency === 'UNKNOWN' ? '' : currency;

  if (targetDownside === null && targetUpside === null) {
    return <span className="text-slate-400 dark:text-slate-500">-</span>;
  }

  return (
    <div className="min-w-[144px] text-right tabular-nums">
      <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
        <span className="text-[#C2410C] dark:text-orange-400">
          {targetDownside !== null ? formatPrice(targetDownside, cur) : '-'}
        </span>
        <span className="text-[#10B981] dark:text-emerald-400">
          {targetUpside !== null ? formatPrice(targetUpside, cur) : '-'}
        </span>
      </div>

      {positionPct !== null && (
        <div className="relative my-1.5 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#F97316] via-[#0284C7] to-[#10B981]"
            style={{ width: `${positionPct}%` }}
          />
          <span
            aria-hidden="true"
            className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-xs dark:border-[#111827] ${
              zone === 'above_upside'
                ? 'bg-[#10B981]'
                : zone === 'below_downside'
                  ? 'bg-[#F43F5E]'
                  : 'bg-slate-900 dark:bg-slate-50'
            }`}
            style={{ left: `${positionPct}%` }}
          />
        </div>
      )}

      <div className="text-xs font-semibold">
        {upsidePct !== null ? (
          <span
            className={
              upsidePct >= 0
                ? 'text-[#10B981] dark:text-emerald-400'
                : 'text-[#F43F5E] dark:text-rose-400'
            }
          >
            Upside {formatPercent(upsidePct)}
          </span>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">-</span>
        )}
      </div>
    </div>
  );
}

export function PortfolioDetailModal({
  isOpen,
  stocks,
  portfolioSummary = null,
  portfolioYearlyGrowth = [],
  portfolioYearlyGrowthError = null,
  isDark: isDarkProp,
  onClose,
  onSelectStock,
  onOpenAddTransaction,
}) {
  const [tableFilter, setTableFilter] = useState('all'); // 'all' | 'overweight' | 'profit' | 'loss'
  const [showClosed, setShowClosed] = useState(false);
  const [showRealizedSection, setShowRealizedSection] = useState(false);

  const isDark =
    typeof isDarkProp === 'boolean'
      ? isDarkProp
      : typeof document !== 'undefined' &&
        document.documentElement.classList.contains('dark');

  // Close on Escape and lock body scroll while open
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const analytics = useMemo(
    () => buildPortfolioAnalytics(stocks, { portfolioSummary }),
    [stocks, portfolioSummary]
  );

  const {
    fxRates,
    missingFxCurrencies,
    summary,
    holdingRows,
    closedRows,
    sectorAllocation,
    weightBarData,
  } = analytics;

  const filterCounts = useMemo(() => {
    let overweight = 0;
    let profit = 0;
    let loss = 0;
    for (const row of holdingRows) {
      if (row.isOverweight) overweight += 1;
      if (row.unrealizedPnlThb !== null && row.unrealizedPnlThb > 0) profit += 1;
      if (row.unrealizedPnlThb !== null && row.unrealizedPnlThb < 0) loss += 1;
    }
    return {
      all: holdingRows.length,
      overweight,
      profit,
      loss,
    };
  }, [holdingRows]);

  const displayedRows = useMemo(() => {
    const filteredHoldings = holdingRows.filter((row) => {
      if (tableFilter === 'overweight') return row.isOverweight;
      if (tableFilter === 'profit') return row.unrealizedPnlThb !== null && row.unrealizedPnlThb > 0;
      if (tableFilter === 'loss') return row.unrealizedPnlThb !== null && row.unrealizedPnlThb < 0;
      return true;
    });

    if (showClosed) {
      return [...filteredHoldings, ...closedRows];
    }
    return filteredHoldings;
  }, [holdingRows, closedRows, tableFilter, showClosed]);

  const maxWeightX = useMemo(() => {
    const maxVal = weightBarData.reduce((acc, item) => Math.max(acc, item.weightPct ?? 0), 0);
    return Math.max(12, Math.ceil((maxVal + 2) / 5) * 5);
  }, [weightBarData]);

  if (!isOpen) return null;

  const pnlTone =
    summary.totalUnrealizedPnlThb === null
      ? 'text-slate-400 dark:text-slate-500'
      : summary.totalUnrealizedPnlThb > 0
        ? 'text-[#10B981] dark:text-emerald-400'
        : summary.totalUnrealizedPnlThb < 0
          ? 'text-[#F43F5E] dark:text-rose-400'
          : 'text-slate-900 dark:text-slate-50';

  const fxParts = [];
  if (fxRates.fxUsdThb !== null) {
    fxParts.push(`1 USD = ${formatNumber(fxRates.fxUsdThb, 2)} ฿`);
  }
  if (fxRates.fxHkdThb !== null) {
    fxParts.push(`1 HKD = ${formatNumber(fxRates.fxHkdThb, 2)} ฿`);
  }
  const fxBadgeText = fxParts.length > 0 ? `FX: ${fxParts.join(' | ')}` : null;

  const barChartHeight = Math.max(220, weightBarData.length * 34 + 34);

  const summaryTotalCostThb =
    toFiniteNumber(portfolioSummary?.total_cost_thb) ?? toFiniteNumber(summary?.totalCostThb);
  const summaryTotalCashThb = toFiniteNumber(portfolioSummary?.total_cash_thb);

  const realizedDividendThb = toFiniteNumber(portfolioSummary?.realized_dividend_thb);
  const taxRefundThb = toFiniteNumber(portfolioSummary?.tax_refund_thb);
  const realizedCgThb = toFiniteNumber(portfolioSummary?.realized_cg_thb);
  const totalRealizedThb = toFiniteNumber(portfolioSummary?.total_realized_thb);
  const realizedUpdatedAt = portfolioSummary?.updated_at ?? null;
  const hasRealizedSummary = Boolean(
    portfolioSummary &&
      (realizedDividendThb !== null ||
        taxRefundThb !== null ||
        realizedCgThb !== null ||
        totalRealizedThb !== null)
  );
  const realizedCgColor =
    realizedCgThb === null
      ? 'text-slate-400 dark:text-slate-500'
      : realizedCgThb > 0
        ? 'text-[#10B981] dark:text-emerald-400'
        : realizedCgThb < 0
          ? 'text-[#F43F5E] dark:text-rose-400'
          : 'text-slate-900 dark:text-slate-50';
  const totalRealizedColor =
    totalRealizedThb === null
      ? 'text-slate-400 dark:text-slate-500'
      : totalRealizedThb >= 0
        ? 'text-[#10B981] dark:text-emerald-400'
        : 'text-[#F43F5E] dark:text-rose-400';

  // Recharts Light / Dark mode palette
  const pieCellStroke = isDark ? '#111827' : '#FFFFFF';
  const chartGridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const chartAxisStroke = isDark ? '#334155' : '#E2E8F0';
  const chartTickFill = isDark ? '#94A3B8' : '#475569';
  const chartSymbolTickFill = isDark ? '#F8FAFC' : '#0F172A';
  const chartRefLabelFill = isDark ? '#FB7185' : '#BE123C';
  const chartCursorFill = isDark ? 'rgba(56, 189, 248, 0.1)' : 'rgba(2, 132, 199, 0.06)';
  const tooltipContentStyle = {
    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
    borderColor: isDark ? '#334155' : '#E2E8F0',
    color: isDark ? '#F8FAFC' : '#0F172A',
    borderRadius: '0.5rem',
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="portfolio-detail-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2.5 backdrop-blur-xs sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-[#111827] dark:text-slate-50"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-4 dark:border-slate-800 dark:bg-[#111827] sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#BAE6FD] bg-[#E0F2FE] text-[#0284C7] dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-400">
                <Briefcase className="h-4 w-4" />
              </span>
              <h2
                id="portfolio-detail-modal-title"
                className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-xl"
              >
                Portfolio Detail
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-2.5 py-0.5 text-xs font-semibold text-[#0369A1] tabular-nums dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300">
                Holding {summary.holdingCount} หลักทรัพย์
              </span>
              {summary.overweightCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#FECDD3] bg-[#FFF1F2] px-2.5 py-0.5 text-xs font-semibold text-[#BE123C] tabular-nums dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  เกินเกณฑ์ 10% ({summary.overweightCount})
                </span>
              )}
              {fxBadgeText && (
                <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs md:text-sm font-medium text-slate-600 tabular-nums dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-400">
                  {fxBadgeText}
                </span>
              )}
            </div>

            {missingFxCurrencies.length > 0 && (
              <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                <Info className="h-3.5 w-3.5 shrink-0" />
                <span>
                  ยังไม่พบอัตราแลกเปลี่ยนใน `portfolio_summary` สำหรับสกุลเงิน:{' '}
                  {missingFxCurrencies.join(', ')} (แสดงค่าเป็น &quot;-&quot; ตามจริง)
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onOpenAddTransaction && (
              <button
                type="button"
                onClick={onOpenAddTransaction}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#0284C7] px-3 py-1.5 text-xs md:text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 dark:bg-sky-500 dark:hover:bg-sky-400 dark:focus:ring-offset-[#111827]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>บันทึก Transaction</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="cursor-pointer rounded p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-50"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto bg-white p-4 dark:bg-[#111827] sm:p-6">
          {/* Zone 1: Executive KPI Strip (4 Cards) */}
          <section
            aria-label="สรุปภาพรวมพอร์ต"
            className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
          >
            {/* Card 1: Total Cost + Cash */}
            <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700/80 dark:bg-slate-800/80 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
                  เงินลงทุนรวม (Total Cost)
                </span>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-200 bg-white text-[#0284C7] dark:border-slate-700 dark:bg-slate-900/70 dark:text-sky-400">
                  <Wallet className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-2.5 text-right font-display text-xl md:text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-50">
                {formatThb(summaryTotalCostThb)}
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 text-xs md:text-sm text-slate-600 tabular-nums dark:border-slate-700/80 dark:text-slate-400">
                <span>เงินสดคงเหลือ (Total Cash):</span>
                <span
                  className={
                    summaryTotalCashThb !== null
                      ? 'font-semibold text-slate-900 dark:text-slate-50'
                      : 'font-medium text-slate-400 dark:text-slate-500'
                  }
                >
                  {summaryTotalCashThb !== null ? formatThb(summaryTotalCashThb) : '-'}
                </span>
              </div>
            </div>

            {/* Card 2: Total Market Value */}
            <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700/80 dark:bg-slate-800/80 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
                  มูลค่าพอร์ตปัจจุบัน
                </span>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-200 bg-white text-[#0284C7] dark:border-slate-700 dark:bg-slate-900/70 dark:text-sky-400">
                  <Briefcase className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-2.5 text-right font-display text-xl md:text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-50">
                {formatThb(summary.totalMarketValueThb)}
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 text-xs md:text-sm text-slate-600 tabular-nums dark:border-slate-700/80 dark:text-slate-400">
                <span>หลักทรัพย์ที่ถือครอง</span>
                <span className="font-semibold text-slate-900 dark:text-slate-50">
                  {summary.holdingCount} ตัว (THB)
                </span>
              </div>
            </div>

            {/* Card 3: Unrealized P&L + ROI % */}
            <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700/80 dark:bg-slate-800/80 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
                  กำไร/ขาดทุนที่ยังไม่รับรู้
                </span>
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded border ${
                    summary.totalUnrealizedPnlThb !== null && summary.totalUnrealizedPnlThb < 0
                      ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#F43F5E] dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400'
                      : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400'
                  }`}
                >
                  {summary.totalUnrealizedPnlThb !== null && summary.totalUnrealizedPnlThb < 0 ? (
                    <TrendingDown className="h-3.5 w-3.5" />
                  ) : (
                    <TrendingUp className="h-3.5 w-3.5" />
                  )}
                </span>
              </div>
              <div
                className={`mt-2.5 text-right font-display text-xl md:text-2xl font-bold tracking-tight tabular-nums ${pnlTone}`}
              >
                {formatSignedThb(summary.totalUnrealizedPnlThb)}
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 text-xs md:text-sm text-slate-600 dark:border-slate-700/80 dark:text-slate-400">
                <span>ROI %</span>
                <DeltaPill valuePct={summary.totalRoiPct} size="sm" />
              </div>
            </div>

            {/* Card 4: Total Realized Return */}
            <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700/80 dark:bg-slate-800/80 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
                  ผลตอบแทนที่รับรู้แล้ว
                </span>
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded border ${
                    hasRealizedSummary && totalRealizedThb !== null
                      ? totalRealizedThb >= 0
                        ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400'
                        : 'border-[#FECDD3] bg-[#FFF1F2] text-[#F43F5E] dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400'
                      : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-400'
                  }`}
                >
                  <Coins className="h-3.5 w-3.5" />
                </span>
              </div>
              <div
                className={`mt-2.5 text-right font-display text-xl md:text-2xl font-bold tracking-tight tabular-nums ${totalRealizedColor}`}
              >
                {hasRealizedSummary ? formatThb(totalRealizedThb) : '-'}
              </div>
              <div className="mt-2.5 border-t border-slate-200/80 pt-2.5 text-xs md:text-sm text-slate-600 dark:border-slate-700/80 dark:text-slate-400">
                {hasRealizedSummary
                  ? 'ปันผลสุทธิ + เครดิตภาษี + Realized CG (THB)'
                  : 'ปันผลสุทธิ + เครดิตภาษี + Realized CG (ยังไม่มีตารางใน DB)'}
              </div>
            </div>
          </section>

          {/* Zone 2: 2-Column Allocation Charts (Recharts) */}
          <section
            aria-label="กราฟสัดส่วนพอร์ต"
            className="grid grid-cols-1 gap-4 lg:grid-cols-2"
          >
            {/* Left: Sector Allocation Donut Chart */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/50 sm:p-5">
              <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-2.5 dark:border-slate-700/80">
                <div className="flex items-center gap-2">
                  <PieChartIcon className="h-4 w-4 text-[#0284C7] dark:text-sky-400" />
                  <h3 className="font-display text-sm md:text-base font-bold text-slate-900 dark:text-slate-50">
                    สัดส่วนตามกลุ่มอุตสาหกรรม (Sector Allocation)
                  </h3>
                </div>
                <span className="rounded bg-slate-200/80 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                  THB
                </span>
              </div>

              {sectorAllocation.length === 0 ? (
                <div className="flex h-56 flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-center dark:border-slate-700 dark:bg-slate-900/50">
                  <Inbox className="mb-2 h-6 w-6 text-slate-400 dark:text-slate-500" />
                  <p className="text-xs md:text-sm font-medium text-slate-600 dark:text-slate-400">
                    ยังไม่มีข้อมูลมูลค่าพอร์ตสำหรับคำนวณสัดส่วน Sector
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
                  <div className="h-56 w-full sm:col-span-6">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={sectorAllocation}
                          dataKey="marketValueThb"
                          nameKey="sector"
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={82}
                          paddingAngle={2}
                          isAnimationActive={false}
                        >
                          {sectorAllocation.map((entry, idx) => (
                            <Cell
                              key={entry.sector}
                              fill={SECTOR_COLORS[idx % SECTOR_COLORS.length]}
                              stroke={pieCellStroke}
                              strokeWidth={1.5}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          content={<SectorTooltip />}
                          contentStyle={tooltipContentStyle}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Structured Sector Legend */}
                  <ul className="max-h-56 space-y-2 overflow-y-auto pr-1 text-xs md:text-sm sm:col-span-6">
                    {sectorAllocation.map((entry, idx) => (
                      <li
                        key={entry.sector}
                        className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-1.5 last:border-b-0 dark:border-slate-700/70"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: SECTOR_COLORS[idx % SECTOR_COLORS.length] }}
                          />
                          <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                            {entry.sector}
                          </span>
                          <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
                            ({entry.count})
                          </span>
                        </div>
                        <span className="shrink-0 font-semibold text-slate-900 tabular-nums dark:text-slate-50">
                          {formatNumber(entry.weightPct, 2)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Right: Horizontal Bar Chart for Ticker Weight % with 10% Concentration Line */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/50 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-slate-700/80">
                <div className="flex items-center gap-2">
                  <BarChart2 className="h-4 w-4 text-[#0284C7] dark:text-sky-400" />
                  <h3 className="font-display text-sm md:text-base font-bold text-slate-900 dark:text-slate-50">
                    น้ำหนักพอร์ตรายหลักทรัพย์ (% Weight)
                  </h3>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#0284C7] dark:bg-sky-500" />
                    ปกติ
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#F43F5E]" />
                    เกิน 10%
                  </span>
                </div>
              </div>

              {weightBarData.length === 0 ? (
                <div className="flex h-56 flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-center dark:border-slate-700 dark:bg-slate-900/50">
                  <Inbox className="mb-2 h-6 w-6 text-slate-400 dark:text-slate-500" />
                  <p className="text-xs md:text-sm font-medium text-slate-600 dark:text-slate-400">
                    ยังไม่มีข้อมูลน้ำหนักพอร์ตรายหลักทรัพย์
                  </p>
                </div>
              ) : (
                <div className="max-h-64 overflow-y-auto pr-1">
                  <div style={{ height: `${barChartHeight}px`, width: '100%' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={weightBarData}
                        layout="vertical"
                        margin={{ top: 20, right: 20, left: 6, bottom: 4 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke={chartGridStroke}
                          horizontal={false}
                        />
                        <XAxis
                          type="number"
                          domain={[0, maxWeightX]}
                          tickFormatter={(v) => `${v}%`}
                          tick={{ fill: chartTickFill, fontSize: 12 }}
                          axisLine={{ stroke: chartAxisStroke }}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="symbol"
                          width={74}
                          tick={{ fill: chartSymbolTickFill, fontSize: 12, fontWeight: 600 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          content={<WeightTooltip />}
                          contentStyle={tooltipContentStyle}
                          cursor={{ fill: chartCursorFill }}
                        />
                        <ReferenceLine
                          x={CONCENTRATION_THRESHOLD_PCT}
                          stroke="#F43F5E"
                          strokeDasharray="4 4"
                          strokeWidth={1.5}
                          label={{
                            value: `เกณฑ์ ${CONCENTRATION_THRESHOLD_PCT}%`,
                            position: 'top',
                            fill: chartRefLabelFill,
                            fontSize: 12,
                            fontWeight: 600,
                          }}
                        />
                        <Bar
                          dataKey="weightPct"
                          radius={[0, 4, 4, 0]}
                          barSize={16}
                          isAnimationActive={false}
                        >
                          {weightBarData.map((entry) => (
                            <Cell
                              key={entry.id ?? entry.symbol}
                              fill={
                                entry.isOverweight
                                  ? '#F43F5E'
                                  : isDark
                                    ? '#38BDF8'
                                    : '#0284C7'
                              }
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Yearly Portfolio Growth Chart */}
          <PortfolioYearlyGrowthChart
            data={portfolioYearlyGrowth}
            error={portfolioYearlyGrowthError}
            isDark={isDark}
          />

          {/* Zone 3: Holdings & Valuation (Desktop Table + Mobile Stacked Cards) */}
          <section
            aria-label="ตารางพอร์ตรายหลักทรัพย์"
            className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]"
          >
            {/* Sub-filter Header */}
            <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3.5 dark:border-slate-800 dark:bg-slate-800/50 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { key: 'all', label: 'ทั้งหมด (Holding)', count: filterCounts.all },
                  { key: 'overweight', label: 'เกินเกณฑ์ 10%', count: filterCounts.overweight },
                  { key: 'profit', label: 'กำไร', count: filterCounts.profit },
                  { key: 'loss', label: 'ขาดทุน', count: filterCounts.loss },
                ].map((tab) => {
                  const active = tableFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setTableFilter(tab.key)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs md:text-sm font-semibold transition-colors tabular-nums ${
                        active
                          ? 'border-[#0284C7] bg-[#0284C7] text-white dark:border-sky-500 dark:bg-sky-500'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:text-slate-50'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-xs leading-none ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <label className="inline-flex cursor-pointer select-none items-center gap-2 text-xs md:text-sm font-medium text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={showClosed}
                  onChange={(e) => setShowClosed(e.target.checked)}
                  className="h-3.5 w-3.5 cursor-pointer rounded border-slate-300 accent-[#0284C7] dark:border-slate-600 dark:accent-sky-500"
                />
                <span>แสดงหุ้นที่ปิดสถานะแล้ว (Closed)</span>
                <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-xs font-semibold text-slate-600 tabular-nums dark:bg-slate-700 dark:text-slate-300">
                  {closedRows.length}
                </span>
              </label>
            </div>

            {displayedRows.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                <Inbox className="mb-2 h-7 w-7 text-slate-400 dark:text-slate-500" />
                <p className="text-sm md:text-base font-semibold text-slate-700 dark:text-slate-200">
                  ไม่พบรายการหลักทรัพย์ตามตัวกรองที่เลือก
                </p>
                <p className="mt-1 text-xs md:text-sm text-slate-600 dark:text-slate-400">
                  ลองสลับตัวกรองด้านบนหรือตรวจสอบข้อมูล `holding_amount` ในฐานข้อมูล
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Stacked Card View (< 768px) */}
                <div className="block space-y-3 p-3.5 md:hidden">
                  {displayedRows.map((row) => {
                    const localCur = row.currency === 'UNKNOWN' ? '' : row.currency;
                    const localMarketValueText = row.isForeignCurrency
                      ? formatLocalMarketValue(row.marketValueLocal, row.currency)
                      : null;
                    const approxLocalAvgCostText = row.isForeignCurrency
                      ? formatApproxLocalCost(row.avgCostLocal, row.currency)
                      : null;
                    const pnlColor =
                      row.unrealizedPnlThb === null
                        ? 'text-slate-400 dark:text-slate-500'
                        : row.unrealizedPnlThb >= 0
                          ? 'text-[#10B981] dark:text-emerald-400'
                          : 'text-[#F43F5E] dark:text-rose-400';

                    return (
                      <article
                        key={`mobile-${row.isClosed ? 'closed' : 'hold'}-${row.id ?? row.symbol}`}
                        onClick={() => onSelectStock?.(row.stock)}
                        className={`cursor-pointer space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 transition-colors hover:border-[#0284C7] dark:border-slate-700/80 dark:bg-slate-800/70 dark:hover:border-sky-400 ${
                          row.isClosed ? 'opacity-80' : ''
                        }`}
                      >
                        {/* Top Row: Symbol + Market Badge + Portfolio Weight % */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
                                {row.symbol}
                              </span>
                              <MarketBadge market={row.market} />
                              {row.isDr && (
                                <span className="inline-flex items-center rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-1.5 py-0.5 text-xs font-semibold text-[#0369A1] dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300">
                                  DR
                                </span>
                              )}
                              {row.isClosed && (
                                <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-600 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-300">
                                  Closed
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                              {row.companyName}
                            </p>
                          </div>

                          <div className="shrink-0 text-right tabular-nums">
                            {row.isClosed ? (
                              <span className="inline-flex rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-300">
                                ปิดสถานะ
                              </span>
                            ) : (
                              <>
                                <div className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                                  {row.weightPct !== null
                                    ? `${formatNumber(row.weightPct, 2)}%`
                                    : '-'}
                                </div>
                                {row.weightPct !== null && (
                                  <span
                                    className={`mt-0.5 inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                      row.isOverweight
                                        ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C] dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400'
                                        : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400'
                                    }`}
                                  >
                                    {row.isOverweight ? '🔴 เกิน 10%' : '🟢 ปกติ'}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        {/* Middle Row (2 Columns): Market Value (THB + Local) | Unrealized P&L (THB + ROI %) */}
                        <div className="grid grid-cols-2 gap-3 border-t border-slate-200/80 pt-2.5 dark:border-slate-700/80">
                          <div className="tabular-nums">
                            <span className="block text-xs text-slate-500 dark:text-slate-400">
                              มูลค่าปัจจุบัน
                            </span>
                            <div className="mt-0.5 text-base font-bold text-slate-900 dark:text-slate-50">
                              {formatThb(row.marketValueThb)}
                            </div>
                            {localMarketValueText && (
                              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                {localMarketValueText}
                              </div>
                            )}
                          </div>

                          <div className="text-right tabular-nums">
                            <span className="block text-xs text-slate-500 dark:text-slate-400">
                              กำไร/ขาดทุน
                            </span>
                            <div className={`mt-0.5 text-base font-bold ${pnlColor}`}>
                              {formatSignedThb(row.unrealizedPnlThb)}
                            </div>
                            <div className={`mt-0.5 text-xs font-semibold ${pnlColor}`}>
                              {row.roiPct !== null ? formatPercent(row.roiPct) : '-'}
                            </div>
                          </div>
                        </div>

                        {/* Bottom Row: Amount | Avg Cost (THB + Approx Local) | Last Price */}
                        <div className="grid grid-cols-3 gap-2 border-t border-slate-200/80 pt-2.5 text-xs tabular-nums dark:border-slate-700/80">
                          <div>
                            <span className="block text-slate-500 dark:text-slate-400">
                              จำนวนหุ้น
                            </span>
                            <span className="mt-0.5 block font-semibold text-slate-900 dark:text-slate-50">
                              {row.holdingAmount !== null
                                ? formatNumber(
                                    row.holdingAmount,
                                    Number.isInteger(row.holdingAmount) ? 0 : 2
                                  )
                                : '-'}
                            </span>
                          </div>

                          <div>
                            <span className="block text-slate-500 dark:text-slate-400">
                              ต้นทุนเฉลี่ย
                            </span>
                            <span className="mt-0.5 block font-semibold text-slate-900 dark:text-slate-50">
                              {formatThb(row.avgCost)}
                            </span>
                            {approxLocalAvgCostText && (
                              <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
                                {approxLocalAvgCostText}
                              </span>
                            )}
                          </div>

                          <div className="text-right">
                            <span className="block text-slate-500 dark:text-slate-400">
                              ราคาล่าสุด
                            </span>
                            <span className="mt-0.5 block font-semibold text-slate-900 dark:text-slate-50">
                              {row.latestClose !== null
                                ? formatPrice(row.latestClose, localCur)
                                : '-'}
                            </span>
                            {row.change1dPct !== null && (
                              <span
                                className={`mt-0.5 block font-semibold ${
                                  row.change1dPct >= 0
                                    ? 'text-[#10B981] dark:text-emerald-400'
                                    : 'text-[#F43F5E] dark:text-rose-400'
                                }`}
                              >
                                {formatPercent(row.change1dPct)}
                              </span>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {/* Desktop Full Table View (>= 768px) */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[1120px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs lg:text-sm font-semibold uppercase tracking-[0.03em] text-slate-600 dark:border-slate-800 dark:bg-slate-800/90 dark:text-slate-300">
                        <th className="px-4 py-3">หลักทรัพย์</th>
                        <th className="px-3 py-3 text-right">จำนวนหุ้น</th>
                        <th className="px-3 py-3 text-right">ต้นทุนเฉลี่ย / รวม</th>
                        <th className="px-3 py-3 text-right">ราคาล่าสุด (1D)</th>
                        <th className="px-3 py-3 text-right">มูลค่าปัจจุบัน</th>
                        <th className="px-3 py-3 text-right">Unrealized P&amp;L</th>
                        <th className="px-3 py-3 text-right">สัดส่วน &amp; สถานะ</th>
                        <th className="px-3 py-3 text-right">ช่วงราคาเป้าหมาย</th>
                        <th className="px-4 py-3 text-right">Valuation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {displayedRows.map((row) => {
                        const localCur = row.currency === 'UNKNOWN' ? '' : row.currency;
                        const localMarketValueText = row.isForeignCurrency
                          ? formatLocalMarketValue(row.marketValueLocal, row.currency)
                          : null;
                        const approxLocalAvgCostText = row.isForeignCurrency
                          ? formatApproxLocalCost(row.avgCostLocal, row.currency)
                          : null;
                        const pnlColor =
                          row.unrealizedPnlThb === null
                            ? 'text-slate-400 dark:text-slate-500'
                            : row.unrealizedPnlThb >= 0
                              ? 'text-[#10B981] dark:text-emerald-400'
                              : 'text-[#F43F5E] dark:text-rose-400';

                        return (
                          <tr
                            key={`desktop-${row.isClosed ? 'closed' : 'hold'}-${row.id ?? row.symbol}`}
                            onClick={() => onSelectStock?.(row.stock)}
                            title="คลิกเพื่อเลือกหุ้นนี้และเปิดดู AI Briefing"
                            className={`cursor-pointer border-b border-slate-200 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60 ${
                              row.isClosed
                                ? 'bg-slate-50/70 opacity-80 dark:bg-slate-900/50'
                                : 'bg-white dark:bg-[#111827]'
                            }`}
                          >
                            {/* 1. Symbol / Market / DR */}
                            <td className="px-4 py-3.5 align-top">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-display text-sm lg:text-base font-bold text-slate-900 dark:text-slate-50">
                                  {row.symbol}
                                </span>
                                <MarketBadge market={row.market} />
                                {row.isDr && (
                                  <span className="inline-flex items-center rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-1.5 py-0.5 text-xs font-semibold text-[#0369A1] dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300">
                                    DR
                                  </span>
                                )}
                                {row.isClosed && (
                                  <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                                    Closed
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 max-w-[190px] truncate text-xs text-slate-600 dark:text-slate-400">
                                {row.companyName}
                              </p>
                            </td>

                            {/* 2. Holding Amount */}
                            <td className="px-3 py-3.5 text-right align-top text-sm lg:text-base font-medium text-slate-900 tabular-nums dark:text-slate-50">
                              {row.holdingAmount !== null
                                ? formatNumber(
                                    row.holdingAmount,
                                    Number.isInteger(row.holdingAmount) ? 0 : 2
                                  )
                                : '-'}
                            </td>

                            {/* 3. Avg Cost / Total Cost (THB) */}
                            <td className="px-3 py-3.5 text-right align-top tabular-nums">
                              <div className="text-sm lg:text-base font-medium text-slate-900 dark:text-slate-50">
                                {formatThb(row.avgCost)}
                              </div>
                              {approxLocalAvgCostText && (
                                <div className="mt-0.5 text-xs font-normal text-slate-500 dark:text-slate-400">
                                  {approxLocalAvgCostText}
                                </div>
                              )}
                              <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                                {formatThb(row.costThb)}
                              </div>
                            </td>

                            {/* 4. Latest Close + 1D % (Local trading currency) */}
                            <td className="px-3 py-3.5 text-right align-top tabular-nums">
                              <div className="text-sm lg:text-base font-semibold text-slate-900 dark:text-slate-50">
                                {row.latestClose !== null
                                  ? formatPrice(row.latestClose, localCur)
                                  : '-'}
                              </div>
                              <div className="mt-1 flex justify-end">
                                <DeltaPill valuePct={row.change1dPct} size="sm" />
                              </div>
                            </td>

                            {/* 5. Market Value (THB + Local Currency subtitle for HKD/USD) */}
                            <td className="px-3 py-3.5 text-right align-top tabular-nums">
                              <div className="text-sm lg:text-base font-bold text-slate-900 dark:text-slate-50">
                                {formatThb(row.marketValueThb)}
                              </div>
                              {localMarketValueText && (
                                <div className="mt-0.5 text-xs font-normal text-slate-500 dark:text-slate-400">
                                  {localMarketValueText}
                                </div>
                              )}
                            </td>

                            {/* 6. Unrealized P&L (THB) + ROI % */}
                            <td className="px-3 py-3.5 text-right align-top tabular-nums">
                              <div className={`text-sm lg:text-base font-bold ${pnlColor}`}>
                                {formatSignedThb(row.unrealizedPnlThb)}
                              </div>
                              <div className={`mt-0.5 text-xs font-semibold ${pnlColor}`}>
                                {row.roiPct !== null ? formatPercent(row.roiPct) : '-'}
                              </div>
                            </td>

                            {/* 7. Weight % & Concentration Status */}
                            <td className="px-3 py-3.5 text-right align-top tabular-nums">
                              {row.isClosed ? (
                                <span className="inline-flex rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                                  ปิดสถานะ
                                </span>
                              ) : (
                                <>
                                  <div className="text-sm lg:text-base font-semibold text-slate-900 dark:text-slate-50">
                                    {row.weightPct !== null
                                      ? `${formatNumber(row.weightPct, 2)}%`
                                      : '-'}
                                  </div>
                                  {row.weightPct !== null && (
                                    <div className="mt-1 flex justify-end">
                                      <span
                                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${
                                          row.isOverweight
                                            ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C] dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400'
                                            : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400'
                                        }`}
                                      >
                                        <span>{row.isOverweight ? '🔴 เกิน 10%' : '🟢 ปกติ'}</span>
                                      </span>
                                    </div>
                                  )}
                                </>
                              )}
                            </td>

                            {/* 8. Target Range Bar */}
                            <td className="px-3 py-3.5 text-right align-top">
                              <TargetRangeCell
                                targetRange={row.targetRange}
                                currency={row.currency}
                              />
                            </td>

                            {/* 9. Valuation */}
                            <td className="px-4 py-3.5 text-right align-top tabular-nums">
                              <div className="space-y-0.5 text-xs">
                                <div className="text-slate-600 dark:text-slate-300">
                                  <span className="text-slate-500 dark:text-slate-400">P/E: </span>
                                  <span className="font-semibold text-slate-900 dark:text-slate-50">
                                    {row.peRatio !== null ? `${formatNumber(row.peRatio, 2)}x` : '-'}
                                  </span>
                                  <span className="mx-1 text-slate-300 dark:text-slate-600">|</span>
                                  <span className="text-slate-500 dark:text-slate-400">Div: </span>
                                  <span className="font-semibold text-slate-900 dark:text-slate-50">
                                    {row.dividendYield !== null
                                      ? `${formatNumber(row.dividendYield, 2)}%`
                                      : '-'}
                                  </span>
                                </div>
                                <div className="text-slate-600 dark:text-slate-300">
                                  <span className="text-slate-500 dark:text-slate-400">MCap: </span>
                                  <span className="font-medium text-slate-900 dark:text-slate-50">
                                    {formatCompactMarketCap(row.marketCap, row.valuationCurrency)}
                                  </span>
                                </div>
                                {row.isUnderlyingValuation && (
                                  <div>
                                    <span className="inline-flex rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-2 py-0.5 text-[11px] font-semibold text-[#0369A1] dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300">
                                      อ้างอิงหุ้นแม่
                                    </span>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400 sm:px-5">
              คลิกที่รายการหลักทรัพย์เพื่อเลือกหุ้นตัวนั้นและเปิดอ่าน AI Briefing ทันที
            </div>
          </section>

          {/* Zone 4: Collapsible Realized Return Summary */}
          <section
            aria-label="สรุปผลตอบแทนที่รับรู้แล้ว"
            className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700/80 dark:bg-slate-800/80"
          >
            <button
              type="button"
              onClick={() => setShowRealizedSection((prev) => !prev)}
              aria-expanded={showRealizedSection}
              className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-100/80 dark:hover:bg-slate-800 sm:px-5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Coins className="h-4 w-4 text-[#0284C7] dark:text-sky-400" />
                <span className="font-display text-sm md:text-base font-bold text-slate-900 dark:text-slate-50">
                  สรุปผลตอบแทนที่รับรู้แล้ว (Realized Return)
                </span>
                {hasRealizedSummary && totalRealizedThb !== null ? (
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs md:text-sm font-semibold tabular-nums ${
                      totalRealizedThb >= 0
                        ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400'
                        : 'border-[#FECDD3] bg-[#FFF1F2] text-[#F43F5E] dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400'
                    }`}
                  >
                    รวม {formatThb(totalRealizedThb)}
                  </span>
                ) : (
                  <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-400">
                    ยังไม่มีข้อมูลในฐานข้อมูล
                  </span>
                )}
              </div>
              {showRealizedSection ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
              )}
            </button>

            {showRealizedSection && (
              <div className="border-t border-slate-200 p-4 dark:border-slate-700/80 sm:p-5">
                <div className="grid grid-cols-1 gap-3 tabular-nums sm:grid-cols-3">
                  <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-right dark:border-slate-700/80 dark:bg-slate-900/70">
                    <p className="text-left text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
                      เงินปันผลรับสุทธิ (NET DIVIDEND)
                    </p>
                    <p
                      className={`mt-1.5 font-display text-xl md:text-2xl font-bold ${
                        realizedDividendThb !== null
                          ? 'text-slate-900 dark:text-slate-50'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {hasRealizedSummary ? formatThb(realizedDividendThb) : '-'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-right dark:border-slate-700/80 dark:bg-slate-900/70">
                    <p className="text-left text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
                      เครดิตภาษีเงินปันผล (TAX CREDIT)
                    </p>
                    <p
                      className={`mt-1.5 font-display text-xl md:text-2xl font-bold ${
                        taxRefundThb !== null
                          ? 'text-slate-900 dark:text-slate-50'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {hasRealizedSummary ? formatThb(taxRefundThb) : '-'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-right dark:border-slate-700/80 dark:bg-slate-900/70">
                    <p className="text-left text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
                      กำไร/ขาดทุนจากการขาย (REALIZED CG)
                    </p>
                    <p className={`mt-1.5 font-display text-xl md:text-2xl font-bold ${realizedCgColor}`}>
                      {hasRealizedSummary ? formatThb(realizedCgThb) : '-'}
                    </p>
                  </div>
                </div>

                {hasRealizedSummary ? (
                  realizedUpdatedAt && (
                    <p className="mt-3 text-right text-xs md:text-sm text-slate-600 tabular-nums dark:text-slate-400">
                      อัปเดตล่าสุด: {formatDateTimeTH(realizedUpdatedAt)}
                    </p>
                  )
                ) : (
                  <div className="mt-3.5 flex items-start gap-2.5 rounded-lg border border-dashed border-slate-300 bg-white px-4 py-3 text-xs md:text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
                    <Inbox className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" />
                    <p>
                      ยังไม่มีตารางบันทึกเงินปันผลรับ, เครดิตภาษี และ Realized Capital Gain ในฐานข้อมูล
                      Supabase จึงแสดงผลเป็นค่าว่างตามจริง (Zero Mock Data)
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
