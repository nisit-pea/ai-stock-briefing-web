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
      ? 'text-slate-400 dark:text-slate-500'
      : unrealizedPnlThb >= 0
        ? 'text-[#10B981] dark:text-emerald-400'
        : 'text-[#F43F5E] dark:text-rose-400';
  const PnlIcon = unrealizedPnlThb !== null && unrealizedPnlThb < 0 ? TrendingDown : TrendingUp;

  return (
    <section aria-label="สรุปตัวชี้วัดหลัก" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {/* KPI 1: จำนวนหุ้นที่ติดตาม */}
      <div className="card-executive flex flex-col justify-between p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs md:text-sm font-semibold tracking-[0.02em] text-slate-600 dark:text-slate-400">
            จำนวนหุ้นที่ติดตาม
          </span>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-50 text-[#0284C7] dark:border-slate-700 dark:bg-slate-800/80 dark:text-sky-400">
            <Layers className="h-3.5 w-3.5" />
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="font-display text-xl md:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-50">
            {totalTracked}
          </span>
          <span className="text-xs md:text-sm font-medium text-slate-600 dark:text-slate-400">
            หลักทรัพย์
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs md:text-sm text-slate-600 tabular-nums dark:border-slate-800 dark:text-slate-400">
          <span>ครอบคลุม {uniqueMarkets} ตลาด</span>
          <span>กำลังแสดง {filteredStocks.length} ตัว</span>
        </div>
      </div>

      {/* KPI 2: ข่าวสำคัญวันนี้ / สัปดาห์นี้ */}
      <div className="card-executive flex flex-col justify-between p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs md:text-sm font-semibold tracking-[0.02em] text-slate-600 dark:text-slate-400">
            {briefingType === 'weekly' ? 'ข่าวสำคัญรายสัปดาห์' : 'ข่าวสำคัญวันนี้'}
          </span>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-50 text-[#0284C7] dark:border-slate-700 dark:bg-slate-800/80 dark:text-sky-400">
            <Newspaper className="h-3.5 w-3.5" />
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="font-display text-xl md:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-50">
            {materialNewsCount}
          </span>
          <span className="text-xs md:text-sm font-medium text-slate-600 dark:text-slate-400">
            หุ้นที่มีข่าวสำคัญ
          </span>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 text-xs md:text-sm tabular-nums dark:border-slate-800">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-semibold text-[#047857] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400">
            บวก {positiveCount}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#FECDD3] bg-[#FFF1F2] px-2.5 py-0.5 text-xs font-semibold text-[#BE123C] dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400">
            ลบ {negativeCount}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
            กลาง {neutralCount}
          </span>
        </div>
      </div>

      {/* KPI 3: มูลค่าพอร์ตรวม */}
      <button
        type="button"
        onClick={onOpenPortfolioDetail}
        disabled={!onOpenPortfolioDetail}
        className="card-executive group flex w-full cursor-pointer flex-col justify-between p-5 text-left transition-colors hover:border-[#0284C7] hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 disabled:cursor-default dark:hover:border-sky-400 dark:hover:bg-slate-800/80 dark:focus:ring-offset-[#090D16]"
      >
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-xs md:text-sm font-semibold tracking-[0.02em] text-slate-600 group-hover:text-[#0284C7] dark:text-slate-400 dark:group-hover:text-sky-400">
            มูลค่าพอร์ตรวม
          </span>
          <div className="flex items-center gap-1.5">
            {onOpenPortfolioDetail && (
              <span className="inline-flex items-center rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-2 py-0.5 text-xs font-semibold text-[#0284C7] transition-colors group-hover:bg-[#0284C7] group-hover:text-white dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300 dark:group-hover:bg-sky-500 dark:group-hover:text-white">
                ดูรายละเอียดพอร์ต ↗
              </span>
            )}
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-50 text-[#0284C7] transition-colors group-hover:border-[#BAE6FD] group-hover:bg-[#E0F2FE] dark:border-slate-700 dark:bg-slate-800/80 dark:text-sky-400 dark:group-hover:border-sky-500/50 dark:group-hover:bg-sky-500/20">
              <Briefcase className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>
        <div className="mt-3 w-full">
          <div
            className={`font-display truncate text-xl md:text-2xl lg:text-3xl font-bold tracking-tight tabular-nums ${
              totalMarketValueThb !== null
                ? 'text-slate-900 dark:text-slate-50'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {totalMarketValueThb !== null ? formatThb(totalMarketValueThb) : '-'}
          </div>
        </div>
        <div className="mt-3 w-full space-y-1 border-t border-slate-100 pt-2.5 text-xs md:text-sm text-slate-600 tabular-nums dark:border-slate-800 dark:text-slate-400">
          <div className="flex items-center justify-between gap-2">
            <span>เงินลงทุน (Cost):</span>
            <span
              className={
                summaryTotalCostThb !== null
                  ? 'font-semibold text-slate-800 dark:text-slate-200'
                  : 'font-medium text-slate-400 dark:text-slate-500'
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
                  ? 'font-semibold text-slate-800 dark:text-slate-200'
                  : 'font-medium text-slate-400 dark:text-slate-500'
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
        className="card-executive group flex w-full cursor-pointer flex-col justify-between p-5 text-left transition-colors hover:border-[#0284C7] hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 disabled:cursor-default dark:hover:border-sky-400 dark:hover:bg-slate-800/80 dark:focus:ring-offset-[#090D16]"
      >
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-xs md:text-sm font-semibold tracking-[0.02em] text-slate-600 group-hover:text-[#0284C7] dark:text-slate-400 dark:group-hover:text-sky-400">
            กำไร/ขาดทุนพอร์ต (Unrealized P&amp;L)
          </span>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-50 text-[#0284C7] transition-colors group-hover:border-[#BAE6FD] group-hover:bg-[#E0F2FE] dark:border-slate-700 dark:bg-slate-800/80 dark:text-sky-400 dark:group-hover:border-sky-500/50 dark:group-hover:bg-sky-500/20">
            <PnlIcon className="h-3.5 w-3.5" />
          </span>
        </div>
        <div className="mt-3 w-full">
          <div
            className={`font-display truncate text-xl md:text-2xl lg:text-3xl font-bold tracking-tight tabular-nums ${pnlColorClass}`}
          >
            {unrealizedPnlThb !== null ? formatSignedThb(unrealizedPnlThb) : '-'}
          </div>
        </div>
        <div className="mt-3 w-full border-t border-slate-100 pt-2.5 text-xs md:text-sm text-slate-600 tabular-nums dark:border-slate-800 dark:text-slate-400">
          {roiPct !== null || totalCostThb !== null ? (
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span>
                ROI{' '}
                <span
                  className={
                    roiPct === null
                      ? 'font-semibold text-slate-400 dark:text-slate-500'
                      : roiPct >= 0
                        ? 'font-semibold text-[#10B981] dark:text-emerald-400'
                        : 'font-semibold text-[#F43F5E] dark:text-rose-400'
                  }
                >
                  {roiPct !== null ? formatPercent(roiPct) : '-'}
                </span>
              </span>
              <span className="text-slate-300 dark:text-slate-600">•</span>
              <span>
                ทุน{' '}
                <span className="font-semibold text-slate-800 dark:text-slate-200">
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
