import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownUp,
  Briefcase,
  Calculator,
  CalendarDays,
  CheckCircle2,
  Coins,
  Landmark,
  Layers,
  LayoutGrid,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { isSetIndexTicker, toFiniteNumber } from './lib/formatters';
import { isHoldingPosition } from './utils/portfolioCalculations';
import { useDashboardData } from './hooks/useDashboardData';
import { useTheme } from './hooks/useTheme';
import { LoginView } from './components/LoginView';
import { Header } from './components/Header';
import { GlobalMarketIndexStrip } from './components/GlobalMarketIndexStrip';
import { FilterBar } from './components/FilterBar';
import { KpiRow } from './components/KpiRow';
import { UpcomingDividendsCard } from './components/UpcomingDividendsCard';
import { PriceChartSection } from './components/PriceChartSection';
import { HighlightsSection } from './components/HighlightsSection';
import { BriefingModal } from './components/BriefingModal';
import { StockDetailView } from './components/StockDetailView';
import { PortfolioDetailModal } from './components/PortfolioDetailModal';
import { AddTransactionModal } from './components/AddTransactionModal';
import { UpdateCashModal } from './components/UpdateCashModal';
import { ManageSymbolModal } from './components/ManageSymbolModal';
import { HistoryModal } from './components/HistoryModal';
import { TotalWealthDashboard } from './components/wealth/TotalWealthDashboard';
import { CryptoGoldView } from './components/wealth/CryptoGoldView';
import { RetirementFundsView } from './components/wealth/RetirementFundsView';
import { CoopInsuranceView } from './components/wealth/CoopInsuranceView';
import { TaxDeductionDashboard } from './components/tax/TaxDeductionDashboard';
import { StockTransactionsView } from './components/stocks/StockTransactionsView';
import { StockDividendsView } from './components/stocks/StockDividendsView';
import { StockDividendCalendarView } from './components/stocks/StockDividendCalendarView';
import { ExportMenu } from './components/wealth/ExportMenu';
import { buildStocksTabReport } from './utils/buildFullWealthReport';

const MAIN_NAV_TABS = [
  { id: 'total_wealth', label: 'Total Wealth', icon: Layers },
  { id: 'stocks', label: 'พอร์ตหุ้น', icon: Briefcase },
  { id: 'crypto_gold', label: 'Crypto & ทองคำ', icon: Coins },
  { id: 'funds_pvd', label: 'RMF / LTF & PVD', icon: Landmark },
  { id: 'coop_insurance', label: 'สหกรณ์ & ประกัน', icon: ShieldCheck },
  { id: 'tax_deduction', label: 'ลดหย่อนภาษี', icon: Calculator },
];

const STOCK_SUB_TABS = [
  { id: 'overview', label: 'ภาพรวมพอร์ต', icon: LayoutGrid },
  { id: 'transactions', label: 'Transactions', icon: ArrowDownUp },
  { id: 'dividends', label: 'Dividend & Tax Credit', icon: Coins },
  { id: 'dividend_calendar', label: 'ปฏิทินปันผล (XD)', icon: CalendarDays },
];

function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card-executive h-32 p-5">
            <div className="h-3 w-24 rounded bg-[#E2E8F0] dark:bg-[#334155]" />
            <div className="mt-4 h-7 w-28 rounded bg-[#E2E8F0] dark:bg-[#334155]" />
            <div className="mt-5 h-3 w-40 rounded bg-[#F1F5F9] dark:bg-[#1E293B]" />
          </div>
        ))}
      </div>
      <div className="card-executive h-[420px] p-6">
        <div className="h-4 w-48 rounded bg-[#E2E8F0] dark:bg-[#334155]" />
        <div className="mt-6 h-[320px] rounded bg-[#F1F5F9] dark:bg-[#1E293B]" />
      </div>
      <div className="card-executive h-72 p-6">
        <div className="h-4 w-56 rounded bg-[#E2E8F0] dark:bg-[#334155]" />
        <div className="mt-5 space-y-3">
          {[0, 1, 2, 3, 4].map((r) => (
            <div key={r} className="h-10 rounded bg-[#F1F5F9] dark:bg-[#1E293B]" />
          ))}
        </div>
      </div>
    </div>
  );
}

function Dashboard({ session, isDark, onToggleTheme }) {
  const [activeTab, setActiveTab] = useState('total_wealth'); // 'total_wealth' | 'stocks' | 'crypto_gold' | 'funds_pvd' | 'coop_insurance'
  const [stockSubTab, setStockSubTab] = useState('overview'); // 'overview' | 'transactions' | 'dividends'
  const [addTxInitialMode, setAddTxInitialMode] = useState('transaction');
  const [stockLedgerRefreshTick, setStockLedgerRefreshTick] = useState(0);
  const [briefingType, setBriefingType] = useState('daily');
  const [selectedMarket, setSelectedMarket] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('all'); // 'all' | 'holding' | 'watchlist' | 'closed'
  const [searchQuery, setSearchQuery] = useState('');
  const [hideNoMajorNews, setHideNoMajorNews] = useState(false);
  const [selectedTickerId, setSelectedTickerId] = useState(null);
  const [selectedDetailTicker, setSelectedDetailTicker] = useState(null);
  const [showPortfolioDetail, setShowPortfolioDetail] = useState(false);
  const [showAddTransaction, setShowAddTransaction] = useState(false);
  const [showUpdateCash, setShowUpdateCash] = useState(false);
  const [showManageSymbol, setShowManageSymbol] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [editingSymbolStock, setEditingSymbolStock] = useState(null);
  const [symbolToast, setSymbolToast] = useState(null);
  const [modalStockId, setModalStockId] = useState(null);

  const {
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
    refetch,
  } = useDashboardData(session, briefingType);

  // Status counts for FilterBar tabs (keep active stocks strictly separated from closedStocks)
  const statusCounts = useMemo(() => {
    let holding = 0;
    let watchlist = 0;
    for (const stock of stocks) {
      const statusLower = String(stock?.portfolio_status ?? '').trim().toLowerCase();
      if (isHoldingPosition(stock) || statusLower === 'holding') {
        holding += 1;
      } else {
        watchlist += 1;
      }
    }
    return {
      all: stocks.length,
      holding,
      watchlist,
      closed: closedStocks.length,
    };
  }, [stocks, closedStocks]);

  // Filter stocks by status tab, market, search query, and "hide no major news" toggle
  const filteredStocks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const selectedLower = String(selectedMarket ?? 'ALL').trim().toLowerCase();

    const basePool =
      selectedStatus === 'closed'
        ? closedStocks
        : stocks.filter((stock) => {
            if (selectedStatus === 'all') return true;
            const statusLower = String(stock?.portfolio_status ?? '').trim().toLowerCase();
            const isHolding = isHoldingPosition(stock) || statusLower === 'holding';
            return selectedStatus === 'holding' ? isHolding : !isHolding;
          });

    return basePool.filter((stock) => {
      if (selectedLower !== 'all') {
        const marketVal = String(stock?.market ?? '').trim().toLowerCase();
        if (selectedLower === 'th') {
          if (marketVal !== 'set' && marketVal !== 'mai') {
            return false;
          }
        } else if (selectedLower === 'jp') {
          if (marketVal !== 'tse' && marketVal !== 'jp') {
            return false;
          }
        } else if (selectedLower === 'hk') {
          if (marketVal !== 'hk' && marketVal !== 'hkex') {
            return false;
          }
        } else if (marketVal !== selectedLower) {
          return false;
        }
      }
      if (selectedStatus !== 'closed' && hideNoMajorNews && !stock.hasMaterialNews) {
        return false;
      }
      if (query) {
        const symbolMatch = String(stock?.symbol ?? '').toLowerCase().includes(query);
        const companyMatch = String(stock?.company_name ?? '').toLowerCase().includes(query);
        const sectorMatch = String(stock?.sector ?? '').toLowerCase().includes(query);
        if (!symbolMatch && !companyMatch && !sectorMatch) {
          return false;
        }
      }
      return true;
    });
  }, [stocks, closedStocks, selectedStatus, selectedMarket, searchQuery, hideNoMajorNews]);

  // Identify Top Mover (strongest absolute 1-day % change) for default chart selection
  const topMoverId = useMemo(() => {
    const pool = filteredStocks.length > 0 ? filteredStocks : stocks;
    if (pool.length === 0) return null;

    let bestId = null;
    let bestAbsMove = -1;

    for (const item of pool) {
      const pct = toFiniteNumber(item?.change1dPct);
      if (pct !== null && Math.abs(pct) > bestAbsMove) {
        bestAbsMove = Math.abs(pct);
        bestId = item.id;
      }
    }

    if (bestId) return bestId;
    const withPrices = pool.find((item) => (item?.priceHistory?.length ?? 0) > 0);
    return withPrices?.id ?? pool[0]?.id ?? null;
  }, [filteredStocks, stocks]);

  // Keep selectedTickerId valid when filters/data change; default to Top Mover
  const activeChartTickerId = useMemo(() => {
    const pool = filteredStocks.length > 0 ? filteredStocks : stocks;
    if (selectedTickerId && pool.some((item) => item.id === selectedTickerId)) {
      return selectedTickerId;
    }
    return topMoverId;
  }, [filteredStocks, stocks, selectedTickerId, topMoverId]);

  const allLookupStocks = useMemo(
    () => [...stocks, ...closedStocks],
    [stocks, closedStocks]
  );

  const detailWatchlistStocks = useMemo(
    () => stocks.filter((s) => s?.id && !isSetIndexTicker(s)),
    [stocks]
  );

  const selectedDetailStock = useMemo(
    () =>
      selectedDetailTicker
        ? allLookupStocks.find((s) => s.id === selectedDetailTicker) ?? null
        : null,
    [allLookupStocks, selectedDetailTicker]
  );

  const modalStock = useMemo(
    () => (modalStockId ? allLookupStocks.find((s) => s.id === modalStockId) ?? null : null),
    [allLookupStocks, modalStockId]
  );

  const handleOpenDetail = (stock) => {
    if (!stock?.id) return;
    setSelectedTickerId(stock.id);
    setSelectedDetailTicker(stock.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSwitchDetailStock = (nextStock) => {
    if (!nextStock?.id) return;
    setSelectedTickerId(nextStock.id);
    setSelectedDetailTicker(nextStock.id);
  };

  const handleSelectPortfolioStock = (stock) => {
    if (!stock?.id) return;
    setShowPortfolioDetail(false);
    setSelectedDetailTicker(null);
    setSelectedTickerId(stock.id);
    setModalStockId(stock.id);
  };

  const handleSelectIndexMarket = (marketCode) => {
    const normalized = String(marketCode ?? 'ALL').trim().toUpperCase();
    if (normalized === 'ALL') {
      setSelectedMarket('ALL');
      return;
    }
    if (normalized === 'SET' || normalized === 'TH') {
      setSelectedMarket((prev) => {
        const prevUpper = String(prev ?? '').trim().toUpperCase();
        return prevUpper === 'TH' || prevUpper === 'SET' || prevUpper === 'MAI' ? 'ALL' : 'TH';
      });
      return;
    }
    setSelectedMarket((prev) =>
      String(prev ?? '').trim().toUpperCase() === normalized ? 'ALL' : marketCode
    );
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
  };

  useEffect(() => {
    if (!symbolToast) return undefined;
    const timer = setTimeout(() => setSymbolToast(null), 4500);
    return () => clearTimeout(timer);
  }, [symbolToast]);

  const handleOpenAddSymbol = () => {
    setEditingSymbolStock(null);
    setShowManageSymbol(true);
  };

  const handleOpenEditSymbol = (stock) => {
    if (!stock?.symbol) return;
    setEditingSymbolStock(stock);
    setShowManageSymbol(true);
  };

  const handleManageSymbolSuccess = ({ mode, symbol, message } = {}) => {
    const fallbackText =
      mode === 'delete'
        ? `ลบหุ้น ${symbol ?? ''} เรียบร้อยแล้ว`
        : mode === 'edit'
          ? `อัปเดตข้อมูลหุ้น ${symbol ?? ''} เรียบร้อยแล้ว`
          : `เพิ่มหุ้น ${symbol ?? ''} เข้า Watchlist เรียบร้อยแล้ว`;
    setSymbolToast(message || fallbackText);
    refetch();
  };

  const handleOpenAddTransactionModal = (initialMode = 'transaction') => {
    setAddTxInitialMode(initialMode === 'dividend' ? 'dividend' : 'transaction');
    setShowAddTransaction(true);
  };

  const handleStockLedgerMutated = (msg) => {
    if (msg) setSymbolToast(msg);
    setStockLedgerRefreshTick((prev) => prev + 1);
    refetch();
  };

  const handleNavigateTab = (tabId) => {
    if (!tabId) return;
    setActiveTab(tabId);
    if (tabId !== 'stocks') {
      setSelectedDetailTicker(null);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-200">
      <Header
        userEmail={session?.user?.email ?? ''}
        latestPipelineLog={latestPipelineLog}
        portfolioUpdatedAt={portfolioSummary?.updated_at ?? null}
        refreshing={refreshing}
        onRefresh={refetch}
        onSignOut={handleSignOut}
        isDark={isDark}
        onToggleTheme={onToggleTheme}
        navTabs={MAIN_NAV_TABS}
        activeTab={activeTab}
        onSelectTab={handleNavigateTab}
      />

      <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {activeTab === 'total_wealth' ? (
          <TotalWealthDashboard isDark={isDark} onNavigateTab={handleNavigateTab} />
        ) : activeTab === 'crypto_gold' ? (
          <CryptoGoldView />
        ) : activeTab === 'funds_pvd' ? (
          <RetirementFundsView />
        ) : activeTab === 'coop_insurance' ? (
          <CoopInsuranceView />
        ) : activeTab === 'tax_deduction' ? (
          <TaxDeductionDashboard />
        ) : (
          <div className="space-y-6">
            {/* Sub-tab Bar inside Stocks Tab */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div
                role="tablist"
                aria-label="มุมมองพอร์ตหุ้น"
                className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] p-1"
              >
                {STOCK_SUB_TABS.map((sub) => {
                  const SubIcon = sub.icon;
                  const isSubActive = stockSubTab === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      role="tab"
                      aria-selected={isSubActive}
                      onClick={() => {
                        setStockSubTab(sub.id);
                        if (sub.id !== 'overview') {
                          setSelectedDetailTicker(null);
                        }
                      }}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-xs md:text-sm font-semibold transition-colors duration-150 ${
                        isSubActive
                          ? 'bg-[var(--btn-ink)] text-[var(--btn-on-ink)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <SubIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>{sub.label}</span>
                    </button>
                  );
                })}
              </div>

              {stockSubTab === 'overview' && !selectedDetailStock && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenAddTransactionModal('transaction')}
                    className="btn-pill-ink text-xs md:text-sm"
                  >
                    <span>+ บันทึก ซื้อ/ขาย</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowUpdateCash(true)}
                    className="btn-pill-outline text-xs md:text-sm"
                  >
                    <span>จัดการเงินสดพอร์ต</span>
                  </button>
                </div>
              )}
            </div>

            {stockSubTab === 'transactions' ? (
              <StockTransactionsView
                stocks={allLookupStocks}
                refreshSignal={stockLedgerRefreshTick}
                onOpenAddTransaction={() => handleOpenAddTransactionModal('transaction')}
                onPortfolioMutated={handleStockLedgerMutated}
              />
            ) : stockSubTab === 'dividends' ? (
              <StockDividendsView
                stocks={allLookupStocks}
                refreshSignal={stockLedgerRefreshTick}
                onOpenAddDividend={() => handleOpenAddTransactionModal('dividend')}
                onPortfolioMutated={handleStockLedgerMutated}
              />
            ) : stockSubTab === 'dividend_calendar' ? (
              <StockDividendCalendarView
                stocks={allLookupStocks}
                portfolioSummary={portfolioSummary}
                isDark={isDark}
                refreshSignal={stockLedgerRefreshTick}
                onCalendarMutated={() => handleStockLedgerMutated()}
              />
            ) : selectedDetailStock && !loading ? (
              <StockDetailView
                stock={selectedDetailStock}
                watchlistStocks={detailWatchlistStocks}
                portfolioSummary={portfolioSummary}
                isDark={isDark}
                onSelectStock={handleSwitchDetailStock}
                onBack={() => setSelectedDetailTicker(null)}
              />
            ) : (
              <>
                {/* Global Market Indices Strip */}
                <GlobalMarketIndexStrip
                  marketIndices={portfolioSummary?.market_indices ?? null}
                  selectedMarketFilter={selectedMarket}
                  onSelectMarketFilter={handleSelectIndexMarket}
                />

                {/* Filter Bar */}
                <FilterBar
                  briefingType={briefingType}
                  onBriefingTypeChange={setBriefingType}
                  selectedMarket={selectedMarket}
                  onMarketChange={setSelectedMarket}
                  selectedStatus={selectedStatus}
                  onStatusChange={setSelectedStatus}
                  statusCounts={statusCounts}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  hideNoMajorNews={hideNoMajorNews}
                  onHideNoMajorNewsChange={setHideNoMajorNews}
                  totalCount={selectedStatus === 'closed' ? closedStocks.length : stocks.length}
                  filteredCount={filteredStocks.length}
                  onOpenPortfolioDetail={() => setShowPortfolioDetail(true)}
                  onOpenAddTransaction={() => handleOpenAddTransactionModal('transaction')}
                  onOpenUpdateCash={() => setShowUpdateCash(true)}
                  onOpenAddSymbol={handleOpenAddSymbol}
                  onOpenHistory={() => setShowHistory(true)}
                  exportMenu={
                    <ExportMenu
                      label="Export / Report"
                      compact
                      align="left"
                      getReportData={() => buildStocksTabReport({ stocks, portfolioSummary })}
                    />
                  }
                />

            {/* Error Alert */}
            {error && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-sm text-[#BE123C] dark:border-[#F43F5E]/40 dark:bg-[#F43F5E]/15 dark:text-[#FDA4AF]"
              >
                <div className="flex items-center gap-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>เกิดข้อผิดพลาดในการดึงข้อมูล: {error}</span>
                </div>
                <button
                  type="button"
                  onClick={refetch}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#FECDD3] bg-white px-3 py-1 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2] dark:border-[#F43F5E]/50 dark:bg-[#1E293B] dark:text-[#FDA4AF] dark:hover:bg-[#F43F5E]/20"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>ลองใหม่</span>
                </button>
              </div>
            )}

            {loading ? (
              <DashboardSkeleton />
            ) : (
              <>
                {/* Row 1: Cobalt Minimal Hero Summary Card + Briefing KPIs */}
                <KpiRow
                  stocks={stocks}
                  filteredStocks={filteredStocks}
                  briefingType={briefingType}
                  portfolioTotalsByCurrency={portfolioTotalsByCurrency}
                  portfolioSummary={portfolioSummary}
                  onOpenPortfolioDetail={() => setShowPortfolioDetail(true)}
                  onOpenAddTransaction={() => handleOpenAddTransactionModal('transaction')}
                  onOpenUpdateCash={() => setShowUpdateCash(true)}
                />

                {/* Upcoming XD / Dividends Carousel */}
                <UpcomingDividendsCard
                  upcomingDividends={upcomingDividends}
                  stocks={stocks}
                  portfolioSummary={portfolioSummary}
                  onSelectStock={handleOpenDetail}
                  onOpenDividendCalendar={() => setStockSubTab('dividend_calendar')}
                />

                {/* Row 2: 120-Day Close Price Line Chart (Recharts) */}
                <PriceChartSection
                  stocks={
                    selectedStatus === 'closed'
                      ? stocks
                      : filteredStocks.length > 0
                        ? filteredStocks
                        : stocks
                  }
                  selectedTickerId={activeChartTickerId}
                  topMoverId={topMoverId}
                  onSelectTicker={setSelectedTickerId}
                  portfolioSummary={portfolioSummary}
                  isDark={isDark}
                />

                {/* Row 3: Top 5 Highlights Table + All Stock Briefing Cards View */}
                <HighlightsSection
                  filteredStocks={filteredStocks}
                  selectedTickerId={activeChartTickerId}
                  briefingType={briefingType}
                  portfolioSummary={portfolioSummary}
                  isClosedTab={selectedStatus === 'closed'}
                  onSelectTicker={setSelectedTickerId}
                  onOpenDetail={handleOpenDetail}
                  onOpenModal={(stock) => setModalStockId(stock.id)}
                  onEditStock={handleOpenEditSymbol}
                />
              </>
            )}
              </>
            )}
          </div>
        )}
      </main>

      {/* Full Briefing Detail Modal */}
      <BriefingModal
        stock={modalStock}
        portfolioSummary={portfolioSummary}
        onClose={() => setModalStockId(null)}
      />

      {/* Portfolio Detail Modal */}
      <PortfolioDetailModal
        isOpen={showPortfolioDetail}
        stocks={stocks}
        portfolioSummary={portfolioSummary}
        portfolioYearlyGrowth={portfolioYearlyGrowth}
        portfolioYearlyGrowthError={portfolioYearlyGrowthError}
        isDark={isDark}
        onClose={() => setShowPortfolioDetail(false)}
        onSelectStock={handleSelectPortfolioStock}
        onOpenAddTransaction={() => handleOpenAddTransactionModal('transaction')}
      />

      {/* Add Transaction & Dividend Modal */}
      <AddTransactionModal
        isOpen={showAddTransaction}
        initialMode={addTxInitialMode}
        stocks={allLookupStocks}
        portfolioSummary={portfolioSummary}
        session={session}
        onClose={() => setShowAddTransaction(false)}
        onSuccess={() => {
          setStockLedgerRefreshTick((prev) => prev + 1);
          refetch();
        }}
      />

      {/* Update Cash Modal */}
      <UpdateCashModal
        isOpen={showUpdateCash}
        portfolioSummary={portfolioSummary}
        session={session}
        onClose={() => setShowUpdateCash(false)}
        onSuccess={refetch}
      />

      {/* Manage Symbol Modal (Add / Edit Watchlist Ticker) */}
      <ManageSymbolModal
        isOpen={showManageSymbol}
        stock={editingSymbolStock}
        stocks={stocks}
        session={session}
        onClose={() => {
          setShowManageSymbol(false);
          setEditingSymbolStock(null);
        }}
        onSuccess={handleManageSymbolSuccess}
      />

      {/* Transaction & Dividend History Modal */}
      <HistoryModal
        isOpen={showHistory}
        session={session}
        onClose={() => setShowHistory(false)}
        onDataChanged={handleStockLedgerMutated}
      />

      {/* Success Toast Notification */}
      {symbolToast && (
        <div
          role="status"
          aria-live="polite"
          className="flyout-executive fixed bottom-4 right-4 z-[70] flex max-w-sm items-center gap-2.5 px-4 py-3 text-xs md:text-sm font-semibold text-[var(--color-success)]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--color-success)]" />
          <span className="flex-1 text-[var(--text-primary)]">{symbolToast}</span>
          <button
            type="button"
            onClick={() => setSymbolToast(null)}
            aria-label="ปิดการแจ้งเตือน"
            className="cursor-pointer rounded-full p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-soft)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const { isDark, toggleTheme } = useTheme();
  const [session, setSession] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthChecking(false);
      return undefined;
    }

    let isMounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (isMounted) {
          setSession(data?.session ?? null);
          setAuthChecking(false);
        }
      })
      .catch(() => {
        if (isMounted) {
          setSession(null);
          setAuthChecking(false);
        }
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (isMounted) {
        setSession(nextSession ?? null);
      }
    });

    return () => {
      isMounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <div className="flex items-center gap-2.5 text-sm font-medium text-[var(--text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--brand-primary)]" />
          <span>กำลังตรวจสอบสถานะการเข้าสู่ระบบ...</span>
        </div>
      </div>
    );
  }

  if (!session) {
    return <LoginView isDark={isDark} onToggleTheme={toggleTheme} />;
  }

  return <Dashboard session={session} isDark={isDark} onToggleTheme={toggleTheme} />;
}
