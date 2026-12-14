import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';

function resolveKpiToneClass(tone) {
  if (tone === 'positive') return 'text-[#31A24C]';
  if (tone === 'negative') return 'text-[#E41E3F]';
  return 'text-[#0A1317]';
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
      className="print-report-portal modal-backdrop-global fixed inset-0 z-[75] flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={report.title || 'พรีวิวรายงาน PDF A4'}
    >
      {/* Non-printable Preview Toolbar (Light & Dark Mode Adaptive) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <h2 className="truncate font-display text-sm font-bold text-[var(--text-primary)] sm:text-base">
            พรีวิวรายงานสำหรับพิมพ์ / บันทึก PDF (A4 แนวตั้ง)
          </h2>
          <p className="truncate text-xs text-[var(--text-muted)]">
            {report.title} — ล็อกกระดาษสีขาวตัวอักษรสีเข้มสำหรับพิมพ์อัตโนมัติ
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handlePrint}
            className="btn-pill-cobalt text-xs sm:text-sm"
          >
            <Printer className="h-4 w-4" />
            <span>พิมพ์ / บันทึกเป็น PDF</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-soft)] hover:text-[var(--text-primary)]"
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
        {/* A4 White Paper Sheet (Strictly Locked to White Background & Deep Ink in Both Modes) */}
        <article
          style={{
            colorScheme: 'light',
            backgroundColor: '#FFFFFF',
            color: '#0A1317',
          }}
          className="print-report-sheet mx-auto w-full max-w-[210mm] rounded-2xl border border-[#DEE3E9] bg-[#FFFFFF] px-5 py-6 text-[#0A1317] shadow-2xl sm:px-8 sm:py-8"
        >
          {/* Report Header */}
          <header className="print-avoid-break border-b-2 border-[#0A1317] pb-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0064E0]">
                  Total Wealth &amp; Portfolio Report
                </p>
                <h1 className="mt-0.5 text-xl font-bold text-[#0A1317] sm:text-2xl">
                  {report.title || 'รายงานสรุปพอร์ตการลงทุน'}
                </h1>
                {report.subtitle ? (
                  <p className="mt-1 text-xs text-[#5D6C7B] sm:text-sm">{report.subtitle}</p>
                ) : null}
              </div>
              <div className="text-left text-xs text-[#5D6C7B] sm:text-right">
                <div className="font-semibold text-[#1C1E21]">วันที่ออกรายงาน (เวลาไทย)</div>
                <div className="mt-0.5 tabular-nums text-[#0A1317]">
                  {report.generatedAt || '-'}
                </div>
              </div>
            </div>
          </header>

          {/* KPI Summary Cards (Flat White/Soft Print Cards — No Dark Gradients) */}
          {kpis.length > 0 ? (
            <section className="print-avoid-break mt-5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {kpis.map((kpi, idx) => (
                  <div
                    key={`${kpi.label}-${idx}`}
                    className="print-avoid-break rounded-xl border border-[#DEE3E9] bg-[#F1F4F7] px-3 py-2.5"
                  >
                    <div className="text-[11px] font-medium text-[#5D6C7B]">{kpi.label}</div>
                    <div
                      className={`mt-1 text-sm font-bold tabular-nums sm:text-base ${resolveKpiToneClass(kpi.tone)}`}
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
                  <div className="print-heading-keep mb-2 flex items-center justify-between border-b border-[#DEE3E9] pb-1.5">
                    <h2 className="text-sm font-bold text-[#0A1317]">{section.title}</h2>
                    <span className="text-[11px] font-medium text-[#5D6C7B] tabular-nums">
                      {rows.length} รายการ
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-[11px] text-[#1C1E21]">
                      <thead>
                        <tr className="border-b border-[#DEE3E9] bg-[#F1F4F7] text-[#1C1E21]">
                          {cols.map((col, colIdx) => (
                            <th
                              key={`${col}-${colIdx}`}
                              className={`whitespace-nowrap px-2 py-1.5 font-semibold ${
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
                              className="border-b border-[#DEE3E9] bg-[#FFFFFF] px-2 py-3 text-center text-[#5D6C7B]"
                            >
                              ไม่มีข้อมูลในหมวดนี้
                            </td>
                          </tr>
                        ) : (
                          rows.map((row, rowIdx) => (
                            <tr
                              key={rowIdx}
                              className={`print-avoid-break border-b border-[#DEE3E9] ${
                                rowIdx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-[#FFFFFF]'
                              }`}
                            >
                              {cols.map((_, colIdx) => {
                                const cellVal = row?.[colIdx] ?? '-';
                                const isRight = rightSet.has(colIdx);
                                return (
                                  <td
                                    key={colIdx}
                                    className={`px-2 py-1.5 align-top text-[#1C1E21] ${
                                      isRight
                                        ? 'whitespace-nowrap text-right font-medium tabular-nums'
                                        : 'break-words text-left'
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
          <footer className="print-avoid-break mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-[#DEE3E9] pt-3 text-[10px] text-[#5D6C7B]">
            <span>สร้างโดย Total Wealth Dashboard (Read-only Snapshot)</span>
            <span className="tabular-nums">ออกรายงานเมื่อ {report.generatedAt || '-'}</span>
          </footer>
        </article>
      </div>
    </div>,
    document.body
  );
}
