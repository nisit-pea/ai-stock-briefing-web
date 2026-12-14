import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  ChevronDown,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Loader2,
  Printer,
  AlertCircle,
  X,
} from 'lucide-react';
import {
  exportToCsv,
  exportToExcel,
  exportToGoogleSheets,
} from '../../utils/exportReport';
import { PrintReportModal } from './PrintReportModal';

export function ExportMenu({
  label = 'Export / Report',
  getReportData,
  compact = false,
  align = 'right',
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const [activeFormat, setActiveFormat] = useState(null);
  const [printReport, setPrintReport] = useState(null);
  const [toast, setToast] = useState(null);

  const containerRef = useRef(null);
  const toastTimerRef = useRef(null);

  const showToast = (type, message, durationMs = 6000) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast({ type, message });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, durationMs);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;

    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const handleSelectFormat = async (format) => {
    if (isPreparing || typeof getReportData !== 'function') return;

    setMenuOpen(false);
    setIsPreparing(true);
    setActiveFormat(format);

    try {
      const report = await Promise.resolve(getReportData());
      if (!report) {
        throw new Error('ไม่พบข้อมูลสำหรับสร้างรายงาน');
      }

      if (format === 'excel') {
        const res = exportToExcel(report.sheets, report.filenameBase);
        showToast('success', `ดาวน์โหลดไฟล์ ${res.filename} เรียบร้อยแล้ว`, 5000);
      } else if (format === 'csv') {
        const res = exportToCsv(report.csvRows, report.filenameBase);
        showToast('success', `ดาวน์โหลดไฟล์ ${res.filename} เรียบร้อยแล้ว`, 5000);
      } else if (format === 'pdf') {
        setPrintReport(report);
      } else if (format === 'gsheets') {
        const res = await exportToGoogleSheets(report.csvRows);
        showToast(res.copied ? 'success' : 'error', res.message, 9000);
      }
    } catch (err) {
      console.error('Export failed:', err);
      showToast(
        'error',
        `ไม่สามารถส่งออกรายงานได้: ${err?.message || 'เกิดข้อผิดพลาดไม่ทราบสาเหตุ'}`,
        6500
      );
    } finally {
      setIsPreparing(false);
      setActiveFormat(null);
    }
  };

  const triggerClasses = compact
    ? 'inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-input)] hover:bg-[var(--bg-surface-soft)] disabled:cursor-not-allowed disabled:opacity-60'
    : 'inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-input)] hover:bg-[var(--bg-surface-soft)] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm';

  return (
    <>
      <div ref={containerRef} className="relative inline-block text-left">
        <button
          type="button"
          disabled={isPreparing}
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          className={triggerClasses}
        >
          {isPreparing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--brand-primary)]" />
          ) : (
            <Download className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
          )}
          <span className="whitespace-nowrap">
            {isPreparing ? 'กำลังเตรียมรายงาน...' : label}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-[var(--text-muted)] transition-transform ${
              menuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {menuOpen ? (
          <div
            role="menu"
            className={`flyout-executive absolute z-40 mt-2 w-64 p-1.5 ${
              align === 'left' ? 'left-0' : 'right-0'
            }`}
          >
            <button
              type="button"
              role="menuitem"
              disabled={isPreparing}
              onClick={() => handleSelectFormat('excel')}
              className="flex w-full cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[var(--bg-surface-soft)] disabled:opacity-50"
            >
              <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-success)]" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Excel (.xlsx)
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  ดาวน์โหลดไฟล์ .xlsx แยกชีตพร้อมจัดคอลัมน์
                </div>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              disabled={isPreparing}
              onClick={() => handleSelectFormat('csv')}
              className="flex w-full cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[var(--bg-surface-soft)] disabled:opacity-50"
            >
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-primary)]" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  CSV (.csv)
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  ไฟล์ UTF-8 BOM รองรับภาษาไทยใน Excel
                </div>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              disabled={isPreparing}
              onClick={() => handleSelectFormat('pdf')}
              className="flex w-full cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[var(--bg-surface-soft)] disabled:opacity-50"
            >
              <Printer className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-primary)]" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  PDF Report (A4)
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  พรีวิวรายงานขนาด A4 พร้อมพิมพ์/บันทึก PDF
                </div>
              </div>
            </button>

            <div className="my-1 border-t border-[var(--border-hairline)]" />

            <button
              type="button"
              role="menuitem"
              disabled={isPreparing}
              onClick={() => handleSelectFormat('gsheets')}
              className="flex w-full cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[var(--bg-surface-soft)] disabled:opacity-50"
            >
              <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-success)]" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  ส่งไป Google Sheets
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  คัดลอกตารางลง Clipboard + เปิด sheets.new
                </div>
              </div>
            </button>

            {activeFormat ? (
              <div className="px-3 py-1 text-[11px] text-[var(--text-muted)]">
                กำลังประมวลผล...
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Print A4 Preview Modal (untouched — always forced white/black for print) */}
      <PrintReportModal
        isOpen={Boolean(printReport)}
        report={printReport}
        onClose={() => setPrintReport(null)}
      />

      {/* Toast Notification via Portal */}
      {toast && typeof document !== 'undefined'
        ? createPortal(
            <div
              role="status"
              aria-live="polite"
              className="no-print fixed right-4 bottom-4 z-[85] max-w-md"
            >
              <div
                className={`flyout-executive flex items-start gap-2.5 px-4 py-3 ${
                  toast.type === 'error'
                    ? 'border-[var(--color-critical)]/40 text-[var(--color-critical)]'
                    : 'border-[var(--color-success)]/40 text-[var(--text-primary)]'
                }`}
              >
                {toast.type === 'error' ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-critical)]" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-success)]" />
                )}
                <p className="flex-1 text-xs leading-relaxed sm:text-sm">{toast.message}</p>
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  className="shrink-0 cursor-pointer rounded-full p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-soft)] hover:text-[var(--text-primary)]"
                  aria-label="ปิดการแจ้งเตือน"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
