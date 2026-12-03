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
  formatCompactMarketCap,
} from '../utils/portfolioCalculations';
import { DeltaPill, MarketBadge } from './Badges';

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

function formatSignedPrice(value, currency) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-';
  const prefix = value > 0 ? '+' : value < 0 ? '-' : '';
  const cur = currency === 'UNKNOWN' ? '' : currency;
  return `${prefix}${formatPrice(Math.abs(value), cur)}`;
}

function formatThb(value) {
  const num = toFiniteNumber(value);
  if (num === null) return '-';
  const sign = num < 0 ? '-' : '';
  return `${sign}฿${formatNumber(Math.abs(num), 2)}`;
}

function SectorTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="flyout-executive min-w-[170px] p-2.5 text-xs">
      <p className="font-semibold text-[#0F172A]">{item.sector}</p>
      <div className="mt-1.5 space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#64748B]">มูลค่า</span>
          <span className="font-semibold text-[#0F172A]">
            {formatPrice(item.marketValue, currency === 'UNKNOWN' ? '' : currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#64748B]">สัดส่วน</span>
          <span className="font-semibold text-[#0284C7]">{formatNumber(item.weightPct, 2)}%</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#64748B]">จำนวนหุ้น</span>
          <span className="text-[#334155]">{item.count} ตัว</span>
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
    <div className="flyout-executive min-w-[175px] p-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-display font-bold text-[#0F172A]">{item.symbol}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            item.isOverweight
              ? 'bg-[#FFF1F2] text-[#BE123C]'
              : 'bg-[#ECFDF5] text-[#047857]'
          }`}
        >
          {item.isOverweight ? 'เกิน 10%' : 'ปกติ'}
        </span>
      </div>
      <div className="mt-1.5 space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#64748B]">น้ำหนักพอร์ต</span>
          <span
            className={`font-semibold ${
              item.isOverweight ? 'text-[#BE123C]' : 'text-[#0284C7]'
            }`}
          >
            {formatNumber(item.weightPct, 2)}%
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#64748B]">มูลค่าตลาด</span>
          <span className="font-semibold text-[#0F172A]">
            {formatPrice(item.marketValue, item.currency === 'UNKNOWN' ? '' : item.currency)}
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
    return <span className="text-[#94A3B8]">-</span>;
  }

  return (
    <div className="min-w-[136px] text-right tabular-nums">
      <div className="flex items-center justify-between gap-2 text-[10px] text-[#64748B]">
        <span className="text-[#C2410C]">
          {targetDownside !== null ? formatPrice(targetDownside, cur) : '-'}
        </span>
        <span className="text-[#047857]">
          {targetUpside !== null ? formatPrice(targetUpside, cur) : '-'}
        </span>
      </div>

      {positionPct !== null && (
        <div className="relative my-1.5 h-1.5 w-full rounded-full bg-[#E2E8F0]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#F97316] via-[#0284C7] to-[#10B981]"
            style={{ width: `${positionPct}%` }}
          />
          <span
            aria-hidden="true"
            className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-xs ${
              zone === 'above_upside'
                ? 'bg-[#10B981]'
                : zone === 'below_downside'
                  ? 'bg-[#F43F5E]'
                  : 'bg-[#0F172A]'
            }`}
            style={{ left: `${positionPct}%` }}
          />
        </div>
      )}

      <div className="text-[11px] font-semibold">
        {upsidePct !== null ? (
          <span className={upsidePct >= 0 ? 'text-[#047857]' : 'text-[#BE123C]'}>
            Upside {formatPercent(upsidePct)}
          </span>
        ) : (
          <span className="text-[#94A3B8]">-</span>
        )}
      </div>
    </div>
  );
}

export function PortfolioDetailModal({
  isOpen,
  stocks,
  portfolioSummary = null,
  onClose,
  onSelectStock,
}) {
  const [selectedCurrency, setSelectedCurrency] = useState(null);
  const [tableFilter, setTableFilter] = useState('all'); // 'all' | 'overweight' | 'profit' | 'loss'
  const [showClosed, setShowClosed] = useState(false);
  const [showRealizedSection, setShowRealizedSection] = useState(false);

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
    () => buildPortfolioAnalytics(stocks, { selectedCurrency }),
    [stocks, selectedCurrency]
  );

  const {
    totalHoldingCountAllCurrencies,
    availableCurrencies,
    activeCurrency,
    hasMultipleCurrencies,
    hasFxRates,
    currencySummaries,
    activeSummary,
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
      if (row.unrealizedPnl !== null && row.unrealizedPnl > 0) profit += 1;
      if (row.unrealizedPnl !== null && row.unrealizedPnl < 0) loss += 1;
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
      if (tableFilter === 'profit') return row.unrealizedPnl !== null && row.unrealizedPnl > 0;
      if (tableFilter === 'loss') return row.unrealizedPnl !== null && row.unrealizedPnl < 0;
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

  const otherCurrencySummaries = useMemo(
    () => currencySummaries.filter((c) => c.currency !== activeCurrency),
    [currencySummaries, activeCurrency]
  );

  if (!isOpen) return null;

  const displayCur = activeCurrency === 'UNKNOWN' ? '' : activeCurrency ?? '';
  const pnlTone =
    activeSummary.unrealizedPnl === null
      ? 'text-[#94A3B8]'
      : activeSummary.unrealizedPnl > 0
        ? 'text-[#047857]'
        : activeSummary.unrealizedPnl < 0
          ? 'text-[#BE123C]'
          : 'text-[#0F172A]';

  const barChartHeight = Math.max(220, weightBarData.length * 32 + 32);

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
      ? 'text-[#94A3B8]'
      : realizedCgThb > 0
        ? 'text-[#10B981]'
        : realizedCgThb < 0
          ? 'text-[#F43F5E]'
          : 'text-[#0F172A]';
  const totalRealizedColor =
    totalRealizedThb === null
      ? 'text-[#94A3B8]'
      : totalRealizedThb >= 0
        ? 'text-[#10B981]'
        : 'text-[#F43F5E]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="portfolio-detail-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/25 p-2.5 backdrop-blur-[4px] sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-executive flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden bg-[#F8F9FF]"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#BAE6FD] bg-[#E0F2FE] text-[#0284C7]">
                <Briefcase className="h-4 w-4" />
              </span>
              <h2
                id="portfolio-detail-modal-title"
                className="font-display text-lg font-bold tracking-tight text-[#0F172A] sm:text-xl"
              >
                Portfolio Detail
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#0369A1] tabular-nums">
                Holding {totalHoldingCountAllCurrencies} หลักทรัพย์
              </span>
              {activeSummary.overweightCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#FECDD3] bg-[#FFF1F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#BE123C] tabular-nums">
                  <AlertTriangle className="h-3 w-3" />
                  เกินเกณฑ์ 10% ({activeSummary.overweightCount})
                </span>
              )}
            </div>

            {hasMultipleCurrencies && !hasFxRates && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B]">
                  <Info className="h-3.5 w-3.5 text-[#0284C7]" />
                  <span>แสดงแยกตามสกุลเงิน (ยังไม่มีตารางอัตราแลกเปลี่ยน FX ในฐานข้อมูล):</span>
                </span>
                <div role="group" aria-label="เลือกสกุลเงินพอร์ต" className="inline-flex flex-wrap gap-1">
                  {availableCurrencies.map((cur) => {
                    const active = cur === activeCurrency;
                    return (
                      <button
                        key={cur}
                        type="button"
                        onClick={() => setSelectedCurrency(cur)}
                        className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'border-[#0284C7] bg-[#0284C7] text-white'
                            : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A]'
                        }`}
                      >
                        {cur}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="cursor-pointer rounded p-1.5 text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto bg-[#F8F9FF] p-4 sm:p-6">
          {/* Zone 1: Executive KPI Strip (4 Cards) */}
          <section
            aria-label="สรุปภาพรวมพอร์ต"
            className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
          >
            {/* Card 1: Total Cost + Cash */}
            <div className="card-executive flex flex-col justify-between bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                  เงินลงทุนรวม (Total Cost)
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded border border-[#E2E8F0] bg-[#F8FAFC] text-[#0284C7]">
                  <Wallet className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-2.5 text-right font-display text-2xl font-semibold tracking-tight text-[#0F172A] tabular-nums">
                {activeSummary.totalCost !== null
                  ? formatPrice(activeSummary.totalCost, displayCur)
                  : '-'}
              </div>
              <div className="mt-2.5 flex items-center justify-between border-t border-[#F1F5F9] pt-2 text-[11px] text-[#64748B] tabular-nums">
                <span>เงินสดคงเหลือ</span>
                <span className="font-medium text-[#94A3B8]">- (ไม่มีข้อมูลใน DB)</span>
              </div>
            </div>

            {/* Card 2: Total Market Value */}
            <div className="card-executive flex flex-col justify-between bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                  มูลค่าพอร์ตปัจจุบัน
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded border border-[#E2E8F0] bg-[#F8FAFC] text-[#0284C7]">
                  <Briefcase className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-2.5 text-right font-display text-2xl font-semibold tracking-tight text-[#0F172A] tabular-nums">
                {activeSummary.totalMarketValue !== null
                  ? formatPrice(activeSummary.totalMarketValue, displayCur)
                  : '-'}
              </div>
              <div className="mt-2.5 border-t border-[#F1F5F9] pt-2 text-[11px] text-[#64748B] tabular-nums">
                {otherCurrencySummaries.length > 0 ? (
                  <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-0.5">
                    <span className="text-[#94A3B8]">สกุลอื่น:</span>
                    {otherCurrencySummaries.map((c) => (
                      <span key={c.currency} className="font-medium text-[#475569]">
                        {c.totalMarketValue !== null
                          ? formatPrice(c.totalMarketValue, c.currency === 'UNKNOWN' ? '' : c.currency)
                          : '-'}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <span>หลักทรัพย์ที่ถือครอง</span>
                    <span className="font-semibold text-[#0F172A]">
                      {activeSummary.holdingCount} ตัว ({activeCurrency ?? '-'})
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Card 3: Unrealized P&L + ROI % */}
            <div className="card-executive flex flex-col justify-between bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                  กำไร/ขาดทุนที่ยังไม่รับรู้
                </span>
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded border ${
                    activeSummary.unrealizedPnl !== null && activeSummary.unrealizedPnl < 0
                      ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#F43F5E]'
                      : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981]'
                  }`}
                >
                  {activeSummary.unrealizedPnl !== null && activeSummary.unrealizedPnl < 0 ? (
                    <TrendingDown className="h-3.5 w-3.5" />
                  ) : (
                    <TrendingUp className="h-3.5 w-3.5" />
                  )}
                </span>
              </div>
              <div
                className={`mt-2.5 text-right font-display text-2xl font-semibold tracking-tight tabular-nums ${pnlTone}`}
              >
                {formatSignedPrice(activeSummary.unrealizedPnl, activeCurrency)}
              </div>
              <div className="mt-2.5 flex items-center justify-between border-t border-[#F1F5F9] pt-2 text-[11px] text-[#64748B]">
                <span>ROI %</span>
                <DeltaPill valuePct={activeSummary.roiPct} size="sm" />
              </div>
            </div>

            {/* Card 4: Total Realized Return */}
            <div className="card-executive flex flex-col justify-between bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                  ผลตอบแทนที่รับรู้แล้ว
                </span>
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded border ${
                    hasRealizedSummary && totalRealizedThb !== null
                      ? totalRealizedThb >= 0
                        ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981]'
                        : 'border-[#FECDD3] bg-[#FFF1F2] text-[#F43F5E]'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                  }`}
                >
                  <Coins className="h-3.5 w-3.5" />
                </span>
              </div>
              <div
                className={`mt-2.5 text-right font-display text-2xl font-semibold tracking-tight tabular-nums ${totalRealizedColor}`}
              >
                {hasRealizedSummary ? formatThb(totalRealizedThb) : '-'}
              </div>
              <div className="mt-2.5 border-t border-[#F1F5F9] pt-2 text-[11px] text-[#64748B]">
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
            <div className="card-executive bg-white p-5">
              <div className="mb-3 flex items-center justify-between border-b border-[#F1F5F9] pb-2.5">
                <div className="flex items-center gap-2">
                  <PieChartIcon className="h-4 w-4 text-[#0284C7]" />
                  <h3 className="font-display text-sm font-bold text-[#0F172A]">
                    สัดส่วนตามกลุ่มอุตสาหกรรม (Sector Allocation)
                  </h3>
                </div>
                {activeCurrency && (
                  <span className="rounded bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#475569]">
                    {activeCurrency}
                  </span>
                )}
              </div>

              {sectorAllocation.length === 0 ? (
                <div className="flex h-56 flex-col items-center justify-center rounded-lg border border-dashed border-[#E2E8F0] bg-[#F8FAFC] text-center">
                  <Inbox className="mb-2 h-6 w-6 text-[#94A3B8]" />
                  <p className="text-xs font-medium text-[#64748B]">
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
                          dataKey="marketValue"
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
                              stroke="#FFFFFF"
                              strokeWidth={1.5}
                            />
                          ))}
                        </Pie>
                        <Tooltip content={<SectorTooltip currency={activeCurrency} />} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Structured Sector Legend */}
                  <ul className="max-h-56 space-y-2 overflow-y-auto pr-1 text-xs sm:col-span-6">
                    {sectorAllocation.map((entry, idx) => (
                      <li
                        key={entry.sector}
                        className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-1.5 last:border-b-0"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: SECTOR_COLORS[idx % SECTOR_COLORS.length] }}
                          />
                          <span className="truncate font-medium text-[#334155]">
                            {entry.sector}
                          </span>
                          <span className="shrink-0 text-[10px] text-[#94A3B8]">
                            ({entry.count})
                          </span>
                        </div>
                        <span className="shrink-0 font-semibold text-[#0F172A] tabular-nums">
                          {formatNumber(entry.weightPct, 2)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Right: Horizontal Bar Chart for Ticker Weight % with 10% Concentration Line */}
            <div className="card-executive bg-white p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2.5">
                <div className="flex items-center gap-2">
                  <BarChart2 className="h-4 w-4 text-[#0284C7]" />
                  <h3 className="font-display text-sm font-bold text-[#0F172A]">
                    น้ำหนักพอร์ตรายหลักทรัพย์ (% Weight)
                  </h3>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[#64748B]">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-xs bg-[#0284C7]" />
                    ปกติ
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-xs bg-[#F43F5E]" />
                    เกิน 10%
                  </span>
                </div>
              </div>

              {weightBarData.length === 0 ? (
                <div className="flex h-56 flex-col items-center justify-center rounded-lg border border-dashed border-[#E2E8F0] bg-[#F8FAFC] text-center">
                  <Inbox className="mb-2 h-6 w-6 text-[#94A3B8]" />
                  <p className="text-xs font-medium text-[#64748B]">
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
                        margin={{ top: 18, right: 20, left: 6, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" horizontal={false} />
                        <XAxis
                          type="number"
                          domain={[0, maxWeightX]}
                          tickFormatter={(v) => `${v}%`}
                          tick={{ fill: '#64748B', fontSize: 11 }}
                          axisLine={{ stroke: '#E2E8F0' }}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="symbol"
                          width={70}
                          tick={{ fill: '#0F172A', fontSize: 11, fontWeight: 600 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          content={<WeightTooltip />}
                          cursor={{ fill: 'rgba(2, 132, 199, 0.06)' }}
                        />
                        <ReferenceLine
                          x={CONCENTRATION_THRESHOLD_PCT}
                          stroke="#F43F5E"
                          strokeDasharray="4 4"
                          strokeWidth={1.5}
                          label={{
                            value: `เกณฑ์ ${CONCENTRATION_THRESHOLD_PCT}%`,
                            position: 'top',
                            fill: '#BE123C',
                            fontSize: 10,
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
                              fill={entry.isOverweight ? '#F43F5E' : '#0284C7'}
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

          {/* Zone 3: Holdings & Valuation Table */}
          <section
            aria-label="ตารางพอร์ตรายหลักทรัพย์"
            className="card-executive overflow-hidden bg-white"
          >
            {/* Sub-filter Header */}
            <div className="flex flex-col gap-3 border-b border-[#E2E8F0] px-5 py-3.5 lg:flex-row lg:items-center lg:justify-between">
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
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors tabular-nums ${
                        active
                          ? 'border-[#0284C7] bg-[#0284C7] text-white'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A]'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                          active ? 'bg-white/20 text-white' : 'bg-[#E2E8F0] text-[#475569]'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <label className="inline-flex cursor-pointer select-none items-center gap-2 text-xs font-medium text-[#334155]">
                <input
                  type="checkbox"
                  checked={showClosed}
                  onChange={(e) => setShowClosed(e.target.checked)}
                  className="h-3.5 w-3.5 cursor-pointer rounded border-[#CBD5E1] accent-[#0284C7]"
                />
                <span>แสดงหุ้นที่ปิดสถานะแล้ว (Closed)</span>
                <span className="rounded-full bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-semibold text-[#64748B] tabular-nums">
                  {closedRows.length}
                </span>
              </label>
            </div>

            {displayedRows.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                <Inbox className="mb-2 h-7 w-7 text-[#94A3B8]" />
                <p className="text-sm font-semibold text-[#334155]">
                  ไม่พบรายการหลักทรัพย์ตามตัวกรองที่เลือก
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  ลองสลับตัวกรองด้านบนหรือตรวจสอบข้อมูล `holding_amount` ในฐานข้อมูล
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1060px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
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
                  <tbody className="divide-y divide-[#F1F5F9] text-xs">
                    {displayedRows.map((row) => {
                      const rowCur = row.displayCurrency === 'UNKNOWN' ? '' : row.displayCurrency;
                      const pnlColor =
                        row.unrealizedPnl === null
                          ? 'text-[#94A3B8]'
                          : row.unrealizedPnl > 0
                            ? 'text-[#047857]'
                            : row.unrealizedPnl < 0
                              ? 'text-[#BE123C]'
                              : 'text-[#475569]';

                      return (
                        <tr
                          key={`${row.isClosed ? 'closed' : 'hold'}-${row.id ?? row.symbol}`}
                          onClick={() => onSelectStock?.(row.stock)}
                          title="คลิกเพื่อเลือกหุ้นนี้และเปิดดู AI Briefing"
                          className={`cursor-pointer transition-colors hover:bg-[#F0F9FF]/70 ${
                            row.isClosed ? 'bg-[#F8FAFC]/70 opacity-80' : 'bg-white'
                          }`}
                        >
                          {/* 1. Symbol / Market / DR */}
                          <td className="px-4 py-3 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-display text-sm font-bold text-[#0F172A]">
                                {row.symbol}
                              </span>
                              <MarketBadge market={row.market} />
                              {row.isDr && (
                                <span className="inline-flex items-center rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-1.5 py-0.5 text-[10px] font-semibold text-[#0369A1]">
                                  DR
                                </span>
                              )}
                              {row.isClosed && (
                                <span className="inline-flex items-center rounded-full border border-[#CBD5E1] bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-semibold text-[#64748B]">
                                  Closed
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 max-w-[180px] truncate text-[11px] text-[#64748B]">
                              {row.companyName}
                            </p>
                          </td>

                          {/* 2. Holding Amount */}
                          <td className="px-3 py-3 text-right align-top font-medium text-[#0F172A] tabular-nums">
                            {row.holdingAmount !== null
                              ? formatNumber(
                                  row.holdingAmount,
                                  Number.isInteger(row.holdingAmount) ? 0 : 2
                                )
                              : '-'}
                          </td>

                          {/* 3. Avg Cost / Total Cost */}
                          <td className="px-3 py-3 text-right align-top tabular-nums">
                            <div className="font-medium text-[#0F172A]">
                              {row.avgCost !== null ? formatPrice(row.avgCost, rowCur) : '-'}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#64748B]">
                              {row.totalCost !== null ? formatPrice(row.totalCost, rowCur) : '-'}
                            </div>
                          </td>

                          {/* 4. Latest Close + 1D % */}
                          <td className="px-3 py-3 text-right align-top tabular-nums">
                            <div className="font-semibold text-[#0F172A]">
                              {row.latestClose !== null ? formatPrice(row.latestClose, rowCur) : '-'}
                            </div>
                            <div className="mt-1 flex justify-end">
                              <DeltaPill valuePct={row.change1dPct} size="sm" />
                            </div>
                          </td>

                          {/* 5. Market Value */}
                          <td className="px-3 py-3 text-right align-top font-semibold text-[#0F172A] tabular-nums">
                            {row.marketValue !== null ? formatPrice(row.marketValue, rowCur) : '-'}
                          </td>

                          {/* 6. Unrealized P&L + ROI % */}
                          <td className="px-3 py-3 text-right align-top tabular-nums">
                            <div className={`font-semibold ${pnlColor}`}>
                              {formatSignedPrice(row.unrealizedPnl, row.displayCurrency)}
                            </div>
                            <div className={`mt-0.5 text-[11px] font-semibold ${pnlColor}`}>
                              {row.roiPct !== null ? formatPercent(row.roiPct) : '-'}
                            </div>
                          </td>

                          {/* 7. Weight % & Concentration Status */}
                          <td className="px-3 py-3 text-right align-top tabular-nums">
                            {row.isClosed ? (
                              <span className="inline-flex rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">
                                ปิดสถานะ
                              </span>
                            ) : (
                              <>
                                <div className="font-semibold text-[#0F172A]">
                                  {row.weightPct !== null
                                    ? `${formatNumber(row.weightPct, 2)}%`
                                    : '-'}
                                </div>
                                {row.weightPct !== null && (
                                  <div className="mt-1 flex justify-end">
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                        row.isOverweight
                                          ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]'
                                          : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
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
                          <td className="px-3 py-3 text-right align-top">
                            <TargetRangeCell
                              targetRange={row.targetRange}
                              currency={row.displayCurrency}
                            />
                          </td>

                          {/* 9. Valuation */}
                          <td className="px-4 py-3 text-right align-top tabular-nums">
                            <div className="space-y-0.5 text-[11px]">
                              <div className="text-[#475569]">
                                <span className="text-[#94A3B8]">P/E: </span>
                                <span className="font-semibold text-[#0F172A]">
                                  {row.peRatio !== null ? `${formatNumber(row.peRatio, 2)}x` : '-'}
                                </span>
                                <span className="mx-1 text-[#CBD5E1]">|</span>
                                <span className="text-[#94A3B8]">Div: </span>
                                <span className="font-semibold text-[#0F172A]">
                                  {row.dividendYield !== null
                                    ? `${formatNumber(row.dividendYield, 2)}%`
                                    : '-'}
                                </span>
                              </div>
                              <div className="text-[#475569]">
                                <span className="text-[#94A3B8]">MCap: </span>
                                <span className="font-medium text-[#0F172A]">
                                  {formatCompactMarketCap(row.marketCap, row.valuationCurrency)}
                                </span>
                              </div>
                              {row.isUnderlyingValuation && (
                                <div>
                                  <span className="inline-flex rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-1.5 py-0.2 text-[10px] font-semibold text-[#0369A1]">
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
            )}

            <div className="border-t border-[#F1F5F9] bg-[#F8FAFC] px-5 py-2.5 text-[11px] text-[#64748B]">
              คลิกที่แถวหลักทรัพย์เพื่อเลือกหุ้นตัวนั้นและเปิดอ่าน AI Briefing ทันที
            </div>
          </section>

          {/* Zone 4: Collapsible Realized Return Summary */}
          <section
            aria-label="สรุปผลตอบแทนที่รับรู้แล้ว"
            className="card-executive overflow-hidden bg-white"
          >
            <button
              type="button"
              onClick={() => setShowRealizedSection((prev) => !prev)}
              aria-expanded={showRealizedSection}
              className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-[#F8FAFC]"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Coins className="h-4 w-4 text-[#0284C7]" />
                <span className="font-display text-sm font-bold text-[#0F172A]">
                  สรุปผลตอบแทนที่รับรู้แล้ว (Realized Return)
                </span>
                {hasRealizedSummary && totalRealizedThb !== null ? (
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                      totalRealizedThb >= 0
                        ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981]'
                        : 'border-[#FECDD3] bg-[#FFF1F2] text-[#F43F5E]'
                    }`}
                  >
                    รวม {formatThb(totalRealizedThb)}
                  </span>
                ) : (
                  <span className="rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">
                    ยังไม่มีข้อมูลในฐานข้อมูล
                  </span>
                )}
              </div>
              {showRealizedSection ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-[#64748B]" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-[#64748B]" />
              )}
            </button>

            {showRealizedSection && (
              <div className="border-t border-[#E2E8F0] p-5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 tabular-nums">
                  <div className="rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] px-4 py-3 text-right">
                    <p className="text-left text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      เงินปันผลรับสุทธิ (Net Dividend)
                    </p>
                    <p
                      className={`mt-1 text-base font-semibold ${
                        realizedDividendThb !== null ? 'text-[#0F172A]' : 'text-[#94A3B8]'
                      }`}
                    >
                      {hasRealizedSummary ? formatThb(realizedDividendThb) : '-'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] px-4 py-3 text-right">
                    <p className="text-left text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      เครดิตภาษีเงินปันผล (Tax Credit)
                    </p>
                    <p
                      className={`mt-1 text-base font-semibold ${
                        taxRefundThb !== null ? 'text-[#0F172A]' : 'text-[#94A3B8]'
                      }`}
                    >
                      {hasRealizedSummary ? formatThb(taxRefundThb) : '-'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] px-4 py-3 text-right">
                    <p className="text-left text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      กำไร/ขาดทุนจากการขาย (Realized CG)
                    </p>
                    <p className={`mt-1 text-base font-semibold ${realizedCgColor}`}>
                      {hasRealizedSummary ? formatThb(realizedCgThb) : '-'}
                    </p>
                  </div>
                </div>

                {hasRealizedSummary ? (
                  realizedUpdatedAt && (
                    <p className="mt-3 text-right text-[11px] text-[#64748B] tabular-nums">
                      อัปเดตล่าสุด: {formatDateTimeTH(realizedUpdatedAt)}
                    </p>
                  )
                ) : (
                  <div className="mt-3.5 flex items-start gap-2.5 rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-3 text-xs text-[#64748B]">
                    <Inbox className="mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8]" />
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
