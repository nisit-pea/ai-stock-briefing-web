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
    ? 'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white'
    : 'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white sm:text-sm';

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
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0284C7] dark:text-[#38BDF8]" />
          ) : (
            <Download className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
          )}
          <span className="whitespace-nowrap">
            {isPreparing ? 'กำลังเตรียมรายงาน...' : label}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
              menuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {menuOpen ? (
          <div
            role="menu"
            className={`flyout-executive absolute z-40 mt-1.5 w-64 p-1.5 ${
              align === 'left' ? 'left-0' : 'right-0'
            }`}
          >
            <button
              type="button"
              role="menuitem"
              disabled={isPreparing}
              onClick={() => handleSelectFormat('excel')}
              className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"
            >
              <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Excel (.xlsx)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  ดาวน์โหลดไฟล์ .xlsx แยกชีตพร้อมจัดคอลัมน์
                </div>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              disabled={isPreparing}
              onClick={() => handleSelectFormat('csv')}
              className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"
            >
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  CSV (.csv)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  ไฟล์ UTF-8 BOM รองรับภาษาไทยใน Excel
                </div>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              disabled={isPreparing}
              onClick={() => handleSelectFormat('pdf')}
              className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"
            >
              <Printer className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  PDF Report (A4)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  พรีวิวรายงานขนาด A4 พร้อมพิมพ์/บันทึก PDF
                </div>
              </div>
            </button>

            <div className="my-1 border-t border-slate-200 dark:border-slate-700" />

            <button
              type="button"
              role="menuitem"
              disabled={isPreparing}
              onClick={() => handleSelectFormat('gsheets')}
              className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"
            >
              <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  ส่งไป Google Sheets
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  คัดลอกตารางลง Clipboard + เปิด sheets.new
                </div>
              </div>
            </button>

            {activeFormat ? (
              <div className="px-2.5 py-1 text-[11px] text-slate-500 dark:text-slate-400">
                กำลังประมวลผล...
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Print A4 Preview Modal */}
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
                className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-3 shadow-lg ${
                  toast.type === 'error'
                    ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/95 dark:text-rose-100'
                    : 'border-emerald-300 bg-white text-slate-900 dark:border-emerald-800 dark:bg-[#111827] dark:text-slate-100'
                }`}
              >
                {toast.type === 'error' ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                )}
                <p className="flex-1 text-xs leading-relaxed sm:text-sm">{toast.message}</p>
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  className="shrink-0 rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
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
