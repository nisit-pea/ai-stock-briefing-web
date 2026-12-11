import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { toFiniteNumber } from '../lib/formatters';
import { formatThbAmount, resolveFxRateToThb } from '../utils/portfolioCalculations';

function formatShortThaiDate(dateString) {
  if (!dateString) return '—';
  const parts = String(dateString).split('-');
  let date;
  if (parts.length === 3 && parts[0].length === 4) {
    date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  } else {
    date = new Date(dateString);
  }
  if (Number.isNaN(date.getTime())) return String(dateString);
  return new Intl.DateTimeFormat('th-TH', {
    day: 'numeric',
    month: 'short',
  }).format(date);
}

function formatDividendPerShare(value, currency) {
  const num = toFiniteNumber(value);
  if (num === null) return null;
  const cur = String(currency ?? 'THB').trim().toUpperCase();
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(num);
  const prefixMap = {
    THB: '฿',
    USD: '$',
    HKD: 'HK$',
    JPY: '¥',
    EUR: '€',
    GBP: '£',
  };
  const prefix = prefixMap[cur];
  return prefix ? `${prefix}${formatted}/หุ้น` : `${formatted} ${cur}/หุ้น`;
}

function getSymbolMonogram(symbol) {
  const clean = String(symbol ?? '').trim().toUpperCase();
  if (!clean) return 'XD';
  return clean.slice(0, 4);
}

function getStatusBadgeMeta(status) {
  const normalized = String(status ?? '').trim().toUpperCase();
  if (normalized === 'CONFIRMED') {
    return {
      label: 'ประกาศแล้ว',
      className:
        'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400',
    };
  }
  if (normalized === 'PAID') {
    return {
      label: 'รับแล้ว',
      className:
        'border-[#BAE6FD] bg-[#E0F2FE] text-[#0369A1] dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300',
    };
  }
  return {
    label: 'คาดการณ์',
    className:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-400',
  };
}

export function UpcomingDividendsCard({
  upcomingDividends = [],
  stocks = [],
  portfolioSummary = null,
  onSelectStock,
  onOpenDividendCalendar,
}) {
  const scrollRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const cards = useMemo(() => {
    const stockById = new Map();
    const stockBySymbol = new Map();
    for (const stock of Array.isArray(stocks) ? stocks : []) {
      const id = stock?.id;
      const sym = String(stock?.symbol ?? '').trim().toUpperCase();
      if (id) stockById.set(id, stock);
      if (sym) stockBySymbol.set(sym, stock);
    }

    const list = [];
    for (const row of Array.isArray(upcomingDividends) ? upcomingDividends : []) {
      const rowSymbol = String(row?.symbol ?? '').trim().toUpperCase();
      const stock =
        (row?.ticker_id ? stockById.get(row.ticker_id) : null) ??
        (rowSymbol ? stockBySymbol.get(rowSymbol) : null) ??
        null;

      const holdingAmount =
        toFiniteNumber(row?.holding_amount) ?? toFiniteNumber(stock?.holding_amount) ?? 0;
      if (holdingAmount <= 0) continue;

      const exDate = row?.ex_date ?? row?.ex_dividend_date ?? null;
      const payDate = row?.pay_date ?? row?.payment_date ?? null;
      const currency =
        String(row?.currency ?? stock?.currency ?? 'THB').trim().toUpperCase() || 'THB';
      const dps = toFiniteNumber(row?.dps_local ?? row?.dividend_per_share);
      const whtPercent =
        toFiniteNumber(row?.wht_pct ?? row?.wht_percent) ??
        (currency === 'USD' ? 15 : currency === 'HKD' ? 0 : 10);

      // Prefer real-time computed net/gross from v_stock_dividend_calendar; fallback safely if absent
      let estimatedGrossThb = toFiniteNumber(row?.est_gross_thb);
      let estimatedNetThb = toFiniteNumber(row?.est_net_thb);
      if (estimatedNetThb === null && dps !== null && dps > 0) {
        const fxRate =
          toFiniteNumber(row?.fx_rate_thb) ?? resolveFxRateToThb(currency, portfolioSummary);
        if (fxRate !== null && fxRate > 0) {
          estimatedGrossThb = holdingAmount * dps * fxRate;
          const safeWht = Math.max(0, Math.min(100, whtPercent));
          estimatedNetThb = estimatedGrossThb * (1 - safeWht / 100);
        }
      }

      list.push({
        id: row?.id ?? `${row?.ticker_id ?? rowSymbol}-${exDate}`,
        stock,
        symbol: stock?.symbol ?? (rowSymbol || '—'),
        priceSymbol: stock?.price_symbol?.trim() || stock?.symbol || rowSymbol || '—',
        companyName: stock?.company_name?.trim() || stock?.symbol || rowSymbol || '—',
        exDividendDate: exDate,
        paymentDate: payDate,
        dividendPerShare: dps,
        currency,
        whtPercent,
        status: row?.status ?? 'ESTIMATED',
        estimatedGrossThb,
        estimatedNetThb,
      });
    }
    return list;
  }, [upcomingDividends, stocks, portfolioSummary]);

  const updateScrollButtons = useCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    const el = scrollRef.current;
    if (!el) return undefined;
    window.addEventListener('resize', updateScrollButtons);
    return () => window.removeEventListener('resize', updateScrollButtons);
  }, [cards.length, updateScrollButtons]);

  const handleScrollNext = () => {
    const el = scrollRef.current;
    if (!el) return;
    const isAtEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8;
    if (isAtEnd) {
      el.scrollTo({ left: 0, behavior: 'smooth' });
    } else {
      el.scrollBy({ left: 320, behavior: 'smooth' });
    }
  };

  const handleScrollPrev = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({ left: -320, behavior: 'smooth' });
  };

  return (
    <section aria-label="กำลังจะมาถึง (ปฏิทินวันขึ้น XD)" className="space-y-3">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-amber-500 dark:text-amber-400" />
          <h2 className="font-display text-base md:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
            กำลังจะมาถึง
          </h2>
          {cards.length > 0 && (
            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-600 tabular-nums dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
              {cards.length} รายการ
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            กำหนดการขึ้น XD ของหุ้นในพอร์ต (ประมาณการรับสุทธิหลังหักภาษี)
          </span>
          {onOpenDividendCalendar && (
            <button
              type="button"
              onClick={onOpenDividendCalendar}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#0284C7] hover:underline dark:text-sky-400"
            >
              <span>ดูปฏิทิน 12 เดือน</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {cards.length === 0 ? (
        <div className="card-executive flex items-center gap-3 px-4 py-3.5 text-xs md:text-sm text-slate-600 dark:text-slate-400">
          <CalendarDays className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" />
          <span>ยังไม่มีกำหนดการขึ้น XD ในช่วงนี้</span>
        </div>
      ) : (
        <div className="relative">
          {/* Horizontal Scrollable Carousel */}
          <div
            ref={scrollRef}
            onScroll={updateScrollButtons}
            className="flex gap-3.5 overflow-x-auto scroll-smooth pb-1 pr-12 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {cards.map((item) => {
              const statusMeta = getStatusBadgeMeta(item.status);
              const dpsText = formatDividendPerShare(item.dividendPerShare, item.currency);
              const netThbText =
                item.estimatedNetThb !== null ? formatThbAmount(item.estimatedNetThb) : '—';

              return (
                <article
                  key={item.id}
                  onClick={() => item.stock && onSelectStock?.(item.stock)}
                  role={item.stock && onSelectStock ? 'button' : undefined}
                  tabIndex={item.stock && onSelectStock ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (item.stock && onSelectStock && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      onSelectStock(item.stock);
                    }
                  }}
                  className={`flex min-w-[288px] max-w-[330px] shrink-0 flex-col justify-between gap-3.5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition-colors dark:border-slate-800 dark:bg-[#111827] sm:min-w-[316px] ${
                    item.stock && onSelectStock
                      ? 'cursor-pointer hover:border-[#0284C7]/60 dark:hover:border-sky-500/50'
                      : ''
                  }`}
                >
                  {/* Top Row: Monogram Badge + "วันขึ้น XD" Tag + Short Thai Date */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex h-8 min-w-[2rem] shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 px-1.5 font-display text-[11px] font-bold tracking-tight text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                        {getSymbolMonogram(item.symbol)}
                      </span>
                      <span className="inline-flex shrink-0 items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-400">
                        วันขึ้น XD
                      </span>
                    </div>
                    <span className="shrink-0 text-xs md:text-sm font-semibold text-slate-600 tabular-nums dark:text-slate-300">
                      {formatShortThaiDate(item.exDividendDate)}
                    </span>
                  </div>

                  {/* Middle Row: Company Name (Left) + Estimated Net THB & Status Pill (Right) */}
                  <div className="flex items-start justify-between gap-3">
                    <p
                      title={item.companyName}
                      className="line-clamp-2 min-w-0 flex-1 text-xs md:text-sm font-medium leading-snug text-slate-700 dark:text-slate-200"
                    >
                      {item.companyName}
                    </p>
                    <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                      <span className="font-display text-lg md:text-xl font-bold leading-none tracking-tight text-slate-900 tabular-nums dark:text-slate-50">
                        {netThbText}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusMeta.className}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>
                  </div>

                  {/* Bottom Row: Dark Ticker Pill + DPS Pill + Optional Payment Date */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 tabular-nums dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200">
                        {item.priceSymbol}
                      </span>
                      {dpsText && (
                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-600 tabular-nums dark:border-slate-700/80 dark:bg-slate-800/60 dark:text-slate-300">
                          {dpsText}
                        </span>
                      )}
                    </div>
                    {item.paymentDate && (
                      <span className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        จ่าย {formatShortThaiDate(item.paymentDate)}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Left Scroll Button (shown only when scrolled right) */}
          {canScrollLeft && (
            <button
              type="button"
              onClick={handleScrollPrev}
              aria-label="เลื่อนดูรายการก่อนหน้า"
              className="absolute left-1 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-700 shadow-md transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/95 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}

          {/* Right Green Circular Scroll Button (>) */}
          {(canScrollRight || cards.length > 1) && (
            <button
              type="button"
              onClick={handleScrollNext}
              aria-label="เลื่อนดูรายการถัดไป"
              className="absolute right-1 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-[#10B981] text-white shadow-lg transition-colors hover:bg-[#059669] focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-1 dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:focus:ring-offset-[#090D16]"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          )}
        </div>
      )}
    </section>
  );
}
