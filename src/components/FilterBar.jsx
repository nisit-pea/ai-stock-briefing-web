import { Briefcase, EyeOff, History, Plus, Search, Wallet, X } from 'lucide-react';
import { MARKET_FILTERS } from '../lib/formatters';

export function FilterBar({
  briefingType,
  onBriefingTypeChange,
  selectedMarket,
  onMarketChange,
  selectedStatus = 'all',
  onStatusChange,
  statusCounts = null,
  searchQuery,
  onSearchChange,
  hideNoMajorNews,
  onHideNoMajorNewsChange,
  totalCount,
  filteredCount,
  onOpenPortfolioDetail,
  onOpenAddTransaction,
  onOpenUpdateCash,
  onOpenAddSymbol,
  onOpenHistory,
  exportMenu = null,
}) {
  const statusTabs = [
    { key: 'all', label: 'ทั้งหมด', count: statusCounts?.all ?? totalCount },
    { key: 'holding', label: 'Holding', count: statusCounts?.holding ?? 0 },
    { key: 'watchlist', label: 'Watchlist', count: statusCounts?.watchlist ?? 0 },
    { key: 'closed', label: 'Closed', count: statusCounts?.closed ?? 0 },
  ];

  return (
    <section
      aria-label="ตัวกรองข้อมูลหุ้น"
      className="card-executive flex flex-col gap-3 p-4"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      {/* Left: Briefing Type + Market Filter */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Briefing Type Segmented Control */}
        <div
          role="group"
          aria-label="ประเภทรายงาน"
          className="inline-flex rounded border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800/80"
        >
          {[
            { value: 'daily', label: 'Daily (รายวัน)' },
            { value: 'weekly', label: 'Weekly (รายสัปดาห์)' },
          ].map((option) => {
            const active = briefingType === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => onBriefingTypeChange(option.value)}
                className={`cursor-pointer rounded px-3 py-1.5 text-xs md:text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#0284C7] text-white shadow-xs dark:bg-sky-500'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-50'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {/* Market Filter Pills */}
        <div role="group" aria-label="กรองตามตลาด" className="flex flex-wrap items-center gap-1.5">
          {MARKET_FILTERS.map((market) => {
            const active = selectedMarket === market;
            return (
              <button
                key={market}
                type="button"
                onClick={() => onMarketChange(market)}
                className={`cursor-pointer rounded-full border px-3 py-1 text-xs md:text-sm font-semibold transition-colors ${
                  active
                    ? 'border-[#0284C7] bg-[#0284C7] text-white dark:border-sky-500 dark:bg-sky-500'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-700'
                }`}
              >
                {market}
              </button>
            );
          })}
        </div>

        {/* Portfolio Detail Shortcut Button */}
        {onOpenPortfolioDetail && (
          <button
            type="button"
            onClick={onOpenPortfolioDetail}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#BAE6FD] bg-[#E0F2FE] px-3 py-1.5 text-xs md:text-sm font-semibold text-[#0369A1] transition-colors hover:border-[#0284C7] hover:bg-[#0284C7] hover:text-white focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:border-sky-500 dark:hover:bg-sky-500 dark:hover:text-white dark:focus:ring-offset-[#111827]"
          >
            <Briefcase className="h-3.5 w-3.5" />
            <span>Portfolio Detail</span>
          </button>
        )}

        {/* Add Transaction / Dividend Button */}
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

        {/* Update Cash Button */}
        {onOpenUpdateCash && (
          <button
            type="button"
            onClick={onOpenUpdateCash}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs md:text-sm font-semibold text-emerald-700 transition-colors hover:border-emerald-600 hover:bg-emerald-600 hover:text-white focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:border-emerald-500 dark:hover:bg-emerald-500 dark:hover:text-white dark:focus:ring-offset-[#111827]"
          >
            <Wallet className="h-3.5 w-3.5" />
            <span>แก้ไขเงินสด</span>
          </button>
        )}

        {/* Add Symbol Button */}
        {onOpenAddSymbol && (
          <button
            type="button"
            onClick={onOpenAddSymbol}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs md:text-sm font-semibold text-slate-800 transition-colors hover:border-[#0284C7] hover:bg-[#F0F9FF] hover:text-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-sky-400 dark:hover:bg-sky-500/20 dark:hover:text-sky-300 dark:focus:ring-offset-[#111827]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>เพิ่มหุ้น</span>
          </button>
        )}

        {/* Transaction & Dividend History Button */}
        {onOpenHistory && (
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs md:text-sm font-semibold text-slate-800 transition-colors hover:border-[#0284C7] hover:bg-[#F0F9FF] hover:text-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-sky-400 dark:hover:bg-sky-500/20 dark:hover:text-sky-300 dark:focus:ring-offset-[#111827]"
          >
            <History className="h-3.5 w-3.5" />
            <span>ประวัติ</span>
          </button>
        )}

        {/* Export / Report Dropdown */}
        {exportMenu}
      </div>

      {/* Right: Search + Hide No Major News Toggle */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 sm:w-64 sm:flex-initial">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ค้นหา Symbol หรือชื่อบริษัท..."
            aria-label="ค้นหาชื่อหุ้นหรือ Symbol"
            className="input-executive w-full py-1.5 pl-8 pr-8 text-xs md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="ล้างคำค้นหา"
              className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Toggle: ซ่อนหุ้นที่ไม่มีข่าวสำคัญ */}
        <label className="inline-flex cursor-pointer select-none items-center gap-2 rounded border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs md:text-sm font-medium text-slate-700 transition-colors hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-slate-600">
          <input
            type="checkbox"
            checked={hideNoMajorNews}
            onChange={(e) => onHideNoMajorNewsChange(e.target.checked)}
            className="h-3.5 w-3.5 cursor-pointer rounded border-slate-300 accent-[#0284C7] dark:border-slate-600 dark:accent-sky-500"
          />
          <EyeOff className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
          <span>ซ่อนหุ้นที่ไม่มีข่าวสำคัญ</span>
        </label>

        <span className="text-xs md:text-sm font-medium text-slate-600 tabular-nums dark:text-slate-400">
          แสดง {filteredCount} / {totalCount} ตัว
        </span>
      </div>
      </div>

      {/* Status Filter Tabs (All / Holding / Watchlist / Closed) */}
      {onStatusChange && (
        <div
          role="tablist"
          aria-label="กรองตามสถานะหุ้น"
          className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800"
        >
          <span className="mr-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
            สถานะ:
          </span>
          {statusTabs.map((tab) => {
            const active = selectedStatus === tab.key;
            const isClosed = tab.key === 'closed';
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onStatusChange(tab.key)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs md:text-sm font-semibold transition-colors tabular-nums ${
                  active
                    ? isClosed
                      ? 'border-slate-700 bg-slate-700 text-white dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900'
                      : 'border-[#0284C7] bg-[#0284C7] text-white dark:border-sky-500 dark:bg-sky-500'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:text-slate-50'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none ${
                    active
                      ? isClosed
                        ? 'bg-white/20 text-white dark:bg-slate-900/15 dark:text-slate-900'
                        : 'bg-white/20 text-white'
                      : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
