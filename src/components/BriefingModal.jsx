import { useEffect } from 'react';
import {
  Briefcase,
  Calendar,
  ExternalLink,
  FileText,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  formatDateTH,
  formatDateTimeTH,
  formatNumber,
  formatPercent,
  formatPrice,
  normalizeReferences,
  toFiniteNumber,
} from '../lib/formatters';
import {
  computeStockPositionMetrics,
  formatApproxLocalCost,
  formatThbAmount,
} from '../utils/portfolioCalculations';
import { DeltaPill, MarketBadge, SentimentBadge } from './Badges';

export function BriefingModal({ stock, portfolioSummary = null, onClose }) {
  useEffect(() => {
    if (!stock) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [stock, onClose]);

  if (!stock) return null;

  const briefing = stock?.briefing ?? null;
  const headline = briefing?.headline_th?.trim() || 'ไม่มีข่าวสำคัญ';
  const developments = stock?.keyDevelopments ?? [];
  const analystView = briefing?.analyst_view_th?.trim() || null;
  const actionNote = briefing?.portfolio_action_note_th?.trim() || null;
  const bullCase = briefing?.bull_case_th?.trim() || null;
  const bearCase = briefing?.bear_case_th?.trim() || null;
  const references = normalizeReferences(briefing?.references_json);
  const rawUpside = toFiniteNumber(stock?.target_upside);
  const targetUpside = rawUpside !== null && rawUpside > 0 ? rawUpside : null;
  const rawDownside = toFiniteNumber(stock?.target_downside);
  const targetDownside = rawDownside !== null && rawDownside > 0 ? rawDownside : null;
  const pos = computeStockPositionMetrics(stock, { portfolioSummary });
  const approxLocalAvgCost = formatApproxLocalCost(pos.avgCostLocal, pos.currency);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="briefing-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/25 p-4 backdrop-blur-[4px] dark:bg-black/60 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-executive flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] px-6 py-4 dark:border-[#334155]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="briefing-modal-title"
                className="font-display text-xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]"
              >
                {stock.symbol}
              </h2>
              <MarketBadge market={stock.market} />
              <SentimentBadge sentiment={briefing?.sentiment} />
              {briefing?.briefing_type && (
                <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#94A3B8]">
                  {briefing.briefing_type}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-[#475569] dark:text-[#CBD5E1]">
              {stock.company_name ?? '—'}
              {stock.sector ? ` • ${stock.sector}` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="cursor-pointer rounded p-1.5 text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F8FAFC]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Price & Position Strip */}
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 tabular-nums dark:border-[#334155] dark:bg-[#0F172A] sm:grid-cols-4">
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                ราคาปิดล่าสุด
              </span>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {formatPrice(stock.latestClose, stock.currency)}
                </span>
                <DeltaPill valuePct={stock.change1dPct} size="sm" />
              </div>
            </div>
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                ต้นทุนเฉลี่ย (Avg Cost)
              </span>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                <span className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  {pos.avgCostThb !== null ? formatThbAmount(pos.avgCostThb) : '-'}
                </span>
                {pos.avgCostThb !== null &&
                  (pos.pnlPct !== null ? (
                    <span
                      className={`text-xs font-semibold ${
                        pos.pnlPct >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'
                      }`}
                    >
                      ({formatPercent(pos.pnlPct)})
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-[#94A3B8] dark:text-[#64748B]">
                      (-)
                    </span>
                  ))}
              </div>
              {approxLocalAvgCost && (
                <span className="mt-0.5 block text-[11px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                  {approxLocalAvgCost}
                </span>
              )}
            </div>
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                เป้าหมาย (Up / Down)
              </span>
              <div className="mt-1 space-y-0.5 text-sm font-semibold">
                <span className="block text-[#047857] dark:text-[#34D399]">
                  Up:{' '}
                  {targetUpside !== null
                    ? formatPrice(targetUpside, stock.currency)
                    : '—'}
                </span>
                <span className="block text-[#C2410C] dark:text-[#FB923C]">
                  Down:{' '}
                  {targetDownside !== null
                    ? formatPrice(targetDownside, stock.currency)
                    : '—'}
                </span>
              </div>
            </div>
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                จำนวนหุ้นที่ถือ
              </span>
              <span className="mt-1 block text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {stock.holding_amount !== null ? formatNumber(stock.holding_amount, 2) : '—'}
              </span>
            </div>
          </div>

          {/* Headline */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider">
                <FileText className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
                พาดหัวข่าวสำคัญ
              </span>
              {briefing?.briefing_date && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar className="h-3.5 w-3.5 text-[#94A3B8]" />
                  {formatDateTH(briefing.briefing_date)}
                </span>
              )}
            </div>
            <h3 className="font-display text-lg font-bold leading-snug text-[#0F172A] dark:text-[#F8FAFC]">
              {headline}
            </h3>
          </div>

          {/* Key Developments */}
          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              ประเด็นพัฒนาการสำคัญ (Key Developments)
            </h4>
            {developments.length > 0 ? (
              <ul className="space-y-2 rounded-lg border border-[#E2E8F0] bg-white p-4 text-sm leading-relaxed text-[#1E293B] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0]">
                {developments.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0284C7] dark:bg-[#38BDF8]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-lg border border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#64748B] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#94A3B8]">
                ไม่มีรายการประเด็นข่าวสำคัญเพิ่มเติมในรอบรายงานนี้
              </p>
            )}
          </div>

          {/* Analyst View */}
          {analystView && (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#334155] dark:bg-[#0F172A]">
              <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#CBD5E1]">
                <Sparkles className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
                ความเห็นนักวิเคราะห์ (Analyst View)
              </h4>
              <p className="whitespace-pre-line text-sm leading-relaxed text-[#1E293B] dark:text-[#E2E8F0]">
                {analystView}
              </p>
            </div>
          )}

          {/* Portfolio Action Note */}
          {actionNote && (
            <div className="rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] p-4 dark:border-[#0284C7]/40 dark:bg-[#0284C7]/15">
              <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#0369A1] dark:text-[#38BDF8]">
                <Briefcase className="h-3.5 w-3.5" />
                แนวทางบริหารพอร์ต (Portfolio Action Note)
              </h4>
              <p className="whitespace-pre-line text-sm leading-relaxed text-[#0C4A6E] dark:text-[#BAE6FD]">
                {actionNote}
              </p>
            </div>
          )}

          {/* Bull & Bear Case (if present in DB) */}
          {(bullCase || bearCase) && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {bullCase && (
                <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5]/70 p-4 dark:border-[#10B981]/35 dark:bg-[#10B981]/15">
                  <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#047857] dark:text-[#34D399]">
                    <TrendingUp className="h-3.5 w-3.5" />
                    มุมมองเชิงบวก (Bull Case)
                  </h4>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-[#065F46] dark:text-[#A7F3D0]">
                    {bullCase}
                  </p>
                </div>
              )}
              {bearCase && (
                <div className="rounded-lg border border-[#FECDD3] bg-[#FFF1F2]/70 p-4 dark:border-[#F43F5E]/35 dark:bg-[#F43F5E]/15">
                  <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#BE123C] dark:text-[#FB7185]">
                    <TrendingDown className="h-3.5 w-3.5" />
                    ความเสี่ยงที่ต้องระวัง (Bear Case)
                  </h4>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-[#881337] dark:text-[#FECDD3]">
                    {bearCase}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* References (if present in DB) */}
          {references.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                แหล่งอ้างอิง ({references.length})
              </h4>
              <ul className="space-y-1.5 text-xs">
                {references.map((ref, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-[#475569] dark:text-[#CBD5E1]">
                    <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#94A3B8] dark:text-[#64748B]" />
                    {ref.url ? (
                      <a
                        href={ref.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="break-all text-[#0284C7] hover:underline dark:text-[#38BDF8]"
                      >
                        {ref.title}
                        {ref.source ? ` (${ref.source})` : ''}
                      </a>
                    ) : (
                      <span>
                        {ref.title}
                        {ref.source ? ` (${ref.source})` : ''}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-3 text-[11px] text-[#64748B] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#94A3B8]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
            {briefing?.model_name && <span>Model: {briefing.model_name}</span>}
            {briefing?.created_at && <span>สร้างเมื่อ: {formatDateTimeTH(briefing.created_at)}</span>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded bg-[#0284C7] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0369A1]"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
