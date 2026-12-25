import { BarChart3, LogOut, Moon, RefreshCw, Sun } from 'lucide-react';
import { formatDateTimeTH, getPipelineStatusMeta } from '../lib/formatters';

export function Header({
  userEmail,
  latestPipelineLog,
  portfolioUpdatedAt = null,
  refreshing,
  onRefresh,
  onSignOut,
  isDark = false,
  onToggleTheme,
  navTabs = [],
  activeTab = '',
  onSelectTab,
}) {
  const statusMeta = getPipelineStatusMeta(latestPipelineLog?.status);
  const pipelineTimestamp =
    latestPipelineLog?.finished_at ?? latestPipelineLog?.started_at ?? null;
  const newsCount = latestPipelineLog?.news_fetched_count ?? null;

  const pipelineTooltip =
    latestPipelineLog || portfolioUpdatedAt
      ? [
          portfolioUpdatedAt
            ? `อัปเดตล่าสุด ${formatDateTimeTH(portfolioUpdatedAt)} น.`
            : null,
          latestPipelineLog ? `Pipeline: ${statusMeta.label}` : null,
          pipelineTimestamp ? `รอบล่าสุด ${formatDateTimeTH(pipelineTimestamp)} น.` : null,
          newsCount !== null ? `ข่าว ${newsCount} รายการ` : null,
          latestPipelineLog?.error_message
            ? `Error: ${latestPipelineLog.error_message}`
            : null,
        ]
          .filter(Boolean)
          .join(' • ')
      : 'รีเฟรชข้อมูล';

  const renderPillTab = (tab) => {
    const Icon = tab.icon;
    const isActive = activeTab === tab.id;
    return (
      <button
        key={tab.id}
        type="button"
        aria-current={isActive ? 'page' : undefined}
        onClick={() => onSelectTab?.(tab.id)}
        className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] ${
          isActive
            ? 'border border-transparent bg-[var(--btn-ink)] text-[var(--btn-on-ink)]'
            : 'border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-soft)] hover:text-[var(--text-primary)]'
        }`}
      >
        {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
        <span>{tab.label}</span>
      </button>
    );
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] transition-colors duration-200">
      {/* Primary 64px Sticky Bar */}
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Left: Brand Logo + TOTAL WEALTH */}
        <button
          type="button"
          onClick={() => onSelectTab?.('total_wealth')}
          className="flex shrink-0 cursor-pointer items-center gap-2.5 rounded-full py-1 pr-2 text-left transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-primary)] text-white">
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="font-display text-sm font-bold tracking-[0.06em] text-[var(--text-primary)] sm:text-base">
            TOTAL WEALTH
          </span>
        </button>

        {/* Center: Desktop Pill Tabs (>= 1280px) */}
        {navTabs.length > 0 && (
          <nav
            aria-label="เมนูหลัก"
            className="hidden min-w-0 flex-1 items-center justify-center gap-1.5 overflow-x-auto px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden xl:flex"
          >
            {navTabs.map(renderPillTab)}
          </nav>
        )}

        {/* Right: Refresh + Circular Theme Toggle (40x40) + Account / Sign Out */}
        <div className="flex shrink-0 items-center gap-2">
          {/* Refresh + Subtle Pipeline Status Indicator */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            title={pipelineTooltip}
            aria-label={refreshing ? 'กำลังอัปเดตข้อมูล' : 'รีเฟรชข้อมูล'}
            className="relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-surface-soft)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] disabled:cursor-not-allowed disabled:opacity-55"
          >
            <RefreshCw
              className={`h-4 w-4 text-[var(--brand-primary)] ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {latestPipelineLog && (
              <span
                className={`absolute right-2 top-2 h-2 w-2 rounded-full ring-2 ring-[var(--bg-canvas)] ${statusMeta.dot}`}
                aria-hidden="true"
              />
            )}
          </button>

          {/* Circular Light / Dark Theme Toggle (40px x 40px) */}
          {typeof onToggleTheme === 'function' && (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'สลับเป็น Light Mode' : 'สลับเป็น Dark Mode'}
              title={isDark ? 'สลับเป็น Light Mode' : 'สลับเป็น Dark Mode'}
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-input)] hover:bg-[var(--bg-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]"
            >
              {isDark ? (
                <Sun className="h-[18px] w-[18px] text-[#F7B928]" aria-hidden="true" />
              ) : (
                <Moon className="h-[18px] w-[18px] text-[var(--text-primary)]" aria-hidden="true" />
              )}
            </button>
          )}

          {/* Account / Sign Out Capsule Button */}
          <button
            type="button"
            onClick={onSignOut}
            title={userEmail ? `ออกจากระบบ (${userEmail})` : 'ออกจากระบบ'}
            aria-label="ออกจากระบบ"
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm font-semibold text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--color-critical)]/40 hover:bg-[var(--color-critical)]/10 hover:text-[var(--color-critical)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] sm:px-4"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>

      {/* Responsive Mobile & Tablet Horizontal Pill Tabs (< 1280px) */}
      {navTabs.length > 0 && (
        <nav
          aria-label="เมนูหลักมือถือ"
          className="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] xl:hidden"
        >
          <div className="mx-auto flex max-w-[1440px] items-center gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:px-6 lg:px-8">
            {navTabs.map(renderPillTab)}
          </div>
        </nav>
      )}
    </header>
  );
}
