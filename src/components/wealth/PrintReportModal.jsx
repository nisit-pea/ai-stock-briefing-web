import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';

function resolveKpiToneClass(tone) {
  if (tone === 'positive') return 'text-emerald-700';
  if (tone === 'negative') return 'text-rose-700';
  return 'text-slate-900';
}

export function PrintReportModal({ isOpen, report, onClose }) {
  useEffect(() => {
    if (!isOpen) return undefined;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !report || typeof document === 'undefined') return null;

  const kpis = Array.isArray(report.kpis) ? report.kpis : [];
  const sections = Array.isArray(report.printSections) ? report.printSections : [];

  const handlePrint = () => {
    window.print();
  };

  return createPortal(
    <div
      className="print-report-portal fixed inset-0 z-[75] flex flex-col bg-slate-950/70 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={report.title || 'พรีวิวรายงาน PDF A4'}
    >
      {/* Non-printable Preview Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-[#111827] sm:px-6">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100 sm:text-base">
            พรีวิวรายงานสำหรับพิมพ์ / บันทึก PDF (A4 แนวตั้ง)
          </h2>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {report.title} — จัดหน้าสีขาวสำหรับพิมพ์อัตโนมัติ
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0284C7] px-3.5 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#0369A1] sm:text-sm"
          >
            <Printer className="h-4 w-4" />
            <span>พิมพ์ / บันทึกเป็น PDF</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="ปิดหน้าต่างพรีวิว"
            title="ปิด (Esc)"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Preview Canvas */}
      <div
        className="print-report-scroll flex-1 overflow-y-auto px-3 py-5 sm:px-6 sm:py-8"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose?.();
        }}
      >
        {/* A4 White Paper Sheet (Always Light Mode) */}
        <article className="print-report-sheet mx-auto w-full max-w-[210mm] rounded-md border border-slate-200 bg-white px-5 py-6 text-slate-900 shadow-2xl sm:px-8 sm:py-8">
          {/* Report Header */}
          <header className="print-avoid-break border-b-2 border-slate-900 pb-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-700">
                  AI Stock Briefing &amp; Wealth Report
                </p>
                <h1 className="mt-0.5 text-xl font-bold text-slate-900 sm:text-2xl">
                  {report.title || 'รายงานสรุปพอร์ตการลงทุน'}
                </h1>
                {report.subtitle ? (
                  <p className="mt-1 text-xs text-slate-600 sm:text-sm">{report.subtitle}</p>
                ) : null}
              </div>
              <div className="text-left text-xs text-slate-600 sm:text-right">
                <div className="font-medium text-slate-800">วันที่ออกรายงาน (เวลาไทย)</div>
                <div className="tabular-nums mt-0.5">{report.generatedAt || '-'}</div>
              </div>
            </div>
          </header>

          {/* KPI Summary Cards */}
          {kpis.length > 0 ? (
            <section className="print-avoid-break mt-5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {kpis.map((kpi, idx) => (
                  <div
                    key={`${kpi.label}-${idx}`}
                    className="print-avoid-break rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5"
                  >
                    <div className="text-[11px] font-medium text-slate-500">{kpi.label}</div>
                    <div
                      className={`tabular-nums mt-1 text-sm font-bold sm:text-base ${resolveKpiToneClass(kpi.tone)}`}
                    >
                      {kpi.value}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* Report Sections */}
          <div className="mt-6 space-y-6">
            {sections.map((section, sectionIdx) => {
              const cols = Array.isArray(section.columns) ? section.columns : [];
              const rows = Array.isArray(section.rows) ? section.rows : [];
              const rightSet = new Set(
                Array.isArray(section.alignRightCols) ? section.alignRightCols : []
              );

              return (
                <section key={`${section.title}-${sectionIdx}`} className="print-section">
                  <div className="print-heading-keep mb-2 flex items-center justify-between border-b border-slate-300 pb-1.5">
                    <h2 className="text-sm font-bold text-slate-900">{section.title}</h2>
                    <span className="tabular-nums text-[11px] text-slate-500">
                      {rows.length} รายการ
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-[11px] text-slate-800">
                      <thead>
                        <tr className="border-b border-slate-300 bg-slate-100 text-slate-700">
                          {cols.map((col, colIdx) => (
                            <th
                              key={`${col}-${colIdx}`}
                              className={`px-2 py-1.5 font-semibold whitespace-nowrap ${
                                rightSet.has(colIdx) ? 'text-right' : 'text-left'
                              }`}
                            >
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.length === 0 ? (
                          <tr>
                            <td
                              colSpan={Math.max(cols.length, 1)}
                              className="border-b border-slate-200 px-2 py-3 text-center text-slate-500"
                            >
                              ไม่มีข้อมูลในหมวดนี้
                            </td>
                          </tr>
                        ) : (
                          rows.map((row, rowIdx) => (
                            <tr
                              key={rowIdx}
                              className={`print-avoid-break border-b border-slate-200 ${
                                rowIdx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'
                              }`}
                            >
                              {cols.map((_, colIdx) => {
                                const cellVal = row?.[colIdx] ?? '-';
                                const isRight = rightSet.has(colIdx);
                                return (
                                  <td
                                    key={colIdx}
                                    className={`px-2 py-1.5 align-top ${
                                      isRight
                                        ? 'tabular-nums text-right whitespace-nowrap font-medium'
                                        : 'text-left break-words'
                                    }`}
                                  >
                                    {cellVal}
                                  </td>
                                );
                              })}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              );
            })}
          </div>

          {/* Footer */}
          <footer className="print-avoid-break mt-8 border-t border-slate-200 pt-3 text-[10px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span>สร้างโดย AI Stock Briefing &amp; Wealth Dashboard (Read-only Snapshot)</span>
            <span className="tabular-nums">ออกรายงานเมื่อ {report.generatedAt || '-'}</span>
          </footer>
        </article>
      </div>
    </div>,
    document.body
  );
}
