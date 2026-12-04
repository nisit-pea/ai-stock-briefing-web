import { useMemo } from 'react';
import { Briefcase, Layers, Newspaper, TrendingDown, TrendingUp } from 'lucide-react';
import {
  formatNumber,
  formatPercent,
  getSentimentMeta,
  toFiniteNumber,
} from '../lib/formatters';
import { buildPortfolioAnalytics } from '../utils/portfolioCalculations';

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

export function KpiRow({
  stocks,
  filteredStocks,
  briefingType,
  portfolioTotalsByCurrency,
  portfolioSummary = null,
  onOpenPortfolioDetail,
}) {
  const totalTracked = stocks.length;
  const uniqueMarkets = new Set(
    stocks.map((s) => String(s?.market ?? '').trim()).filter(Boolean)
  ).size;

  const materialNewsStocks = stocks.filter((s) => s?.hasMaterialNews);
  const materialNewsCount = materialNewsStocks.length;

  let positiveCount = 0;
  let negativeCount = 0;
  let neutralCount = 0;
  for (const s of materialNewsStocks) {
    const key = getSentimentMeta(s?.briefing?.sentiment).key;
    if (key === 'positive') positiveCount += 1;
    else if (key === 'negative') negativeCount += 1;
    else neutralCount += 1;
  }

  const portfolioAnalytics = useMemo(
    () => buildPortfolioAnalytics(stocks, { portfolioSummary }),
    [stocks, portfolioSummary]
  );

  const hasMissingFx = (portfolioAnalytics?.missingFxCurrencies?.length ?? 0) > 0;
  const totalMarketValueThb = hasMissingFx
    ? null
    : toFiniteNumber(portfolioAnalytics?.summary?.totalMarketValueThb);
  const summaryTotalCostThb = toFiniteNumber(portfolioSummary?.total_cost_thb);
  const summaryTotalCashThb = toFiniteNumber(portfolioSummary?.total_cash_thb);
  const unrealizedPnlThb = hasMissingFx
    ? null
    : toFiniteNumber(portfolioAnalytics?.summary?.totalUnrealizedPnlThb);
  const roiPct = hasMissingFx ? null : toFiniteNumber(portfolioAnalytics?.summary?.totalRoiPct);
  const totalCostThb = toFiniteNumber(portfolioAnalytics?.summary?.totalCostThb);

  const pnlColorClass =
    unrealizedPnlThb === null
      ? 'text-[#94A3B8]'
      : unrealizedPnlThb >= 0
        ? 'text-[#10B981]'
        : 'text-[#F43F5E]';
  const PnlIcon = unrealizedPnlThb !== null && unrealizedPnlThb < 0 ? TrendingDown : TrendingUp;

  return (
    <section aria-label="สรุปตัวชี้วัดหลัก" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {/* KPI 1: จำนวนหุ้นที่ติดตาม */}
      <div className="card-executive flex flex-col justify-between p-5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B] dark:text-[#94A3B8]">
            จำนวนหุ้นที่ติดตาม
          </span>
          <span className="flex h-7 w-7 items-center justify-center rounded border border-[#E2E8F0] bg-[#F8FAFC] text-[#0284C7] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#38BDF8]">
            <Layers className="h-3.5 w-3.5" />
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="font-display text-[28px] font-semibold leading-8 tracking-tight text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
            {totalTracked}
          </span>
          <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">หลักทรัพย์</span>
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-2.5 text-[11px] text-[#64748B] tabular-nums dark:border-[#1E293B] dark:text-[#94A3B8]">
          <span>ครอบคลุม {uniqueMarkets} ตลาด</span>
          <span>กำลังแสดง {filteredStocks.length} ตัว</span>
        </div>
      </div>

      {/* KPI 2: ข่าวสำคัญวันนี้ / สัปดาห์นี้ */}
      <div className="card-executive flex flex-col justify-between p-5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B] dark:text-[#94A3B8]">
            {briefingType === 'weekly' ? 'ข่าวสำคัญรายสัปดาห์' : 'ข่าวสำคัญวันนี้'}
          </span>
          <span className="flex h-7 w-7 items-center justify-center rounded border border-[#E2E8F0] bg-[#F8FAFC] text-[#0284C7] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#38BDF8]">
            <Newspaper className="h-3.5 w-3.5" />
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="font-display text-[28px] font-semibold leading-8 tracking-tight text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
            {materialNewsCount}
          </span>
          <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">หุ้นที่มีข่าวสำคัญ</span>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#F1F5F9] pt-2.5 text-[11px] tabular-nums dark:border-[#1E293B]">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 font-semibold text-[#047857] dark:border-[#10B981]/35 dark:bg-[#10B981]/15 dark:text-[#34D399]">
            บวก {positiveCount}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#FECDD3] bg-[#FFF1F2] px-2 py-0.5 font-semibold text-[#BE123C] dark:border-[#F43F5E]/35 dark:bg-[#F43F5E]/15 dark:text-[#FB7185]">
            ลบ {negativeCount}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2 py-0.5 font-semibold text-[#475569] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]">
            กลาง {neutralCount}
          </span>
        </div>
      </div>

      {/* KPI 3: มูลค่าพอร์ตรวม */}
      <button
        type="button"
        onClick={onOpenPortfolioDetail}
        disabled={!onOpenPortfolioDetail}
        className="card-executive group flex w-full cursor-pointer flex-col justify-between p-5 text-left transition-colors hover:border-[#0284C7] hover:bg-[#F8FAFC]/60 focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 disabled:cursor-default dark:hover:border-[#38BDF8] dark:hover:bg-[#1E293B]/60 dark:focus:ring-offset-[#0B1120]"
      >
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B] group-hover:text-[#0284C7] dark:text-[#94A3B8] dark:group-hover:text-[#38BDF8]">
            มูลค่าพอร์ตรวม
          </span>
          <div className="flex items-center gap-1.5">
            {onOpenPortfolioDetail && (
              <span className="inline-flex items-center rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-2 py-0.5 text-[10px] font-semibold text-[#0284C7] transition-colors group-hover:bg-[#0284C7] group-hover:text-white dark:border-[#0284C7]/40 dark:bg-[#0284C7]/20 dark:text-[#38BDF8] dark:group-hover:bg-[#0284C7] dark:group-hover:text-white">
                ดูรายละเอียดพอร์ต ↗
              </span>
            )}
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[#E2E8F0] bg-[#F8FAFC] text-[#0284C7] transition-colors group-hover:border-[#BAE6FD] group-hover:bg-[#E0F2FE] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#38BDF8] dark:group-hover:border-[#0284C7]/50 dark:group-hover:bg-[#0284C7]/20">
              <Briefcase className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>
        <div className="mt-3 w-full">
          <div
            className={`font-display truncate text-[26px] font-semibold leading-8 tracking-tight tabular-nums ${
              totalMarketValueThb !== null
                ? 'text-[#0F172A] dark:text-[#F8FAFC]'
                : 'text-[#94A3B8] dark:text-[#64748B]'
            }`}
          >
            {totalMarketValueThb !== null ? formatThb(totalMarketValueThb) : '-'}
          </div>
        </div>
        <div className="mt-3 w-full space-y-1 border-t border-[#F1F5F9] pt-2.5 text-[11px] text-[#64748B] tabular-nums dark:border-[#1E293B] dark:text-[#94A3B8]">
          <div className="flex items-center justify-between gap-2">
            <span>เงินลงทุน (Cost):</span>
            <span
              className={
                summaryTotalCostThb !== null
                  ? 'font-medium text-[#334155] dark:text-[#CBD5E1]'
                  : 'font-medium text-[#94A3B8] dark:text-[#64748B]'
              }
            >
              {summaryTotalCostThb !== null ? formatThb(summaryTotalCostThb) : '-'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>เงินสด (Cash):</span>
            <span
              className={
                summaryTotalCashThb !== null
                  ? 'font-medium text-[#334155] dark:text-[#CBD5E1]'
                  : 'font-medium text-[#94A3B8] dark:text-[#64748B]'
              }
            >
              {summaryTotalCashThb !== null ? formatThb(summaryTotalCashThb) : '-'}
            </span>
          </div>
        </div>
      </button>

      {/* KPI 4: กำไร/ขาดทุนพอร์ต (Unrealized P&L) */}
      <button
        type="button"
        onClick={onOpenPortfolioDetail}
        disabled={!onOpenPortfolioDetail}
        className="card-executive group flex w-full cursor-pointer flex-col justify-between p-5 text-left transition-colors hover:border-[#0284C7] hover:bg-[#F8FAFC]/60 focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 disabled:cursor-default dark:hover:border-[#38BDF8] dark:hover:bg-[#1E293B]/60 dark:focus:ring-offset-[#0B1120]"
      >
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B] group-hover:text-[#0284C7] dark:text-[#94A3B8] dark:group-hover:text-[#38BDF8]">
            กำไร/ขาดทุนพอร์ต (Unrealized P&L)
          </span>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[#E2E8F0] bg-[#F8FAFC] text-[#0284C7] transition-colors group-hover:border-[#BAE6FD] group-hover:bg-[#E0F2FE] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#38BDF8] dark:group-hover:border-[#0284C7]/50 dark:group-hover:bg-[#0284C7]/20">
            <PnlIcon className="h-3.5 w-3.5" />
          </span>
        </div>
        <div className="mt-3 w-full">
          <div
            className={`font-display truncate text-[26px] font-semibold leading-8 tracking-tight tabular-nums ${pnlColorClass}`}
          >
            {unrealizedPnlThb !== null ? formatSignedThb(unrealizedPnlThb) : '-'}
          </div>
        </div>
        <div className="mt-3 w-full border-t border-[#F1F5F9] pt-2.5 text-[11px] text-[#64748B] tabular-nums dark:border-[#1E293B] dark:text-[#94A3B8]">
          {roiPct !== null || totalCostThb !== null ? (
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span>
                ROI{' '}
                <span
                  className={
                    roiPct === null
                      ? 'font-semibold text-[#94A3B8] dark:text-[#64748B]'
                      : roiPct >= 0
                        ? 'font-semibold text-[#10B981]'
                        : 'font-semibold text-[#F43F5E]'
                  }
                >
                  {roiPct !== null ? formatPercent(roiPct) : '-'}
                </span>
              </span>
              <span className="text-[#CBD5E1] dark:text-[#475569]">•</span>
              <span>
                ทุน{' '}
                <span className="font-medium text-[#475569] dark:text-[#CBD5E1]">
                  {totalCostThb !== null ? formatThb(totalCostThb) : '-'}
                </span>
              </span>
            </div>
          ) : (
            <span>-</span>
          )}
        </div>
      </button>
    </section>
  );
}
