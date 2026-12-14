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
        'border-[var(--color-success)]/30 bg-[var(--color-success)]/12 text-[var(--color-success)]',
    };
  }
  if (normalized === 'PAID') {
    return {
      label: 'รับแล้ว',
      className:
        'border-[var(--brand-primary)]/30 bg-[var(--brand-tint)] text-[var(--brand-primary)]',
    };
  }
  return {
    label: 'คาดการณ์',
    className:
      'border-[var(--color-attention)]/35 bg-[var(--color-attention)]/14 text-[#9A6700] dark:text-[#F7B928]',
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
          <CalendarDays className="h-4 w-4 text-[var(--color-attention)]" />
          <h2 className="font-display text-base md:text-lg font-bold tracking-tight text-[var(--text-primary)]">
            กำลังจะมาถึง
          </h2>
          {cards.length > 0 && (
            <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text-muted)] tabular-nums">
              {cards.length} รายการ
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-[var(--text-muted)]">
            กำหนดการขึ้น XD ของหุ้นในพอร์ต (ประมาณการรับสุทธิหลังหักภาษี)
          </span>
          {onOpenDividendCalendar && (
            <button
              type="button"
              onClick={onOpenDividendCalendar}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1 text-xs font-semibold text-[var(--brand-primary)] transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--brand-tint)]"
            >
              <span>ดูปฏิทิน 12 เดือน</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {cards.length === 0 ? (
        <div className="card-executive flex items-center gap-3 px-5 py-4 text-xs md:text-sm text-[var(--text-muted)]">
          <CalendarDays className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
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
                  className={`flex min-w-[288px] max-w-[330px] shrink-0 flex-col justify-between gap-3.5 rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 transition-colors sm:min-w-[316px] ${
                    item.stock && onSelectStock
                      ? 'cursor-pointer hover:border-[var(--brand-primary)]'
                      : ''
                  }`}
                >
                  {/* Top Row: Monogram Badge + "วันขึ้น XD" Tag + Short Thai Date */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex h-8 min-w-[2rem] shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-2 font-display text-[11px] font-bold tracking-tight text-[var(--text-primary)]">
                        {getSymbolMonogram(item.symbol)}
                      </span>
                      <span className="inline-flex shrink-0 items-center rounded-full border border-[var(--color-attention)]/35 bg-[var(--color-attention)]/14 px-2.5 py-0.5 text-xs font-semibold text-[#9A6700] dark:text-[#F7B928]">
                        วันขึ้น XD
                      </span>
                    </div>
                    <span className="shrink-0 text-xs md:text-sm font-semibold text-[var(--text-secondary)] tabular-nums">
                      {formatShortThaiDate(item.exDividendDate)}
                    </span>
                  </div>

                  {/* Middle Row: Company Name (Left) + Estimated Net THB & Status Pill (Right) */}
                  <div className="flex items-start justify-between gap-3">
                    <p
                      title={item.companyName}
                      className="line-clamp-2 min-w-0 flex-1 text-xs md:text-sm font-medium leading-snug text-[var(--text-secondary)]"
                    >
                      {item.companyName}
                    </p>
                    <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                      <span className="font-display text-lg md:text-xl font-bold leading-none tracking-tight text-[var(--text-primary)] tabular-nums">
                        {netThbText}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.className}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>
                  </div>

                  {/* Bottom Row: Ticker Pill + DPS Pill + Optional Payment Date */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                        {item.priceSymbol}
                      </span>
                      {dpsText && (
                        <span className="inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                          {dpsText}
                        </span>
                      )}
                    </div>
                    {item.paymentDate && (
                      <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        จ่าย {formatShortThaiDate(item.paymentDate)}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Left Scroll Button */}
          {canScrollLeft && (
            <button
              type="button"
              onClick={handleScrollPrev}
              aria-label="เลื่อนดูรายการก่อนหน้า"
              className="flyout-executive absolute left-1 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-soft)]"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}

          {/* Right Circular Scroll Button (>) */}
          {(canScrollRight || cards.length > 1) && (
            <button
              type="button"
              onClick={handleScrollNext}
              aria-label="เลื่อนดูรายการถัดไป"
              className="absolute right-1 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-[var(--btn-ink)] text-[var(--btn-on-ink)] transition-colors hover:bg-[var(--brand-primary)] hover:text-white"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          )}
        </div>
      )}
    </section>
  );
}
