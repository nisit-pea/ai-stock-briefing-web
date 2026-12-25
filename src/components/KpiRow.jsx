import { useMemo } from 'react';
import {
  ArrowUpRight,
  Coins,
  Layers,
  Newspaper,
  Plus,
  ReceiptText,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  formatDateTimeTH,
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
  onOpenAddTransaction,
  onOpenUpdateCash,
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
  const realizedDividendThb = toFiniteNumber(portfolioSummary?.realized_dividend_thb);
  const taxRefundThb = toFiniteNumber(portfolioSummary?.tax_refund_thb);
  const realizedCgThb = toFiniteNumber(portfolioSummary?.realized_cg_thb);
  const totalRealizedThb = toFiniteNumber(portfolioSummary?.total_realized_thb);
  const unrealizedPnlThb = hasMissingFx
    ? null
    : toFiniteNumber(portfolioAnalytics?.summary?.totalUnrealizedPnlThb);
  const roiPct = hasMissingFx ? null : toFiniteNumber(portfolioAnalytics?.summary?.totalRoiPct);
  const totalCostThb = summaryTotalCostThb ?? toFiniteNumber(portfolioAnalytics?.summary?.totalCostThb);

  const isPnlPositive = unrealizedPnlThb !== null && unrealizedPnlThb >= 0;
  const PnlIcon = unrealizedPnlThb !== null && unrealizedPnlThb < 0 ? TrendingDown : TrendingUp;

  const latestUpdatedAt = useMemo(() => {
    const candidates = [];
    if (portfolioSummary?.updated_at) {
      candidates.push(portfolioSummary.updated_at);
    }
    for (const s of stocks) {
      if (s?.updated_at) candidates.push(s.updated_at);
    }
    let bestIso = null;
    let bestMs = -Infinity;
    for (const raw of candidates) {
      const ms = Date.parse(raw);
      if (Number.isFinite(ms) && ms > bestMs) {
        bestMs = ms;
        bestIso = raw;
      }
    }
    return bestIso;
  }, [portfolioSummary?.updated_at, stocks]);

  const heroSubMetrics = [
    {
      label: 'เงินสดพอร์ตหุ้น (Cash)',
      value: summaryTotalCashThb !== null ? formatThb(summaryTotalCashThb) : '-',
      icon: Wallet,
      valueTone: 'text-white',
    },
    {
      label: 'ปันผลสะสม (Dividends)',
      value: realizedDividendThb !== null ? formatThb(realizedDividendThb) : '-',
      icon: Coins,
      valueTone: 'text-[#6EE7B7]',
    },
    {
      label: 'เครดิต / คืนภาษี',
      value: taxRefundThb !== null ? formatThb(taxRefundThb) : '-',
      icon: ReceiptText,
      valueTone: 'text-[#FDE68A]',
    },
    {
      label: 'Realized P&L สะสม',
      value:
        totalRealizedThb !== null
          ? formatSignedThb(totalRealizedThb)
          : realizedCgThb !== null
            ? formatSignedThb(realizedCgThb)
            : '-',
      icon: TrendingUp,
      valueTone:
        (totalRealizedThb ?? realizedCgThb ?? 0) >= 0 ? 'text-[#6EE7B7]' : 'text-[#FDA4AF]',
    },
  ];

  return (
    <section aria-label="สรุปพอร์ตหุ้นและตัวชี้วัดหลัก" className="space-y-4">
      {/* Cobalt Minimal Hero Summary Card */}
      <div
        className="relative overflow-hidden rounded-[32px] border border-white/15 p-6 text-white sm:p-8"
        style={{
          background: 'linear-gradient(135deg, #0A1317 0%, #072959 52%, #0064E0 100%)',
        }}
      >
        <div className="relative z-10 flex flex-col gap-6">
          {/* Top Row: Portfolio Headline + Dual-CTA Pill Buttons */}
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide text-white/90">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#3FB950]" />
                  <span>STOCK PORTFOLIO SUMMARY</span>
                </span>
                {Array.isArray(portfolioTotalsByCurrency) && portfolioTotalsByCurrency.length > 0 && (
                  <span className="text-xs font-medium text-white/70 tabular-nums">
                    {portfolioTotalsByCurrency.length} สกุลเงิน
                  </span>
                )}
                {latestUpdatedAt && (
                  <span className="text-xs font-medium text-white/75 tabular-nums">
                    • อัปเดตล่าสุด {formatDateTimeTH(latestUpdatedAt)} น.
                  </span>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-2">
                <div className="font-display text-3xl font-bold tracking-tight text-white tabular-nums sm:text-4xl lg:text-5xl">
                  {totalMarketValueThb !== null ? formatThb(totalMarketValueThb) : '-'}
                </div>

                {unrealizedPnlThb !== null && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs sm:text-sm font-semibold tabular-nums ${
                      isPnlPositive
                        ? 'border-[#3FB950]/45 bg-[#3FB950]/20 text-[#86EFAC]'
                        : 'border-[#F85149]/45 bg-[#F85149]/20 text-[#FCA5A5]'
                    }`}
                  >
                    <PnlIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>{formatSignedThb(unrealizedPnlThb)}</span>
                    {roiPct !== null && (
                      <span className="opacity-90">({formatPercent(roiPct)})</span>
                    )}
                  </span>
                )}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-white/75 tabular-nums">
                <span>
                  ต้นทุนพอร์ตหุ้นรวม:{' '}
                  <strong className="font-semibold text-white">
                    {totalCostThb !== null ? formatThb(totalCostThb) : '-'}
                  </strong>
                </span>
                {roiPct !== null && (
                  <span>
                    ผลตอบแทนรวม (ROI):{' '}
                    <strong
                      className={`font-semibold ${
                        roiPct >= 0 ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'
                      }`}
                    >
                      {formatPercent(roiPct)}
                    </strong>
                  </span>
                )}
              </div>
            </div>

            {/* Dual-CTA Pill Buttons (Cobalt + White) */}
            <div className="flex flex-wrap items-center gap-2.5">
              {onOpenAddTransaction && (
                <button
                  type="button"
                  onClick={onOpenAddTransaction}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-[#0064E0] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#0457CB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                >
                  <Plus className="h-4 w-4" />
                  <span>บันทึก ซื้อ/ขาย</span>
                </button>
              )}

              {onOpenPortfolioDetail && (
                <button
                  type="button"
                  onClick={onOpenPortfolioDetail}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#0A1317] transition-colors hover:bg-[#F1F4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                >
                  <span>รายละเอียดพอร์ต</span>
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              )}

              {onOpenUpdateCash && (
                <button
                  type="button"
                  onClick={onOpenUpdateCash}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  <span>เงินสดพอร์ต</span>
                </button>
              )}
            </div>
          </div>

          {/* 4 Translucent Sub-Metric Glass Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {heroSubMetrics.map((metric) => {
              const Icon = metric.icon;
              return (
                <div
                  key={metric.label}
                  className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-xs"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-medium text-white/75">
                    <span className="truncate">{metric.label}</span>
                    <Icon className="h-3.5 w-3.5 shrink-0 text-white/70" />
                  </div>
                  <div
                    className={`font-display mt-1.5 truncate text-base sm:text-lg font-bold tabular-nums ${metric.valueTone}`}
                  >
                    {metric.value}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Compact Flat Briefing & Coverage KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Tracked Tickers */}
        <div className="card-executive flex items-center justify-between gap-4 px-5 py-4">
          <div className="min-w-0">
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              จำนวนหุ้นที่ติดตาม
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                {totalTracked}
              </span>
              <span className="text-xs font-medium text-[var(--text-muted)]">หลักทรัพย์</span>
            </div>
            <div className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
              ครอบคลุม {uniqueMarkets} ตลาด • กำลังแสดง {filteredStocks.length} ตัว
            </div>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--brand-primary)]">
            <Layers className="h-4 w-4" />
          </span>
        </div>

        {/* Material News Briefing */}
        <div className="card-executive flex items-center justify-between gap-4 px-5 py-4">
          <div className="min-w-0">
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              {briefingType === 'weekly' ? 'ข่าวสำคัญรายสัปดาห์' : 'ข่าวสำคัญวันนี้'}
            </span>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                {materialNewsCount}
              </span>
              <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                <span className="inline-flex items-center rounded-full border border-[var(--color-success)]/30 bg-[var(--color-success)]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-success)]">
                  บวก {positiveCount}
                </span>
                <span className="inline-flex items-center rounded-full border border-[var(--color-critical)]/30 bg-[var(--color-critical)]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-critical)]">
                  ลบ {negativeCount}
                </span>
                <span className="inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                  กลาง {neutralCount}
                </span>
              </div>
            </div>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--brand-primary)]">
            <Newspaper className="h-4 w-4" />
          </span>
        </div>
      </div>
    </section>
  );
}
