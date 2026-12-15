import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Briefcase,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Inbox,
  Loader2,
  Newspaper,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  formatDateTH,
  formatNumber,
  formatPercent,
  formatPrice,
  hasMaterialNews,
  normalizeKeyDevelopments,
  normalizeReferences,
  toFiniteNumber,
} from '../lib/formatters';
import {
  computeStockPositionMetrics,
  formatApproxLocalCost,
  formatSignedThbAmount,
  formatThbAmount,
  isHoldingPosition,
} from '../utils/portfolioCalculations';
import { DeltaPill, MarketBadge, SentimentBadge } from './Badges';
import { PriceChartSection } from './PriceChartSection';

const MAX_BRIEFING_HISTORY = 30;

function formatMarketCap(value, currency) {
  const num = toFiniteNumber(value);
  if (num === null || num <= 0) return '-';

  let formatted;
  if (num >= 1e12) {
    formatted = `${formatNumber(num / 1e12, 2)}T`;
  } else if (num >= 1e9) {
    formatted = `${formatNumber(num / 1e9, 2)}B`;
  } else if (num >= 1e6) {
    formatted = `${formatNumber(num / 1e6, 2)}M`;
  } else {
    formatted = new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 2,
    }).format(num);
  }

  const cur = String(currency ?? '').trim().toUpperCase();
  return cur ? `${formatted} ${cur}` : formatted;
}

function formatShortUpdatedDate(isoString) {
  if (!isoString) return null;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('th-TH', {
    year: '2-digit',
    month: 'short',
    day: '2-digit',
  }).format(date);
}

function formatShortCompanyName(name, maxLen = 28) {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= maxLen) return trimmed;
  return `${trimmed.slice(0, maxLen - 1).trimEnd()}…`;
}

function formatSwitcherOptionLabel(item) {
  const symbol = String(item?.symbol ?? '').trim() || '—';
  const shortName = formatShortCompanyName(item?.company_name);
  return shortName ? `${symbol} — ${shortName}` : symbol;
}

export function StockDetailView({
  stock,
  watchlistStocks = [],
  portfolioSummary = null,
  isDark = false,
  onSelectStock,
  onBack,
}) {
  const [briefings, setBriefings] = useState([]);
  const [loadingBriefings, setLoadingBriefings] = useState(true);
  const [briefingsError, setBriefingsError] = useState(null);
  const briefingReqIdRef = useRef(0);

  const singleStockList = useMemo(() => (stock ? [stock] : []), [stock]);

  const { holdingOptions, watchlistOnlyOptions, orderedSwitcherStocks } = useMemo(() => {
    const valid = Array.isArray(watchlistStocks)
      ? watchlistStocks.filter((item) => item?.id != null && item?.symbol)
      : [];
    const holding = [];
    const watch = [];

    for (const item of valid) {
      const statusLower = String(item?.portfolio_status ?? '').trim().toLowerCase();
      if (isHoldingPosition(item) || statusLower === 'holding') {
        holding.push(item);
      } else {
        watch.push(item);
      }
    }

    const bySymbol = (a, b) =>
      String(a?.symbol ?? '').localeCompare(String(b?.symbol ?? ''), 'en', {
        sensitivity: 'base',
      });
    holding.sort(bySymbol);
    watch.sort(bySymbol);

    return {
      holdingOptions: holding,
      watchlistOnlyOptions: watch,
      orderedSwitcherStocks: [...holding, ...watch],
    };
  }, [watchlistStocks]);

  const currentSwitcherIndex = useMemo(() => {
    if (!stock?.id || orderedSwitcherStocks.length === 0) return -1;
    const currentId = String(stock.id);
    return orderedSwitcherStocks.findIndex((item) => String(item.id) === currentId);
  }, [orderedSwitcherStocks, stock?.id]);

  const isCurrentInWatchlist = currentSwitcherIndex >= 0;
  const canSwitchStock = typeof onSelectStock === 'function' && orderedSwitcherStocks.length > 0;
  const canStepArrows =
    canSwitchStock && (orderedSwitcherStocks.length > 1 || !isCurrentInWatchlist);

  const handleSelectById = (nextId) => {
    if (!canSwitchStock || !nextId) return;
    if (String(nextId) === String(stock?.id ?? '')) return;
    const target = orderedSwitcherStocks.find((item) => String(item.id) === String(nextId));
    if (target) {
      onSelectStock(target);
    }
  };

  const handleStepStock = (direction) => {
    if (!canStepArrows) return;
    const total = orderedSwitcherStocks.length;
    if (total === 0) return;

    let nextIndex;
    if (!isCurrentInWatchlist) {
      nextIndex = direction < 0 ? total - 1 : 0;
    } else {
      nextIndex = (currentSwitcherIndex + direction + total) % total;
    }

    const target = orderedSwitcherStocks[nextIndex];
    if (target && String(target.id) !== String(stock?.id ?? '')) {
      onSelectStock(target);
    }
  };

  const fetchBriefingHistory = useCallback(async () => {
    const reqId = ++briefingReqIdRef.current;
    const tickerId = stock?.id ?? null;
    if (!tickerId || !supabase) {
      setBriefings([]);
      setLoadingBriefings(false);
      setBriefingsError(null);
      return;
    }

    setLoadingBriefings(true);
    setBriefingsError(null);

    try {
      const { data, error } = await supabase
        .from('stock_briefings')
        .select(
          'id, ticker_id, briefing_type, briefing_date, has_major_news, headline_th, key_developments_json, analyst_view_th, portfolio_action_note_th, bull_case_th, bear_case_th, sentiment, model_name, prompt_version, references_json, created_at'
        )
        .eq('ticker_id', tickerId)
        .order('briefing_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(MAX_BRIEFING_HISTORY);

      if (reqId !== briefingReqIdRef.current) return;
      if (error) throw error;
      setBriefings(Array.isArray(data) ? data : []);
    } catch (err) {
      if (reqId !== briefingReqIdRef.current) return;
      console.error('Failed to fetch stock_briefings history:', err);
      setBriefings([]);
      setBriefingsError(err?.message ?? 'ไม่สามารถโหลดประวัติข่าวและบทวิเคราะห์ได้');
    } finally {
      if (reqId === briefingReqIdRef.current) {
        setLoadingBriefings(false);
      }
    }
  }, [stock?.id]);

  useEffect(() => {
    fetchBriefingHistory();
  }, [fetchBriefingHistory]);

  if (!stock) return null;

  const latestClose = toFiniteNumber(stock?.latestClose);
  const holdingAmount = toFiniteNumber(stock?.holding_amount);
  const positionMetrics = computeStockPositionMetrics(stock, { portfolioSummary });
  const avgCost = positionMetrics.avgCostThb;
  const approxLocalAvgCost = formatApproxLocalCost(
    positionMetrics.avgCostLocal,
    positionMetrics.currency
  );
  const peRatio = toFiniteNumber(stock?.pe_ratio);
  const pbvRatio = toFiniteNumber(stock?.pbv_ratio);
  const dividendYield = toFiniteNumber(stock?.dividend_yield);
  const marketCap = toFiniteNumber(stock?.market_cap);
  const valuationCurrency = stock?.valuation_currency ?? stock?.currency ?? null;
  const isUnderlyingValuation = stock?.valuation_source === 'yahoo_finance_underlying';
  const valuationUpdatedText = formatShortUpdatedDate(stock?.valuation_updated_at ?? null);

  const rawUpside = toFiniteNumber(stock?.target_upside);
  const targetUpside = rawUpside !== null && rawUpside > 0 ? rawUpside : null;

  const rawDownside = toFiniteNumber(stock?.target_downside);
  const targetDownside = rawDownside !== null && rawDownside > 0 ? rawDownside : null;

  const vsUpsidePct =
    latestClose !== null && latestClose > 0 && targetUpside !== null
      ? ((targetUpside - latestClose) / latestClose) * 100
      : null;

  const vsDownsidePct =
    latestClose !== null && latestClose > 0 && targetDownside !== null
      ? ((targetDownside - latestClose) / latestClose) * 100
      : null;

  return (
    <div className="space-y-6">
      {/* Top Back Action & Watchlist Stock Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] shadow-xs transition-colors hover:border-[#0284C7] hover:bg-[#F0F9FF] hover:text-[#0284C7] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC] dark:hover:border-[#38BDF8] dark:hover:bg-[#0284C7]/20 dark:hover:text-[#38BDF8]"
          >
            ← กลับหน้าภาพรวม
          </button>
        </div>

        {canSwitchStock && (
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <span className="text-[11px] font-semibold text-[#64748B] tabular-nums dark:text-[#94A3B8]">
              {isCurrentInWatchlist
                ? `Watchlist ${currentSwitcherIndex + 1}/${orderedSwitcherStocks.length}`
                : `สลับหุ้น (${orderedSwitcherStocks.length})`}
            </span>

            <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-initial">
              <button
                type="button"
                onClick={() => handleStepStock(-1)}
                disabled={!canStepArrows}
                title="หุ้นก่อนหน้าใน Watchlist"
                aria-label="หุ้นก่อนหน้าใน Watchlist"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded border border-[#CBD5E1] bg-white text-[#0F172A] shadow-xs transition-colors hover:border-[#0284C7] hover:bg-[#F0F9FF] hover:text-[#0284C7] disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC] dark:hover:border-[#38BDF8] dark:hover:bg-[#0284C7]/20 dark:hover:text-[#38BDF8]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <label htmlFor="stock-detail-watchlist-select" className="sr-only">
                เลือกหุ้นใน Watchlist
              </label>
              <select
                id="stock-detail-watchlist-select"
                aria-label="เลือกหุ้นใน Watchlist"
                value={String(stock.id)}
                onChange={(e) => handleSelectById(e.target.value)}
                className="h-9 min-w-[200px] max-w-full flex-1 cursor-pointer rounded border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F172A] shadow-xs transition-colors focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC] dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/20 sm:w-64 sm:flex-initial"
              >
                {!isCurrentInWatchlist && (
                  <option value={String(stock.id)}>
                    {formatSwitcherOptionLabel(stock)} (ปัจจุบัน)
                  </option>
                )}

                {holdingOptions.length > 0 && watchlistOnlyOptions.length > 0 ? (
                  <>
                    <optgroup label={`Holding (${holdingOptions.length})`}>
                      {holdingOptions.map((item) => (
                        <option key={item.id} value={String(item.id)}>
                          {formatSwitcherOptionLabel(item)}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label={`Watchlist (${watchlistOnlyOptions.length})`}>
                      {watchlistOnlyOptions.map((item) => (
                        <option key={item.id} value={String(item.id)}>
                          {formatSwitcherOptionLabel(item)}
                        </option>
                      ))}
                    </optgroup>
                  </>
                ) : (
                  orderedSwitcherStocks.map((item) => (
                    <option key={item.id} value={String(item.id)}>
                      {formatSwitcherOptionLabel(item)}
                    </option>
                  ))
                )}
              </select>

              <button
                type="button"
                onClick={() => handleStepStock(1)}
                disabled={!canStepArrows}
                title="หุ้นถัดไปใน Watchlist"
                aria-label="หุ้นถัดไปใน Watchlist"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded border border-[#CBD5E1] bg-white text-[#0F172A] shadow-xs transition-colors hover:border-[#0284C7] hover:bg-[#F0F9FF] hover:text-[#0284C7] disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC] dark:hover:border-[#38BDF8] dark:hover:bg-[#0284C7]/20 dark:hover:text-[#38BDF8]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Header: Company Name, Symbol, Market Badge, Latest Close & 1D % */}
      <section aria-label="ข้อมูลหลักของหุ้น" className="card-executive p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-3xl">
                {stock.symbol}
              </h1>
              <MarketBadge market={stock.market} />
              {stock.sector && (
                <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-medium text-[#475569] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]">
                  {stock.sector}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-sm font-medium text-[#475569] dark:text-[#CBD5E1] sm:text-base">
              {stock.company_name?.trim() || '—'}
            </p>
          </div>

          <div className="sm:text-right">
            <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              ราคาปิดล่าสุด
              {stock.latestTradeDate ? ` (${formatDateTH(stock.latestTradeDate)})` : ''}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2.5 sm:justify-end">
              <span className="font-display text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums dark:text-[#F8FAFC] sm:text-3xl">
                {formatPrice(latestClose, stock.currency)}
              </span>
              <DeltaPill valuePct={stock.change1dPct} size="md" />
            </div>
          </div>
        </div>
      </section>

      {/* Row 1: Full-width Price Chart with EMA 50/120/200 & Target Reference Lines */}
      <PriceChartSection
        stocks={singleStockList}
        selectedTickerId={stock.id}
        topMoverId={null}
        onSelectTicker={() => {}}
        portfolioSummary={portfolioSummary}
        isDark={isDark}
        hideTickerSelector
        enableEmaIndicators
      />

      {/* Row 2: Financial Statistics & Portfolio Position Grid (2-4 Columns) */}
      <section aria-label="สถิติทางการเงินและข้อมูลพอร์ต" className="card-executive p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
          <div className="flex flex-wrap items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" />
            <h2 className="font-display text-base font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
              สถิติทางการเงินและข้อมูลพอร์ต
            </h2>
            {isUnderlyingValuation && (
              <span className="inline-flex items-center rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#0369A1] dark:border-[#0284C7]/40 dark:bg-[#0284C7]/20 dark:text-[#38BDF8]">
                อ้างอิงหุ้นแม่
              </span>
            )}
          </div>
          {valuationUpdatedText && (
            <span className="text-[11px] font-medium text-[#64748B] tabular-nums dark:text-[#94A3B8]">
              อัปเดต Valuation: {valuationUpdatedText}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="col-span-2 rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] px-3.5 py-3 dark:border-[#1E293B] dark:bg-[#0F172A]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              ชื่อบริษัท
            </p>
            <p className="mt-1 text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {stock.company_name?.trim() || '—'}
            </p>
          </div>

          <div className="col-span-2 rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] px-3.5 py-3 dark:border-[#1E293B] dark:bg-[#0F172A]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              Sector
            </p>
            <p className="mt-1 text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {stock.sector?.trim() || '—'}
            </p>
          </div>

          <div className="rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] px-3.5 py-3 tabular-nums dark:border-[#1E293B] dark:bg-[#0F172A]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              Market Cap
            </p>
            <p className="mt-1 text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {formatMarketCap(marketCap, valuationCurrency)}
            </p>
          </div>

          <div className="rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] px-3.5 py-3 tabular-nums dark:border-[#1E293B] dark:bg-[#0F172A]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              P/E
            </p>
            <p className="mt-1 text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {peRatio !== null ? `${formatNumber(peRatio, 2)}x` : '-'}
            </p>
          </div>

          <div className="rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] px-3.5 py-3 tabular-nums dark:border-[#1E293B] dark:bg-[#0F172A]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              P/BV
            </p>
            <p className="mt-1 text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {pbvRatio !== null ? `${formatNumber(pbvRatio, 2)}x` : '-'}
            </p>
          </div>

          <div className="rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] px-3.5 py-3 tabular-nums dark:border-[#1E293B] dark:bg-[#0F172A]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              Dividend %
            </p>
            <p className="mt-1 text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {dividendYield !== null ? `${formatNumber(dividendYield, 2)}%` : '-'}
            </p>
          </div>

          <div className="rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] px-3.5 py-3 tabular-nums dark:border-[#1E293B] dark:bg-[#0F172A]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              จำนวนหุ้นที่ถือ
            </p>
            <p className="mt-1 text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {holdingAmount !== null
                ? formatNumber(holdingAmount, Number.isInteger(holdingAmount) ? 0 : 2)
                : '—'}
            </p>
          </div>

          <div className="rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] px-3.5 py-3 tabular-nums dark:border-[#1E293B] dark:bg-[#0F172A]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              ราคาทุนเฉลี่ย (Avg Cost)
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
              <span className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {avgCost !== null ? formatThbAmount(avgCost) : '-'}
              </span>
              {avgCost !== null &&
                (positionMetrics.pnlPct !== null ? (
                  <span
                    className={`text-xs font-semibold ${
                      positionMetrics.pnlPct >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'
                    }`}
                  >
                    ({formatPercent(positionMetrics.pnlPct)})
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-[#94A3B8] dark:text-[#64748B]">(-)</span>
                ))}
            </div>
            {approxLocalAvgCost && (
              <p className="mt-0.5 text-[11px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                {approxLocalAvgCost}
              </p>
            )}
            {positionMetrics.pnlThb !== null && (
              <p
                className={`mt-0.5 text-[11px] font-semibold ${
                  positionMetrics.pnlThb >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'
                }`}
              >
                P&amp;L {formatSignedThbAmount(positionMetrics.pnlThb)}
              </p>
            )}
          </div>

          <div className="rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] px-3.5 py-3 tabular-nums dark:border-[#1E293B] dark:bg-[#0F172A]">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              <span
                aria-hidden="true"
                className="inline-block w-3 border-t-2 border-dashed border-[#10B981]"
              />
              Target Upside
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
              <span className="text-sm font-semibold text-[#047857] dark:text-[#34D399]">
                {targetUpside !== null ? formatPrice(targetUpside, stock.currency) : '—'}
              </span>
              {targetUpside !== null && vsUpsidePct !== null && (
                <span
                  className={`text-xs font-semibold ${
                    vsUpsidePct >= 0
                      ? 'text-[#047857] dark:text-[#10B981]'
                      : 'text-[#BE123C] dark:text-[#F43F5E]'
                  }`}
                >
                  ({formatPercent(vsUpsidePct)})
                </span>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] px-3.5 py-3 tabular-nums dark:border-[#1E293B] dark:bg-[#0F172A]">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              <span
                aria-hidden="true"
                className="inline-block w-3 border-t-2 border-dashed border-[#F97316]"
              />
              Target Downside
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
              <span className="text-sm font-semibold text-[#C2410C] dark:text-[#FB923C]">
                {targetDownside !== null ? formatPrice(targetDownside, stock.currency) : '—'}
              </span>
              {targetDownside !== null && vsDownsidePct !== null && (
                <span
                  className={`text-xs font-semibold ${
                    vsDownsidePct <= 0
                      ? 'text-[#EA580C] dark:text-[#FB923C]'
                      : 'text-[#047857] dark:text-[#10B981]'
                  }`}
                >
                  ({formatPercent(vsDownsidePct)})
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Row 3: Historical News & Analyst Briefings (Latest 30 Records) */}
      <section aria-label="ประวัติข่าวและบทวิเคราะห์ย้อนหลัง" className="card-executive overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-5 py-4 dark:border-[#334155] sm:px-6">
          <div className="flex items-center gap-2">
            <Newspaper className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" />
            <h2 className="font-display text-base font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
              ประวัติข่าวและบทวิเคราะห์ย้อนหลัง
            </h2>
            {!loadingBriefings && !briefingsError && (
              <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-semibold text-[#475569] tabular-nums dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]">
                {briefings.length} รายการล่าสุด
              </span>
            )}
          </div>
        </div>

        {loadingBriefings ? (
          <div className="flex items-center justify-center gap-2.5 px-6 py-12 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            <Loader2 className="h-4 w-4 animate-spin text-[#0284C7] dark:text-[#38BDF8]" />
            <span>กำลังโหลดประวัติข่าวและบทวิเคราะห์...</span>
          </div>
        ) : briefingsError ? (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FFF1F2] px-6 py-5 text-sm text-[#BE123C] dark:bg-[#F43F5E]/15 dark:text-[#FDA4AF]">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>เกิดข้อผิดพลาดในการโหลดประวัติข่าว: {briefingsError}</span>
            </div>
            <button
              type="button"
              onClick={fetchBriefingHistory}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#FECDD3] bg-white px-3 py-1.5 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2] dark:border-[#F43F5E]/40 dark:bg-[#1E293B] dark:text-[#FDA4AF] dark:hover:bg-[#F43F5E]/20"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>ลองใหม่</span>
            </button>
          </div>
        ) : briefings.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <Inbox className="mb-2.5 h-8 w-8 text-[#94A3B8] dark:text-[#64748B]" />
            <p className="text-sm font-semibold text-[#334155] dark:text-[#E2E8F0]">
              ยังไม่มีประวัติข่าวและบทวิเคราะห์สำหรับ {stock.symbol}
            </p>
            <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
              ระบบจะแสดงรายการอัตโนมัติเมื่อมีข้อมูลบันทึกในตาราง stock_briefings
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
            {briefings.map((item) => {
              const headline = item?.headline_th?.trim() || 'ไม่มีข่าวสำคัญ';
              const analystView = item?.analyst_view_th?.trim() || null;
              const actionNote = item?.portfolio_action_note_th?.trim() || null;
              const developments = normalizeKeyDevelopments(item?.key_developments_json);
              const references = normalizeReferences(item?.references_json);
              const material = hasMaterialNews(item);

              return (
                <article key={item.id} className="px-5 py-4 sm:px-6">
                  {/* Meta row: Date, Briefing Type, Sentiment */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#475569] tabular-nums dark:text-[#CBD5E1]">
                        <Calendar className="h-3.5 w-3.5 text-[#94A3B8]" />
                        {formatDateTH(item.briefing_date)}
                      </span>
                      {item.briefing_type && (
                        <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#94A3B8]">
                          {item.briefing_type === 'weekly'
                            ? 'รายสัปดาห์'
                            : item.briefing_type === 'daily'
                              ? 'รายวัน'
                              : item.briefing_type}
                        </span>
                      )}
                    </div>
                    <SentimentBadge sentiment={item.sentiment} />
                  </div>

                  {/* Headline */}
                  <h3
                    className={`mt-2 text-sm font-bold leading-snug sm:text-base ${
                      material
                        ? 'text-[#0F172A] dark:text-[#F8FAFC]'
                        : 'text-[#64748B] dark:text-[#94A3B8]'
                    }`}
                  >
                    {headline}
                  </h3>

                  {/* Key Developments */}
                  {developments.length > 0 && (
                    <ul className="mt-2.5 space-y-1 text-xs leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
                      {developments.map((point, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0284C7] dark:bg-[#38BDF8]" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {/* Thai Analyst View Summary */}
                  {analystView && (
                    <div className="mt-3 rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] p-3 text-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                      <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                        <Sparkles className="h-3 w-3 text-[#0284C7] dark:text-[#38BDF8]" />
                        สรุปบทวิเคราะห์
                      </p>
                      <p className="whitespace-pre-line leading-relaxed text-[#1E293B] dark:text-[#E2E8F0]">
                        {analystView}
                      </p>
                    </div>
                  )}

                  {/* Portfolio Action Note (if present) */}
                  {actionNote && (
                    <div className="mt-2.5 rounded-lg border border-[#BAE6FD]/70 bg-[#F0F9FF] p-3 text-xs dark:border-[#0284C7]/40 dark:bg-[#0284C7]/15">
                      <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#0369A1] dark:text-[#38BDF8]">
                        <Briefcase className="h-3 w-3" />
                        แนวทางบริหารพอร์ต
                      </p>
                      <p className="whitespace-pre-line leading-relaxed text-[#0C4A6E] dark:text-[#BAE6FD]">
                        {actionNote}
                      </p>
                    </div>
                  )}

                  {/* Original News Source Links */}
                  {references.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {references.map((ref, idx) =>
                        ref.url ? (
                          <a
                            key={idx}
                            href={ref.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex max-w-full items-center gap-1 rounded border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0284C7] transition-colors hover:border-[#0284C7] hover:bg-[#F0F9FF] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#38BDF8] dark:hover:border-[#38BDF8] dark:hover:bg-[#0284C7]/20"
                          >
                            <ExternalLink className="h-3 w-3 shrink-0" />
                            <span className="truncate max-w-[280px] sm:max-w-[420px]">
                              {ref.title}
                            </span>
                            {ref.source && (
                              <span className="shrink-0 text-[#64748B] dark:text-[#94A3B8]">
                                ({ref.source})
                              </span>
                            )}
                          </a>
                        ) : (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] text-[#475569] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#CBD5E1]"
                          >
                            <span>{ref.title}</span>
                            {ref.source && (
                              <span className="text-[#94A3B8] dark:text-[#64748B]">
                                ({ref.source})
                              </span>
                            )}
                          </span>
                        )
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
