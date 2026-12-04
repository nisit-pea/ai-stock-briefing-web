import { Briefcase, EyeOff, Search, X } from 'lucide-react';
import { MARKET_FILTERS } from '../lib/formatters';

export function FilterBar({
  briefingType,
  onBriefingTypeChange,
  selectedMarket,
  onMarketChange,
  searchQuery,
  onSearchChange,
  hideNoMajorNews,
  onHideNoMajorNewsChange,
  totalCount,
  filteredCount,
  onOpenPortfolioDetail,
}) {
  return (
    <section
      aria-label="ตัวกรองข้อมูลหุ้น"
      className="card-executive flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between"
    >
      {/* Left: Briefing Type + Market Filter */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Briefing Type Segmented Control */}
        <div
          role="group"
          aria-label="ประเภทรายงาน"
          className="inline-flex rounded border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 dark:border-[#334155] dark:bg-[#0F172A]"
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
                className={`cursor-pointer rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#0284C7] text-white shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]'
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
                className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#0284C7] bg-[#0284C7] text-white'
                    : 'border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1] hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1] dark:hover:border-[#475569] dark:hover:bg-[#334155]/70 dark:hover:text-[#F8FAFC]'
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
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#BAE6FD] bg-[#E0F2FE] px-3 py-1.5 text-xs font-semibold text-[#0369A1] transition-colors hover:border-[#0284C7] hover:bg-[#0284C7] hover:text-white focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 dark:border-[#0284C7]/50 dark:bg-[#0284C7]/20 dark:text-[#38BDF8] dark:hover:border-[#0284C7] dark:hover:bg-[#0284C7] dark:hover:text-white dark:focus:ring-offset-[#111827]"
          >
            <Briefcase className="h-3.5 w-3.5" />
            <span>Portfolio Detail</span>
          </button>
        )}
      </div>

      {/* Right: Search + Hide No Major News Toggle */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 sm:w-64 sm:flex-initial">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8] dark:text-[#64748B]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ค้นหา Symbol หรือชื่อบริษัท..."
            aria-label="ค้นหาชื่อหุ้นหรือ Symbol"
            className="input-executive w-full py-1.5 pl-8 pr-8 text-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="ล้างคำค้นหา"
              className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-[#94A3B8] hover:text-[#0F172A] dark:text-[#64748B] dark:hover:text-[#F8FAFC]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Toggle: ซ่อนหุ้นที่ไม่มีข่าวสำคัญ */}
        <label className="inline-flex cursor-pointer select-none items-center gap-2 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:border-[#CBD5E1] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#CBD5E1] dark:hover:border-[#475569]">
          <input
            type="checkbox"
            checked={hideNoMajorNews}
            onChange={(e) => onHideNoMajorNewsChange(e.target.checked)}
            className="h-3.5 w-3.5 cursor-pointer rounded border-[#CBD5E1] accent-[#0284C7] dark:border-[#475569]"
          />
          <EyeOff className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
          <span>ซ่อนหุ้นที่ไม่มีข่าวสำคัญ</span>
        </label>

        <span className="text-[11px] font-medium text-[#64748B] tabular-nums dark:text-[#94A3B8]">
          แสดง {filteredCount} / {totalCount} ตัว
        </span>
      </div>
    </section>
  );
}
