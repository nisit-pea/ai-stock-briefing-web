import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  hasMaterialNews,
  isSetIndexTicker,
  normalizeKeyDevelopments,
  toFiniteNumber,
} from '../lib/formatters';

const PAGE_SIZE = 1000;
const MAX_PAGES = 25;
// Load only recent trading days upfront for latest close & 1D delta on the overview;
// full 120-trading-day history is lazy-loaded per ticker inside PriceChartSection.
const INITIAL_PRICE_LOOKBACK_DAYS = 21;
const MAX_INITIAL_TRADING_DAYS = 10;

function subtractDaysFromDateString(dateStr, days) {
  const parts = String(dateStr ?? '').split('-');
  if (parts.length !== 3) return null;
  const d = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

async function fetchPaginatedRows(buildQuery) {
  const allRows = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = page * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    const { data, error } = await buildQuery().range(from, to);
    if (error) throw error;
    const rows = Array.isArray(data) ? data : [];
    allRows.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return allRows;
}

export function useDashboardData(session, briefingType) {
  const [stocks, setStocks] = useState([]);
  const [closedStocks, setClosedStocks] = useState([]);
  const [setIndexData, setSetIndexData] = useState(null);
  const [latestPipelineLog, setLatestPipelineLog] = useState(null);
  const [portfolioTotalsByCurrency, setPortfolioTotalsByCurrency] = useState([]);
  const [portfolioSummary, setPortfolioSummary] = useState(null);
  const [portfolioYearlyGrowth, setPortfolioYearlyGrowth] = useState([]);
  const [portfolioYearlyGrowthError, setPortfolioYearlyGrowthError] = useState(null);
  const [upcomingDividends, setUpcomingDividends] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [lastFetchedAt, setLastFetchedAt] = useState(null);

  const fetchAll = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (!session || !supabase) {
        setLoading(false);
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const todayIso = (() => {
          try {
            return new Intl.DateTimeFormat('en-CA', {
              timeZone: 'Asia/Bangkok',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
            }).format(new Date());
          } catch {
            const nowLocal = new Date();
            return `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(
              2,
              '0'
            )}-${String(nowLocal.getDate()).padStart(2, '0')}`;
          }
        })();

        // 1. Fetch watchlist tickers, latest pipeline run log, latest trade_date, portfolio_summary, portfolio_yearly_growth, and upcoming v_stock_dividend_calendar in parallel
        const [
          tickersRes,
          pipelineRes,
          latestPriceDateRes,
          portfolioSummaryRes,
          yearlyGrowthRes,
          upcomingDividendsRes,
        ] = await Promise.all([
          supabase
            .from('watchlist_tickers')
            .select(
              'id, symbol, market, currency, company_name, sector, price_symbol, news_symbol, is_dr, holding_amount, avg_cost, avg_cost_local, current_price, change_pct, target_upside, target_downside, dividend_yield, pe_ratio, pbv_ratio, market_cap, valuation_currency, valuation_source, valuation_updated_at, portfolio_status, is_active, updated_at'
            )
            .order('symbol', { ascending: true }),
          supabase
            .from('pipeline_run_logs')
            .select(
              'id, job_name, market_group, status, tickers_processed, news_fetched_count, briefings_created_count, error_message, started_at, finished_at'
            )
            .order('started_at', { ascending: false })
            .limit(1),
          supabase
            .from('stock_prices')
            .select('trade_date')
            .order('trade_date', { ascending: false })
            .limit(1),
          supabase
            .from('portfolio_summary')
            .select(
              'id, market_indices, realized_dividend_thb, tax_refund_thb, realized_cg_thb, total_realized_thb, fx_hkd_thb, fx_usd_thb, total_cost_thb, total_cash_thb, total_value_thb, unrealized_pnl_thb, updated_at'
            )
            .eq('id', 'main')
            .maybeSingle(),
          supabase
            .from('portfolio_yearly_growth')
            .select(
              'snapshot_year, snapshot_date, total_cost_thb, total_value_thb, total_cash_thb, total_port_thb, unrealized_pnl_thb, realized_pnl_thb, roi_pct, yoy_growth_pct'
            )
            .order('snapshot_year', { ascending: true })
            .then((res) => res)
            .catch((err) => ({ data: null, error: err })),
          supabase
            .from('v_stock_dividend_calendar')
            .select(
              'id, ticker_id, symbol, currency, ex_date, pay_date, dps_local, wht_pct, status, source, note, holding_amount, fx_rate_thb, est_gross_thb, est_net_thb'
            )
            .gt('holding_amount', 0)
            .gte('pay_date', todayIso)
            .order('ex_date', { ascending: true })
            .limit(24)
            .then((res) => res)
            .catch((err) => ({ data: null, error: err })),
        ]);

        if (tickersRes.error) throw tickersRes.error;
        if (pipelineRes.error) throw pipelineRes.error;
        if (latestPriceDateRes.error) throw latestPriceDateRes.error;
        if (portfolioSummaryRes.error) {
          console.warn('Failed to fetch portfolio_summary:', portfolioSummaryRes.error);
        }

        let normalizedYearlyGrowth = [];
        let yearlyGrowthErrMsg = null;
        if (yearlyGrowthRes?.error) {
          console.warn('Failed to fetch portfolio_yearly_growth:', yearlyGrowthRes.error);
          yearlyGrowthErrMsg =
            yearlyGrowthRes.error?.message ?? 'ไม่สามารถโหลดข้อมูลการเติบโตพอร์ตรายปีได้';
        } else {
          const rawYearlyGrowth = Array.isArray(yearlyGrowthRes?.data)
            ? yearlyGrowthRes.data
            : [];
          normalizedYearlyGrowth = rawYearlyGrowth
            .map((row) => ({
              snapshot_year: row?.snapshot_year ?? null,
              snapshot_date: row?.snapshot_date ?? null,
              total_cost_thb: toFiniteNumber(row?.total_cost_thb),
              total_value_thb: toFiniteNumber(row?.total_value_thb),
              total_cash_thb: toFiniteNumber(row?.total_cash_thb),
              total_port_thb: toFiniteNumber(row?.total_port_thb),
              unrealized_pnl_thb: toFiniteNumber(row?.unrealized_pnl_thb),
              realized_pnl_thb: toFiniteNumber(row?.realized_pnl_thb),
              roi_pct: toFiniteNumber(row?.roi_pct),
              yoy_growth_pct: toFiniteNumber(row?.yoy_growth_pct),
            }))
            .filter((row) => row.snapshot_year !== null && row.snapshot_year !== '');
        }

        let normalizedUpcomingDividends = [];
        if (upcomingDividendsRes?.error) {
          console.warn('Failed to fetch v_stock_dividend_calendar:', upcomingDividendsRes.error);
        } else {
          const rawUpcoming = Array.isArray(upcomingDividendsRes?.data)
            ? upcomingDividendsRes.data
            : [];
          normalizedUpcomingDividends = rawUpcoming
            .map((row) => ({
              id: row?.id ?? null,
              ticker_id: row?.ticker_id ?? null,
              symbol: String(row?.symbol ?? '').trim().toUpperCase(),
              currency: String(row?.currency ?? 'THB').trim().toUpperCase() || 'THB',
              ex_date: row?.ex_date ?? null,
              pay_date: row?.pay_date ?? null,
              dps_local: toFiniteNumber(row?.dps_local),
              wht_pct: toFiniteNumber(row?.wht_pct),
              status: row?.status ?? null,
              source: row?.source ?? null,
              note: row?.note ?? null,
              holding_amount: toFiniteNumber(row?.holding_amount),
              fx_rate_thb: toFiniteNumber(row?.fx_rate_thb),
              est_gross_thb: toFiniteNumber(row?.est_gross_thb),
              est_net_thb: toFiniteNumber(row?.est_net_thb),
            }))
            .filter((row) => Boolean((row.ticker_id || row.symbol) && row.ex_date));
        }

        const rawPortfolioSummary = !portfolioSummaryRes.error
          ? portfolioSummaryRes.data ?? null
          : null;
        const normalizedPortfolioSummary = rawPortfolioSummary
          ? {
              id: rawPortfolioSummary?.id ?? 'main',
              market_indices:
                rawPortfolioSummary?.market_indices &&
                typeof rawPortfolioSummary.market_indices === 'object' &&
                !Array.isArray(rawPortfolioSummary.market_indices)
                  ? rawPortfolioSummary.market_indices
                  : null,
              realized_dividend_thb: toFiniteNumber(rawPortfolioSummary?.realized_dividend_thb),
              tax_refund_thb: toFiniteNumber(rawPortfolioSummary?.tax_refund_thb),
              realized_cg_thb: toFiniteNumber(rawPortfolioSummary?.realized_cg_thb),
              total_realized_thb: toFiniteNumber(rawPortfolioSummary?.total_realized_thb),
              fx_hkd_thb: toFiniteNumber(rawPortfolioSummary?.fx_hkd_thb),
              fx_usd_thb: toFiniteNumber(rawPortfolioSummary?.fx_usd_thb),
              total_cost_thb: toFiniteNumber(rawPortfolioSummary?.total_cost_thb),
              total_cash_thb: toFiniteNumber(rawPortfolioSummary?.total_cash_thb),
              total_value_thb: toFiniteNumber(rawPortfolioSummary?.total_value_thb),
              unrealized_pnl_thb: toFiniteNumber(rawPortfolioSummary?.unrealized_pnl_thb),
              updated_at: rawPortfolioSummary?.updated_at ?? null,
            }
          : null;

        const rawTickers = Array.isArray(tickersRes.data) ? tickersRes.data : [];
        const activeTickers = rawTickers.filter((t) => t?.is_active !== false);
        const closedTickers = rawTickers.filter(
          (t) =>
            t?.is_active === false &&
            String(t?.portfolio_status ?? '').trim().toLowerCase() !== 'deleted'
        );
        const latestLog = pipelineRes.data?.[0] ?? null;
        const latestTradeDate = latestPriceDateRes.data?.[0]?.trade_date ?? null;
        const cutoffDate = latestTradeDate
          ? subtractDaysFromDateString(latestTradeDate, INITIAL_PRICE_LOOKBACK_DAYS)
          : null;

        // 2. Fetch recent stock_prices (for latest close & 1D delta) and stock_briefings for selected briefing_type
        const [priceRows, briefingRows] = await Promise.all([
          cutoffDate
            ? fetchPaginatedRows(() =>
                supabase
                  .from('stock_prices')
                  .select(
                    'id, ticker_id, trade_date, currency, open_price, high_price, low_price, close_price, volume, data_source'
                  )
                  .gte('trade_date', cutoffDate)
                  .order('trade_date', { ascending: true })
                  .order('id', { ascending: true })
              )
            : Promise.resolve([]),
          fetchPaginatedRows(() =>
            supabase
              .from('stock_briefings')
              .select(
                'id, ticker_id, briefing_type, briefing_date, has_major_news, headline_th, key_developments_json, analyst_view_th, portfolio_action_note_th, bull_case_th, bear_case_th, sentiment, model_name, prompt_version, references_json, created_at'
              )
              .eq('briefing_type', briefingType)
              .order('briefing_date', { ascending: false })
              .order('created_at', { ascending: false })
              .order('id', { ascending: true })
          ),
        ]);

        // 3. Group recent prices by ticker_id (keep latest trading days sorted ascending for 1D delta)
        const pricesByTickerId = new Map();
        for (const row of priceRows) {
          const tid = row?.ticker_id;
          if (!tid) continue;
          const closeNum = toFiniteNumber(row?.close_price);
          if (closeNum === null) continue;
          if (!pricesByTickerId.has(tid)) {
            pricesByTickerId.set(tid, []);
          }
          pricesByTickerId.get(tid).push({
            trade_date: row.trade_date,
            currency: row?.currency ?? null,
            open_price: toFiniteNumber(row?.open_price),
            high_price: toFiniteNumber(row?.high_price),
            low_price: toFiniteNumber(row?.low_price),
            close_price: closeNum,
            volume: toFiniteNumber(row?.volume),
            data_source: row?.data_source ?? null,
          });
        }

        // Deduplicate by trade_date per ticker and trim to recent trading days
        for (const [tid, list] of pricesByTickerId.entries()) {
          const dedupedMap = new Map();
          for (const item of list) {
            dedupedMap.set(item.trade_date, item);
          }
          const sorted = Array.from(dedupedMap.values()).sort((a, b) =>
            String(a.trade_date).localeCompare(String(b.trade_date))
          );
          pricesByTickerId.set(tid, sorted.slice(-MAX_INITIAL_TRADING_DAYS));
        }

        // 4. Pick the latest briefing per ticker_id (already ordered by briefing_date desc, created_at desc)
        const latestBriefingByTickerId = new Map();
        for (const b of briefingRows) {
          const tid = b?.ticker_id;
          if (!tid || latestBriefingByTickerId.has(tid)) continue;
          latestBriefingByTickerId.set(tid, b);
        }

        // 5. Enrich active tickers (main dashboard) and closed tickers (Closed tab only)
        const enrichTicker = (ticker) => {
          const history = pricesByTickerId.get(ticker.id) ?? [];
          const latestPriceObj = history.length > 0 ? history[history.length - 1] : null;
          const prevPriceObj = history.length > 1 ? history[history.length - 2] : null;

          const cachedCurrentPrice = toFiniteNumber(ticker?.current_price);
          const cachedChangePct = toFiniteNumber(ticker?.change_pct);

          const latestClose =
            latestPriceObj?.close_price ??
            (cachedCurrentPrice !== null && cachedCurrentPrice > 0 ? cachedCurrentPrice : null);
          const prevClose = prevPriceObj?.close_price ?? null;
          const change1d =
            latestClose !== null && prevClose !== null ? latestClose - prevClose : null;
          const change1dPct =
            change1d !== null && prevClose !== null && prevClose !== 0
              ? (change1d / prevClose) * 100
              : latestPriceObj === null
                ? cachedChangePct
                : null;

          const currency = ticker?.currency ?? latestPriceObj?.currency ?? null;
          const holdingAmount = toFiniteNumber(ticker?.holding_amount);
          const avgCost = toFiniteNumber(ticker?.avg_cost);
          const avgCostLocal = toFiniteNumber(ticker?.avg_cost_local);
          const targetUpside = toFiniteNumber(ticker?.target_upside);
          const targetDownside = toFiniteNumber(ticker?.target_downside);
          const dividendYield = toFiniteNumber(ticker?.dividend_yield);
          const peRatio = toFiniteNumber(ticker?.pe_ratio);
          const pbvRatio = toFiniteNumber(ticker?.pbv_ratio);
          const marketCap = toFiniteNumber(ticker?.market_cap);
          const valuationCurrency = ticker?.valuation_currency ?? null;
          const valuationSource = ticker?.valuation_source ?? null;
          const valuationUpdatedAt = ticker?.valuation_updated_at ?? null;
          const briefing = latestBriefingByTickerId.get(ticker.id) ?? null;
          const keyDevelopments = normalizeKeyDevelopments(briefing?.key_developments_json);
          const materialNews = hasMaterialNews(briefing);

          const positionValue =
            holdingAmount !== null && holdingAmount > 0 && latestClose !== null
              ? holdingAmount * latestClose
              : null;

          return {
            ...ticker,
            currency,
            holding_amount: holdingAmount,
            avg_cost: avgCost,
            avg_cost_local: avgCostLocal,
            target_upside: targetUpside,
            target_downside: targetDownside,
            dividend_yield: dividendYield,
            pe_ratio: peRatio,
            pbv_ratio: pbvRatio,
            market_cap: marketCap,
            valuation_currency: valuationCurrency,
            valuation_source: valuationSource,
            valuation_updated_at: valuationUpdatedAt,
            priceHistory: history,
            latestClose,
            latestTradeDate: latestPriceObj?.trade_date ?? null,
            prevClose,
            change1d,
            change1dPct,
            positionValue,
            briefing,
            keyDevelopments,
            hasMaterialNews: materialNews,
          };
        };

        let detectedSetIndex = null;
        const currencyTotalsMap = new Map();
        const enrichedStocks = [];

        for (const ticker of activeTickers) {
          const enrichedItem = enrichTicker(ticker);

          if (isSetIndexTicker(ticker) && !detectedSetIndex) {
            detectedSetIndex = enrichedItem;
          }

          if (enrichedItem.positionValue !== null && !isSetIndexTicker(ticker)) {
            const curKey = (enrichedItem.currency ?? 'UNKNOWN').toUpperCase();
            currencyTotalsMap.set(
              curKey,
              (currencyTotalsMap.get(curKey) ?? 0) + enrichedItem.positionValue
            );
          }

          enrichedStocks.push(enrichedItem);
        }

        const enrichedClosedStocks = closedTickers.map(enrichTicker);

        const totalsList = Array.from(currencyTotalsMap.entries())
          .map(([currency, total]) => ({ currency, total }))
          .sort((a, b) => b.total - a.total);

        setStocks(enrichedStocks);
        setClosedStocks(enrichedClosedStocks);
        setSetIndexData(detectedSetIndex);
        setLatestPipelineLog(latestLog);
        setPortfolioTotalsByCurrency(totalsList);
        setPortfolioSummary(normalizedPortfolioSummary);
        setPortfolioYearlyGrowth(normalizedYearlyGrowth);
        setPortfolioYearlyGrowthError(yearlyGrowthErrMsg);
        setUpcomingDividends(normalizedUpcomingDividends);
        setLastFetchedAt(new Date().toISOString());
      } catch (err) {
        console.error('Failed to fetch dashboard data:', err);
        setError(err?.message ?? 'ไม่สามารถโหลดข้อมูลจาก Supabase ได้');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [session, briefingType]
  );

  useEffect(() => {
    fetchAll({ isRefresh: false });
  }, [fetchAll]);

  return {
    stocks,
    closedStocks,
    setIndexData,
    latestPipelineLog,
    portfolioTotalsByCurrency,
    portfolioSummary,
    portfolioYearlyGrowth,
    portfolioYearlyGrowthError,
    upcomingDividends,
    loading,
    refreshing,
    error,
    lastFetchedAt,
    refetch: () => fetchAll({ isRefresh: true }),
  };
}
