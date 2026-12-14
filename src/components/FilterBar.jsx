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
      className="card-executive flex flex-col gap-3.5 p-4 sm:p-5"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Briefing Type + Market Filter + Quick Pill Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Briefing Type Capsule Segmented Control */}
          <div
            role="group"
            aria-label="ประเภทรายงาน"
            className="inline-flex rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] p-0.5"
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
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs md:text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-[var(--btn-ink)] text-[var(--btn-on-ink)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
                  className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs md:text-sm font-semibold transition-colors ${
                    active
                      ? 'border-transparent bg-[var(--brand-primary)] text-white'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-soft)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {market}
                </button>
              );
            })}
          </div>

          {/* Action Pills */}
          {onOpenPortfolioDetail && (
            <button
              type="button"
              onClick={onOpenPortfolioDetail}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-3.5 py-1.5 text-xs md:text-sm font-semibold text-[var(--brand-primary)] transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--brand-primary)] hover:text-white"
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span>Portfolio Detail</span>
            </button>
          )}

          {onOpenAddTransaction && (
            <button
              type="button"
              onClick={onOpenAddTransaction}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--brand-primary)] px-3.5 py-1.5 text-xs md:text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-deep)]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>บันทึก Transaction</span>
            </button>
          )}

          {onOpenUpdateCash && (
            <button
              type="button"
              onClick={onOpenUpdateCash}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-1.5 text-xs md:text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-soft)]"
            >
              <Wallet className="h-3.5 w-3.5 text-[var(--color-success)]" />
              <span>แก้ไขเงินสด</span>
            </button>
          )}

          {onOpenAddSymbol && (
            <button
              type="button"
              onClick={onOpenAddSymbol}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-1.5 text-xs md:text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>เพิ่มหุ้น</span>
            </button>
          )}

          {onOpenHistory && (
            <button
              type="button"
              onClick={onOpenHistory}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-1.5 text-xs md:text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-soft)]"
            >
              <History className="h-3.5 w-3.5" />
              <span>ประวัติ</span>
            </button>
          )}

          {/* Export / Report Dropdown (preserved untouched) */}
          {exportMenu}
        </div>

        {/* Right: Capsule Search Pill + Hide No Major News Toggle */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 sm:w-64 sm:flex-initial">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="ค้นหา Symbol หรือชื่อบริษัท..."
              aria-label="ค้นหาชื่อหุ้นหรือ Symbol"
              className="w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] py-2 pl-9 pr-8 text-xs md:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--brand-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-ring)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="ล้างคำค้นหา"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-full p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <label className="inline-flex cursor-pointer select-none items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-3.5 py-1.5 text-xs md:text-sm font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-input)] hover:text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={hideNoMajorNews}
              onChange={(e) => onHideNoMajorNewsChange(e.target.checked)}
              className="h-3.5 w-3.5 cursor-pointer rounded accent-[var(--brand-primary)]"
            />
            <EyeOff className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span>ซ่อนหุ้นที่ไม่มีข่าวสำคัญ</span>
          </label>

          <span className="text-xs md:text-sm font-medium text-[var(--text-muted)] tabular-nums">
            แสดง {filteredCount} / {totalCount} ตัว
          </span>
        </div>
      </div>

      {/* Status Filter Capsule Tabs (All / Holding / Watchlist / Closed) */}
      {onStatusChange && (
        <div
          role="tablist"
          aria-label="กรองตามสถานะหุ้น"
          className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-hairline)] pt-3"
        >
          <span className="mr-1 text-xs font-semibold text-[var(--text-muted)]">
            สถานะ:
          </span>
          {statusTabs.map((tab) => {
            const active = selectedStatus === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onStatusChange(tab.key)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs md:text-sm font-semibold transition-colors tabular-nums ${
                  active
                    ? 'border-transparent bg-[var(--btn-ink)] text-[var(--btn-on-ink)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-soft)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none ${
                    active
                      ? 'bg-[var(--btn-on-ink)]/15 text-[var(--btn-on-ink)]'
                      : 'bg-[var(--bg-surface-soft)] text-[var(--text-muted)]'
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
