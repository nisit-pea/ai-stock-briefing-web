import { Activity, BarChart3, Clock, LogOut, RefreshCw } from 'lucide-react';
import { formatDateTimeTH, getPipelineStatusMeta } from '../lib/formatters';

export function Header({
  userEmail,
  latestPipelineLog,
  refreshing,
  onRefresh,
  onSignOut,
}) {
  const statusMeta = getPipelineStatusMeta(latestPipelineLog?.status);
  const pipelineTimestamp = latestPipelineLog?.finished_at ?? latestPipelineLog?.started_at ?? null;
  const newsCount = latestPipelineLog?.news_fetched_count ?? null;

  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#BAE6FD] bg-[#E0F2FE] text-[#0284C7]">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-base font-bold leading-tight tracking-tight text-[#0F172A] sm:text-lg">
              AI Global Stock Briefing
            </h1>
            <p className="text-[11px] font-medium tracking-wide text-[#64748B]">
              Executive Financial Intelligence Dashboard
            </p>
          </div>
        </div>

        {/* Pipeline Status + Controls */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Pipeline Run Status Pill */}
          <div
            className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs"
            title={
              latestPipelineLog?.error_message
                ? `Error: ${latestPipelineLog.error_message}`
                : latestPipelineLog?.job_name
                  ? `Job: ${latestPipelineLog.job_name}${latestPipelineLog?.market_group ? ` (${latestPipelineLog.market_group})` : ''}`
                  : 'Pipeline status'
            }
          >
            <Activity className="h-3.5 w-3.5 text-[#64748B]" />
            <span className="font-medium text-[#64748B]">Pipeline:</span>
            {latestPipelineLog ? (
              <>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusMeta.bg} ${statusMeta.text} ${statusMeta.border}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
                  <span>{statusMeta.label}</span>
                </span>
                <span className="hidden items-center gap-1 text-[11px] text-[#475569] tabular-nums sm:inline-flex">
                  <Clock className="h-3 w-3 text-[#94A3B8]" />
                  {formatDateTimeTH(pipelineTimestamp)}
                </span>
                {newsCount !== null && (
                  <span className="hidden border-l border-[#E2E8F0] pl-2 text-[11px] text-[#64748B] tabular-nums md:inline">
                    ข่าวดึงเข้า {newsCount} รายการ
                  </span>
                )}
              </>
            ) : (
              <span className="text-[11px] text-[#64748B]">ยังไม่มีประวัติการรัน</span>
            )}
          </div>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#CBD5E1] hover:bg-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#0284C7] ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'กำลังอัปเดต...' : 'รีเฟรช'}</span>
          </button>

          {/* User + Sign Out */}
          <div className="flex items-center gap-2 border-l border-[#E2E8F0] pl-2 sm:pl-3">
            {userEmail && (
              <span className="hidden max-w-[180px] truncate text-xs text-[#64748B] lg:inline">
                {userEmail}
              </span>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#475569] transition-colors hover:border-[#FECDD3] hover:bg-[#FFF1F2] hover:text-[#BE123C] focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
