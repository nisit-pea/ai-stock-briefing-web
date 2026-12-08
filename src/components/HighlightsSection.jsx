import { useMemo, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  FileText,
  Inbox,
  LayoutGrid,
  LineChart,
  List,
  Pencil,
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
  isClosedTab = false,
  onSelectTicker,
  onOpenDetail,
  onOpenModal,
  onEditStock,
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
    return isClosedTab ? sorted : sorted.slice(0, MAX_HIGHLIGHT_ROWS);
  }, [filteredStocks, isClosedTab]);

  return (
    <section aria-label="ไฮไลท์ข่าวหุ้นและความเห็นนักวิเคราะห์" className="card-executive overflow-hidden">
      {/* Section Header */}
      <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base md:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
              {isClosedTab
                ? 'รายการหุ้นที่ปิดสถานะแล้ว (Closed)'
                : viewMode === 'table'
                  ? 'Highlight ข่าวหุ้น & ความเห็นนักวิเคราะห์'
                  : 'การ์ดสรุปข้อมูลหุ้นรายตัวทั้งหมด'}
            </h2>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-600 tabular-nums dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
              {isClosedTab
                ? `${filteredStocks.length} รายการ`
                : viewMode === 'table'
                  ? `Top ${highlightRows.length} จาก ${filteredStocks.length}`
                  : `${filteredStocks.length} รายการ`}
            </span>
          </div>
          <p className="mt-1 text-xs md:text-sm text-slate-600 dark:text-slate-400">
            {isClosedTab
              ? 'กดปุ่มไอคอนดินสอ (แก้ไข) เพื่อเปลี่ยนสถานะกลับเป็น Watchlist หรือ Holding หรือลบหุ้นออกจากระบบ'
              : `คลิกที่รายการหุ้นเพื่อซิงก์เปลี่ยนกราฟราคา 120 วันด้านบน หรือกดปุ่มเพื่ออ่านบทวิเคราะห์ฉบับเต็ม (${briefingType === 'weekly' ? 'รายสัปดาห์' : 'รายวัน'})`}
          </p>
        </div>

        {/* View Mode Switcher */}
        <div
          role="group"
          aria-label="รูปแบบการแสดงผล"
          className="inline-flex self-start rounded border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800/80 sm:self-auto"
        >
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-3 py-1.5 text-xs md:text-sm font-semibold transition-colors ${
              viewMode === 'table'
                ? 'bg-[#0284C7] text-white dark:bg-sky-500'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-50'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            <span>{isClosedTab ? `ตาราง (${highlightRows.length})` : 'ตาราง Highlight (5)'}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-3 py-1.5 text-xs md:text-sm font-semibold transition-colors ${
              viewMode === 'cards'
                ? 'bg-[#0284C7] text-white dark:bg-sky-500'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-50'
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
          <Inbox className="mb-3 h-9 w-9 text-slate-400 dark:text-slate-500" />
          <p className="text-sm md:text-base font-semibold text-slate-700 dark:text-slate-200">
            ไม่พบหุ้นที่ตรงกับเงื่อนไขตัวกรอง
          </p>
          <p className="mt-1 text-xs md:text-sm text-slate-600 dark:text-slate-400">
            ลองเปลี่ยนตลาด ล้างคำค้นหา หรือปิดตัวเลือก “ซ่อนหุ้นที่ไม่มีข่าวสำคัญ”
          </p>
        </div>
      ) : viewMode === 'table' ? (
        /* ROW 3 DEFAULT: Top 5 Highlights Table */
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-[0.04em] text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400">
                <th className="px-5 py-3 sm:px-6">หุ้น / ตลาด</th>
                <th className="px-4 py-3 text-right">ราคาล่าสุด / 1D</th>
                <th className="px-4 py-3 text-right">ต้นทุน / เป้าหมาย</th>
                <th className="px-4 py-3">แนวโน้ม</th>
                <th className="px-4 py-3">พาดหัวข่าว &amp; ความเห็นนักวิเคราะห์</th>
                <th className="px-5 py-3 text-right sm:px-6">รายละเอียด</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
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
                        ? 'bg-[#F0F9FF]/80 dark:bg-sky-500/15'
                        : 'bg-white hover:bg-slate-50 dark:bg-[#111827] dark:hover:bg-slate-800/80'
                    }`}
                  >
                    {/* Symbol / Market / Company */}
                    <td
                      className={`px-5 py-3.5 align-top sm:px-6 ${
                        isSelected
                          ? 'border-l-2 border-l-[#0284C7] dark:border-l-sky-400'
                          : 'border-l-2 border-l-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-display text-base md:text-lg font-bold text-slate-900 dark:text-slate-50">
                          {stock.symbol}
                        </span>
                        <MarketBadge market={stock.market} />
                        {stock?.is_active === false && (
                          <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            Closed
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 max-w-[210px] truncate text-xs md:text-sm text-slate-600 dark:text-slate-400">
                        {stock.company_name ?? '—'}
                      </p>
                      {stock?.briefing?.briefing_date && (
                        <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          {formatDateTH(stock.briefing.briefing_date)}
                        </p>
                      )}
                    </td>

                    {/* Latest Close & 1D % */}
                    <td className="px-4 py-3.5 text-right align-top tabular-nums">
                      <div className="font-display text-lg md:text-xl font-bold text-slate-900 dark:text-slate-50">
                        {formatPrice(stock.latestClose, stock.currency)}
                      </div>
                      <div className="mt-1 flex justify-end">
                        <DeltaPill valuePct={stock.change1dPct} size="sm" />
                      </div>
                    </td>

                    {/* Avg Cost / Target Upside & Downside */}
                    <td className="px-4 py-3.5 text-right align-top text-xs md:text-sm tabular-nums">
                      <div className="text-slate-600 dark:text-slate-300">
                        <span className="text-slate-500 dark:text-slate-400">ทุน: </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-50">
                          {pos.avgCostThb !== null ? formatThbAmount(pos.avgCostThb) : '-'}
                        </span>
                        {pos.avgCostThb !== null &&
                          (pos.pnlPct !== null ? (
                            <span
                              className={`ml-1 text-xs font-semibold ${
                                pos.pnlPct >= 0
                                  ? 'text-[#10B981] dark:text-emerald-400'
                                  : 'text-[#F43F5E] dark:text-rose-400'
                              }`}
                            >
                              ({formatPercent(pos.pnlPct)})
                            </span>
                          ) : (
                            <span className="ml-1 text-xs font-semibold text-slate-400 dark:text-slate-500">
                              (-)
                            </span>
                          ))}
                      </div>
                      {approxLocalAvgCost && (
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {approxLocalAvgCost}
                        </div>
                      )}
                      <div className="mt-1 text-slate-600 dark:text-slate-300">
                        <span className="text-slate-500 dark:text-slate-400">Upside: </span>
                        <span className="font-semibold text-[#10B981] dark:text-emerald-400">
                          {targetUpside !== null
                            ? formatPrice(targetUpside, stock.currency)
                            : '—'}
                        </span>
                      </div>
                      <div className="mt-1 text-slate-600 dark:text-slate-300">
                        <span className="text-slate-500 dark:text-slate-400">Downside: </span>
                        <span className="font-semibold text-[#F43F5E] dark:text-rose-400">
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
                    <td className="max-w-[440px] px-4 py-3.5 align-top">
                      <p
                        className={`text-sm md:text-base font-semibold leading-relaxed ${
                          stock.hasMaterialNews
                            ? 'text-slate-900 dark:text-slate-50'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {headline}
                      </p>
                      {analystView && (
                        <p className="mt-1 line-clamp-2 text-sm md:text-base leading-relaxed text-slate-600 dark:text-slate-300">
                          {analystView}
                        </p>
                      )}
                    </td>

                    {/* Action Buttons -> Edit + Modal */}
                    <td className="px-5 py-3.5 text-right align-top sm:px-6">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {onEditStock && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditStock(stock);
                            }}
                            title={`แก้ไขข้อมูลหุ้น ${stock.symbol}`}
                            aria-label={`แก้ไขข้อมูลหุ้น ${stock.symbol}`}
                            className="inline-flex cursor-pointer items-center justify-center rounded border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:border-[#0284C7] hover:bg-[#F0F9FF] hover:text-[#0284C7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-400 dark:hover:bg-sky-500/20 dark:hover:text-sky-300"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectTicker(stock.id);
                            onOpenModal(stock);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-200 bg-white px-3 py-1.5 text-xs md:text-sm font-semibold text-slate-900 transition-colors hover:border-[#0284C7] hover:bg-[#F0F9FF] hover:text-[#0284C7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-sky-400 dark:hover:bg-sky-500/20 dark:hover:text-sky-300"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>อ่านฉบับเต็ม</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* ALL STOCK BRIEFING CARDS GRID */
        <div className="grid grid-cols-1 gap-4 bg-slate-50/70 p-5 dark:bg-[#090D16]/60 md:grid-cols-2 xl:grid-cols-3">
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
                className={`card-executive flex cursor-pointer flex-col justify-between p-5 transition-all hover:border-slate-300 dark:hover:border-slate-700 ${
                  isSelected
                    ? 'ring-2 ring-[#0284C7]/35 border-[#0284C7] dark:border-sky-400 dark:ring-sky-400/30'
                    : ''
                }`}
              >
                <div>
                  {/* Card Header: Symbol + Market + Sentiment + Edit */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base md:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
                          {stock.symbol}
                        </h3>
                        <MarketBadge market={stock.market} />
                        {stock?.is_active === false && (
                          <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            Closed
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs md:text-sm text-slate-600 dark:text-slate-400">
                        {stock.company_name ?? '—'}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {onEditStock && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditStock(stock);
                          }}
                          title={`แก้ไขข้อมูลหุ้น ${stock.symbol}`}
                          aria-label={`แก้ไขข้อมูลหุ้น ${stock.symbol}`}
                          className="inline-flex cursor-pointer items-center justify-center rounded border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:border-[#0284C7] hover:bg-[#F0F9FF] hover:text-[#0284C7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-400 dark:hover:bg-sky-500/20 dark:hover:text-sky-300"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <SentimentBadge sentiment={stock?.briefing?.sentiment} compact />
                    </div>
                  </div>

                  {/* Price + Avg Cost + Target Upside/Downside Strip */}
                  <div className="mt-3.5 grid grid-cols-3 gap-2.5 rounded-lg border border-slate-200/80 bg-slate-50 p-3 tabular-nums dark:border-slate-700/80 dark:bg-slate-800/80">
                    <div>
                      <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                        ราคาปิดล่าสุด
                      </span>
                      <span className="font-display mt-0.5 block text-lg md:text-xl font-bold text-slate-900 dark:text-slate-50">
                        {formatPrice(stock.latestClose, stock.currency)}
                      </span>
                      <div className="mt-1">
                        <DeltaPill valuePct={stock.change1dPct} size="sm" />
                      </div>
                    </div>
                    <div>
                      <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                        ต้นทุนเฉลี่ย
                      </span>
                      <span className="mt-1 block text-xs md:text-sm font-semibold text-slate-900 dark:text-slate-50">
                        {pos.avgCostThb !== null ? formatThbAmount(pos.avgCostThb) : '-'}
                      </span>
                      {approxLocalAvgCost && (
                        <span className="mt-0.5 block text-xs font-normal text-slate-500 dark:text-slate-400">
                          {approxLocalAvgCost}
                        </span>
                      )}
                      {pos.avgCostThb !== null &&
                        (pos.pnlPct !== null ? (
                          <span
                            className={`mt-0.5 block text-xs md:text-sm font-bold ${
                              pos.pnlPct >= 0
                                ? 'text-[#10B981] dark:text-emerald-400'
                                : 'text-[#F43F5E] dark:text-rose-400'
                            }`}
                          >
                            {formatPercent(pos.pnlPct)}
                          </span>
                        ) : (
                          <span className="mt-0.5 block text-xs font-semibold text-slate-400 dark:text-slate-500">
                            -
                          </span>
                        ))}
                    </div>
                    <div>
                      <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                        เป้าหมาย
                      </span>
                      <span className="mt-1 block text-xs md:text-sm font-semibold text-[#10B981] dark:text-emerald-400">
                        {targetUpside !== null
                          ? formatPrice(targetUpside, stock.currency)
                          : '—'}
                      </span>
                      <span className="mt-0.5 block text-xs md:text-sm font-semibold text-[#F43F5E] dark:text-rose-400">
                        {targetDownside !== null
                          ? formatPrice(targetDownside, stock.currency)
                          : '—'}
                      </span>
                    </div>
                  </div>

                  {/* Headline */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                        <FileText className="h-3.5 w-3.5 text-[#0284C7] dark:text-sky-400" />
                        พาดหัวสรุป
                      </span>
                      {stock?.briefing?.briefing_date && (
                        <span className="tabular-nums">
                          {formatDateTH(stock.briefing.briefing_date)}
                        </span>
                      )}
                    </div>
                    <p
                      className={`mt-1.5 text-sm md:text-base font-semibold leading-relaxed ${
                        stock.hasMaterialNews
                          ? 'text-slate-900 dark:text-slate-50'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {headline}
                    </p>
                  </div>

                  {/* Key Developments Bullet List */}
                  {developments.length > 0 && (
                    <ul className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-sm md:text-base leading-relaxed text-slate-700 dark:border-slate-800 dark:text-slate-300">
                      {developments.slice(0, 3).map((point, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0284C7] dark:bg-sky-400" />
                          <span>{point}</span>
                        </li>
                      ))}
                      {developments.length > 3 && (
                        <li className="pl-3.5 text-xs md:text-sm font-medium text-[#0284C7] dark:text-sky-400">
                          + อีก {developments.length - 3} ประเด็นในรายละเอียดฉบับเต็ม
                        </li>
                      )}
                    </ul>
                  )}

                  {/* Analyst View */}
                  {analystView && (
                    <div className="mt-3 rounded-lg border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-700/80 dark:bg-slate-800/80">
                      <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <Sparkles className="h-3.5 w-3.5 text-[#0284C7] dark:text-sky-400" />
                        ความเห็นนักวิเคราะห์
                      </p>
                      <p className="line-clamp-3 text-sm md:text-base leading-relaxed text-slate-700 dark:text-slate-200">
                        {analystView}
                      </p>
                    </div>
                  )}

                  {/* Portfolio Action Note */}
                  {actionNote && (
                    <div className="mt-2.5 rounded-lg border border-sky-200 bg-sky-50/80 p-3 dark:border-sky-500/35 dark:bg-sky-500/15">
                      <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#0369A1] dark:text-sky-300">
                        <Briefcase className="h-3.5 w-3.5" />
                        คำแนะนำสำหรับพอร์ต
                      </p>
                      <p className="line-clamp-2 text-sm md:text-base leading-relaxed text-[#0C4A6E] dark:text-sky-100">
                        {actionNote}
                      </p>
                    </div>
                  )}
                </div>

                {/* Card Footer Actions */}
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span className="inline-flex items-center gap-1.5 text-xs md:text-sm font-medium text-slate-600 dark:text-slate-400">
                    <LineChart className="h-3.5 w-3.5 text-[#0284C7] dark:text-sky-400" />
                    {isSelected ? 'กำลังแสดงบนกราฟ' : 'คลิกเพื่อดูกราฟ'}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTicker(stock.id);
                      onOpenModal(stock);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-200 bg-white px-3 py-1.5 text-xs md:text-sm font-semibold text-slate-900 transition-colors hover:border-[#0284C7] hover:bg-[#F0F9FF] hover:text-[#0284C7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-sky-400 dark:hover:bg-sky-500/20 dark:hover:text-sky-300"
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
