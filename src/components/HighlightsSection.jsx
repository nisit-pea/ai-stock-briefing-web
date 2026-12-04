import { useMemo, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  FileText,
  Inbox,
  LayoutGrid,
  LineChart,
  List,
  Sparkles,
} from 'lucide-react';
import {
  formatDateTH,
  formatPercent,
  formatPrice,
  toFiniteNumber,
} from '../lib/formatters';
import {
  computeStockPositionMetrics,
  formatApproxLocalCost,
  formatThbAmount,
} from '../utils/portfolioCalculations';
import { DeltaPill, MarketBadge, SentimentBadge } from './Badges';

const MAX_HIGHLIGHT_ROWS = 5;

export function HighlightsSection({
  filteredStocks,
  selectedTickerId,
  briefingType,
  portfolioSummary = null,
  onSelectTicker,
  onOpenDetail,
  onOpenModal,
}) {
  const [viewMode, setViewMode] = useState('table'); // 'table' (Top 5 Highlights) | 'cards' (All Stock Cards)

  // Prioritize stocks with material news, then latest briefing date, then strongest 1D price move
  const highlightRows = useMemo(() => {
    const sorted = [...filteredStocks].sort((a, b) => {
      if (a.hasMaterialNews !== b.hasMaterialNews) {
        return a.hasMaterialNews ? -1 : 1;
      }
      const dateA = a?.briefing?.briefing_date ?? '';
      const dateB = b?.briefing?.briefing_date ?? '';
      if (dateA !== dateB) {
        return String(dateB).localeCompare(String(dateA));
      }
      const moveA = Math.abs(toFiniteNumber(a?.change1dPct) ?? -1);
      const moveB = Math.abs(toFiniteNumber(b?.change1dPct) ?? -1);
      if (moveA !== moveB) return moveB - moveA;
      return String(a?.symbol ?? '').localeCompare(String(b?.symbol ?? ''));
    });
    return sorted.slice(0, MAX_HIGHLIGHT_ROWS);
  }, [filteredStocks]);

  return (
    <section aria-label="ไฮไลท์ข่าวหุ้นและความเห็นนักวิเคราะห์" className="card-executive overflow-hidden">
      {/* Section Header */}
      <div className="flex flex-col gap-3 border-b border-[#E2E8F0] px-5 py-4 dark:border-[#334155] sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-base font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-lg">
              {viewMode === 'table'
                ? 'Highlight ข่าวหุ้น & ความเห็นนักวิเคราะห์'
                : 'การ์ดสรุปข้อมูลหุ้นรายตัวทั้งหมด'}
            </h2>
            <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-semibold text-[#475569] tabular-nums dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]">
              {viewMode === 'table'
                ? `Top ${highlightRows.length} จาก ${filteredStocks.length}`
                : `${filteredStocks.length} รายการ`}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
            คลิกที่รายการหุ้นเพื่อซิงก์เปลี่ยนกราฟราคา 120 วันด้านบน หรือกดปุ่มเพื่ออ่านบทวิเคราะห์ฉบับเต็ม (
            {briefingType === 'weekly' ? 'รายสัปดาห์' : 'รายวัน'})
          </p>
        </div>

        {/* View Mode Switcher */}
        <div
          role="group"
          aria-label="รูปแบบการแสดงผล"
          className="inline-flex self-start rounded border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 dark:border-[#334155] dark:bg-[#0F172A] sm:self-auto"
        >
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
              viewMode === 'table'
                ? 'bg-[#0284C7] text-white'
                : 'text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            <span>ตาราง Highlight (5)</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
              viewMode === 'cards'
                ? 'bg-[#0284C7] text-white'
                : 'text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>การ์ดทั้งหมด ({filteredStocks.length})</span>
          </button>
        </div>
      </div>

      {/* Empty State */}
      {filteredStocks.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
          <Inbox className="mb-3 h-9 w-9 text-[#94A3B8] dark:text-[#64748B]" />
          <p className="text-sm font-semibold text-[#334155] dark:text-[#E2E8F0]">ไม่พบหุ้นที่ตรงกับเงื่อนไขตัวกรอง</p>
          <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
            ลองเปลี่ยนตลาด ล้างคำค้นหา หรือปิดตัวเลือก “ซ่อนหุ้นที่ไม่มีข่าวสำคัญ”
          </p>
        </div>
      ) : viewMode === 'table' ? (
        /* ROW 3 DEFAULT: Top 5 Highlights Table */
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#94A3B8]">
                <th className="px-5 py-3 sm:px-6">หุ้น / ตลาด</th>
                <th className="px-4 py-3 text-right">ราคาล่าสุด / 1D</th>
                <th className="px-4 py-3 text-right">ต้นทุน / เป้าหมาย</th>
                <th className="px-4 py-3">แนวโน้ม</th>
                <th className="px-4 py-3">พาดหัวข่าว & ความเห็นนักวิเคราะห์</th>
                <th className="px-5 py-3 text-right sm:px-6">รายละเอียด</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-sm dark:divide-[#1E293B]">
              {highlightRows.map((stock) => {
                const isSelected = stock.id === selectedTickerId;
                const headline = stock?.briefing?.headline_th?.trim() || 'ไม่มีข่าวสำคัญ';
                const analystView = stock?.briefing?.analyst_view_th?.trim() || null;
                const rawUpside = toFiniteNumber(stock?.target_upside);
                const targetUpside = rawUpside !== null && rawUpside > 0 ? rawUpside : null;
                const rawDownside = toFiniteNumber(stock?.target_downside);
                const targetDownside = rawDownside !== null && rawDownside > 0 ? rawDownside : null;
                const pos = computeStockPositionMetrics(stock, { portfolioSummary });
                const approxLocalAvgCost = formatApproxLocalCost(
                  pos.avgCostLocal,
                  pos.currency
                );

                return (
                  <tr
                    key={stock.id}
                    onClick={() => (onOpenDetail ? onOpenDetail(stock) : onSelectTicker(stock.id))}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#F0F9FF]/80 dark:bg-[#0284C7]/15'
                        : 'bg-white hover:bg-[#F8FAFC] dark:bg-[#111827] dark:hover:bg-[#1E293B]/60'
                    }`}
                  >
                    {/* Symbol / Market / Company */}
                    <td
                      className={`px-5 py-3.5 align-top sm:px-6 ${
                        isSelected
                          ? 'border-l-2 border-l-[#0284C7] dark:border-l-[#38BDF8]'
                          : 'border-l-2 border-l-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-display font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {stock.symbol}
                        </span>
                        <MarketBadge market={stock.market} />
                      </div>
                      <p className="mt-0.5 max-w-[190px] truncate text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {stock.company_name ?? '—'}
                      </p>
                      {stock?.briefing?.briefing_date && (
                        <p className="mt-1 text-[11px] text-[#94A3B8] tabular-nums dark:text-[#64748B]">
                          {formatDateTH(stock.briefing.briefing_date)}
                        </p>
                      )}
                    </td>

                    {/* Latest Close & 1D % */}
                    <td className="px-4 py-3.5 text-right align-top tabular-nums">
                      <div className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {formatPrice(stock.latestClose, stock.currency)}
                      </div>
                      <div className="mt-1 flex justify-end">
                        <DeltaPill valuePct={stock.change1dPct} size="sm" />
                      </div>
                    </td>

                    {/* Avg Cost / Target Upside & Downside */}
                    <td className="px-4 py-3.5 text-right align-top text-xs tabular-nums">
                      <div className="text-[#475569] dark:text-[#CBD5E1]">
                        <span className="text-[#94A3B8] dark:text-[#64748B]">ทุน: </span>
                        <span className="font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                          {pos.avgCostThb !== null ? formatThbAmount(pos.avgCostThb) : '-'}
                        </span>
                        {pos.avgCostThb !== null &&
                          (pos.pnlPct !== null ? (
                            <span
                              className={`ml-1 text-[11px] font-semibold ${
                                pos.pnlPct >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'
                              }`}
                            >
                              ({formatPercent(pos.pnlPct)})
                            </span>
                          ) : (
                            <span className="ml-1 text-[11px] font-semibold text-[#94A3B8] dark:text-[#64748B]">
                              (-)
                            </span>
                          ))}
                      </div>
                      {approxLocalAvgCost && (
                        <div className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {approxLocalAvgCost}
                        </div>
                      )}
                      <div className="mt-1 text-[#475569] dark:text-[#CBD5E1]">
                        <span className="text-[#94A3B8] dark:text-[#64748B]">Upside: </span>
                        <span className="font-medium text-[#047857] dark:text-[#34D399]">
                          {targetUpside !== null
                            ? formatPrice(targetUpside, stock.currency)
                            : '—'}
                        </span>
                      </div>
                      <div className="mt-1 text-[#475569] dark:text-[#CBD5E1]">
                        <span className="text-[#94A3B8] dark:text-[#64748B]">Downside: </span>
                        <span className="font-medium text-[#C2410C] dark:text-[#FB923C]">
                          {targetDownside !== null
                            ? formatPrice(targetDownside, stock.currency)
                            : '—'}
                        </span>
                      </div>
                    </td>

                    {/* Sentiment */}
                    <td className="px-4 py-3.5 align-top">
                      <SentimentBadge sentiment={stock?.briefing?.sentiment} />
                    </td>

                    {/* Headline & Analyst View Preview */}
                    <td className="max-w-[420px] px-4 py-3.5 align-top">
                      <p
                        className={`text-sm font-semibold leading-snug ${
                          stock.hasMaterialNews
                            ? 'text-[#0F172A] dark:text-[#F8FAFC]'
                            : 'text-[#64748B] dark:text-[#94A3B8]'
                        }`}
                      >
                        {headline}
                      </p>
                      {analystView && (
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                          {analystView}
                        </p>
                      )}
                    </td>

                    {/* Action Button -> Modal */}
                    <td className="px-5 py-3.5 text-right align-top sm:px-6">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectTicker(stock.id);
                          onOpenModal(stock);
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#0284C7] hover:bg-[#F0F9FF] hover:text-[#0284C7] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC] dark:hover:border-[#38BDF8] dark:hover:bg-[#0284C7]/20 dark:hover:text-[#38BDF8]"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>อ่านฉบับเต็ม</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* ALL STOCK BRIEFING CARDS GRID */
        <div className="grid grid-cols-1 gap-4 bg-[#F8FAFC]/60 p-5 dark:bg-[#0B1120]/60 md:grid-cols-2 xl:grid-cols-3">
          {filteredStocks.map((stock) => {
            const isSelected = stock.id === selectedTickerId;
            const headline = stock?.briefing?.headline_th?.trim() || 'ไม่มีข่าวสำคัญ';
            const developments = stock?.keyDevelopments ?? [];
            const analystView = stock?.briefing?.analyst_view_th?.trim() || null;
            const actionNote = stock?.briefing?.portfolio_action_note_th?.trim() || null;
            const rawUpside = toFiniteNumber(stock?.target_upside);
            const targetUpside = rawUpside !== null && rawUpside > 0 ? rawUpside : null;
            const rawDownside = toFiniteNumber(stock?.target_downside);
            const targetDownside = rawDownside !== null && rawDownside > 0 ? rawDownside : null;
            const pos = computeStockPositionMetrics(stock, { portfolioSummary });
            const approxLocalAvgCost = formatApproxLocalCost(pos.avgCostLocal, pos.currency);

            return (
              <article
                key={stock.id}
                onClick={() => (onOpenDetail ? onOpenDetail(stock) : onSelectTicker(stock.id))}
                className={`card-executive flex cursor-pointer flex-col justify-between p-5 transition-all hover:border-[#CBD5E1] dark:hover:border-[#475569] ${
                  isSelected
                    ? 'ring-2 ring-[#0284C7]/35 border-[#0284C7] dark:border-[#38BDF8] dark:ring-[#38BDF8]/30'
                    : ''
                }`}
              >
                <div>
                  {/* Card Header: Symbol + Market + Sentiment */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                          {stock.symbol}
                        </h3>
                        <MarketBadge market={stock.market} />
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {stock.company_name ?? '—'}
                      </p>
                    </div>
                    <SentimentBadge sentiment={stock?.briefing?.sentiment} compact />
                  </div>

                  {/* Price + Avg Cost + Target Upside/Downside Strip */}
                  <div className="mt-3.5 grid grid-cols-3 gap-2 rounded border border-[#F1F5F9] bg-[#F8FAFC] p-2.5 text-xs tabular-nums dark:border-[#1E293B] dark:bg-[#0F172A]">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                        ราคาปิดล่าสุด
                      </span>
                      <span className="mt-0.5 block font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {formatPrice(stock.latestClose, stock.currency)}
                      </span>
                      <div className="mt-1">
                        <DeltaPill valuePct={stock.change1dPct} size="sm" />
                      </div>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                        ต้นทุนเฉลี่ย
                      </span>
                      <span className="mt-0.5 block font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {pos.avgCostThb !== null ? formatThbAmount(pos.avgCostThb) : '-'}
                      </span>
                      {approxLocalAvgCost && (
                        <span className="mt-0.5 block text-[10px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                          {approxLocalAvgCost}
                        </span>
                      )}
                      {pos.avgCostThb !== null &&
                        (pos.pnlPct !== null ? (
                          <span
                            className={`mt-0.5 block text-[11px] font-semibold ${
                              pos.pnlPct >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'
                            }`}
                          >
                            {formatPercent(pos.pnlPct)}
                          </span>
                        ) : (
                          <span className="mt-0.5 block text-[11px] font-semibold text-[#94A3B8] dark:text-[#64748B]">
                            -
                          </span>
                        ))}
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                        เป้าหมาย (Up / Down)
                      </span>
                      <span className="mt-0.5 block font-semibold text-[#047857] dark:text-[#34D399]">
                        {targetUpside !== null
                          ? formatPrice(targetUpside, stock.currency)
                          : '—'}
                      </span>
                      <span className="mt-0.5 block font-semibold text-[#C2410C] dark:text-[#FB923C]">
                        {targetDownside !== null
                          ? formatPrice(targetDownside, stock.currency)
                          : '—'}
                      </span>
                    </div>
                  </div>

                  {/* Headline */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#94A3B8] dark:text-[#64748B]">
                      <span className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                        <FileText className="h-3 w-3 text-[#0284C7] dark:text-[#38BDF8]" />
                        พาดหัวสรุป
                      </span>
                      {stock?.briefing?.briefing_date && (
                        <span className="tabular-nums">
                          {formatDateTH(stock.briefing.briefing_date)}
                        </span>
                      )}
                    </div>
                    <p
                      className={`mt-1 text-sm font-semibold leading-snug ${
                        stock.hasMaterialNews
                          ? 'text-[#0F172A] dark:text-[#F8FAFC]'
                          : 'text-[#64748B] dark:text-[#94A3B8]'
                      }`}
                    >
                      {headline}
                    </p>
                  </div>

                  {/* Key Developments Bullet List */}
                  {developments.length > 0 && (
                    <ul className="mt-3 space-y-1.5 border-t border-[#F1F5F9] pt-3 text-xs leading-relaxed text-[#334155] dark:border-[#1E293B] dark:text-[#CBD5E1]">
                      {developments.slice(0, 3).map((point, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0284C7] dark:bg-[#38BDF8]" />
                          <span>{point}</span>
                        </li>
                      ))}
                      {developments.length > 3 && (
                        <li className="pl-3.5 text-[11px] font-medium text-[#0284C7] dark:text-[#38BDF8]">
                          + อีก {developments.length - 3} ประเด็นในรายละเอียดฉบับเต็ม
                        </li>
                      )}
                    </ul>
                  )}

                  {/* Analyst View */}
                  {analystView && (
                    <div className="mt-3 rounded border border-[#F1F5F9] bg-[#F8FAFC] p-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                      <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                        <Sparkles className="h-3 w-3 text-[#0284C7] dark:text-[#38BDF8]" />
                        ความเห็นนักวิเคราะห์
                      </p>
                      <p className="line-clamp-3 leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
                        {analystView}
                      </p>
                    </div>
                  )}

                  {/* Portfolio Action Note */}
                  {actionNote && (
                    <div className="mt-2.5 rounded border border-[#BAE6FD]/70 bg-[#F0F9FF] p-2.5 text-xs dark:border-[#0284C7]/40 dark:bg-[#0284C7]/15">
                      <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#0369A1] dark:text-[#38BDF8]">
                        <Briefcase className="h-3 w-3" />
                        คำแนะนำสำหรับพอร์ต
                      </p>
                      <p className="line-clamp-2 leading-relaxed text-[#0C4A6E] dark:text-[#BAE6FD]">
                        {actionNote}
                      </p>
                    </div>
                  )}
                </div>

                {/* Card Footer Actions */}
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-3 dark:border-[#1E293B]">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    <LineChart className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
                    {isSelected ? 'กำลังแสดงบนกราฟ' : 'คลิกเพื่อดูกราฟ'}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTicker(stock.id);
                      onOpenModal(stock);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#0284C7] hover:bg-[#F0F9FF] hover:text-[#0284C7] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC] dark:hover:border-[#38BDF8] dark:hover:bg-[#0284C7]/20 dark:hover:text-[#38BDF8]"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>อ่านฉบับเต็ม</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
