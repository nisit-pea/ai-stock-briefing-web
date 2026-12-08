import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Landmark, Loader2, Pencil, Plus, Save, X } from 'lucide-react';
import { formatSignedThbAmount, formatThbAmount } from '../../utils/portfolioCalculations';

function getTodayBangkokDate() {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}

function parseInputNum(raw) {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim().replace(/,/g, '');
  if (trimmed === '') return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

export function PvdLogModal({
  isOpen,
  onClose,
  initialData = null,
  onSubmit,
  submitting = false,
}) {
  const isEditMode = Boolean(initialData?.id);
  const [recordDate, setRecordDate] = useState(getTodayBangkokDate);
  const [investmentPlan, setInvestmentPlan] = useState('');
  const [employeeContrib, setEmployeeContrib] = useState('');
  const [employerContrib, setEmployerContrib] = useState('');
  const [employeeBenefit, setEmployeeBenefit] = useState('0');
  const [employerBenefit, setEmployerBenefit] = useState('0');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);

    if (initialData?.id) {
      setRecordDate(String(initialData?.record_date ?? '').slice(0, 10) || getTodayBangkokDate());
      setInvestmentPlan(String(initialData?.investment_plan ?? '').trim());
      setEmployeeContrib(
        initialData?.employee_contrib !== null && initialData?.employee_contrib !== undefined
          ? String(initialData.employee_contrib)
          : ''
      );
      setEmployerContrib(
        initialData?.employer_contrib !== null && initialData?.employer_contrib !== undefined
          ? String(initialData.employer_contrib)
          : ''
      );
      setEmployeeBenefit(
        initialData?.employee_benefit !== null && initialData?.employee_benefit !== undefined
          ? String(initialData.employee_benefit)
          : '0'
      );
      setEmployerBenefit(
        initialData?.employer_benefit !== null && initialData?.employer_benefit !== undefined
          ? String(initialData.employer_benefit)
          : '0'
      );
      setNote(String(initialData?.note ?? '').trim());
    } else {
      setRecordDate(getTodayBangkokDate());
      setInvestmentPlan('');
      setEmployeeContrib('');
      setEmployerContrib('');
      setEmployeeBenefit('0');
      setEmployerBenefit('0');
      setNote('');
    }
  }, [isOpen, initialData]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        onClose?.();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, submitting, onClose]);

  const preview = useMemo(() => {
    const empC = parseInputNum(employeeContrib) ?? 0;
    const erC = parseInputNum(employerContrib) ?? 0;
    const empB = parseInputNum(employeeBenefit) ?? 0;
    const erB = parseInputNum(employerBenefit) ?? 0;
    const totalContrib = empC + erC;
    const totalBenefit = empB + erB;
    const totalValue = totalContrib + totalBenefit;
    return { totalContrib, totalBenefit, totalValue };
  }, [employeeContrib, employerContrib, employeeBenefit, employerBenefit]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);

    const empC = parseInputNum(employeeContrib);
    const erC = parseInputNum(employerContrib);
    const empB = parseInputNum(employeeBenefit);
    const erB = parseInputNum(employerBenefit);

    if (!recordDate) {
      setFormError('กรุณาระบุวันที่รายงาน');
      return;
    }
    if (empC === null || empC < 0) {
      setFormError('กรุณากรอกเงินสะสม (ฝั่งพนักงาน) เป็นตัวเลขที่ไม่ติดลบ');
      return;
    }
    if (erC === null || erC < 0) {
      setFormError('กรุณากรอกเงินสมทบ (ฝั่งนายจ้าง) เป็นตัวเลขที่ไม่ติดลบ');
      return;
    }
    if (empB === null) {
      setFormError('กรุณากรอกผลประโยชน์เงินสะสมเป็นตัวเลขที่ถูกต้อง');
      return;
    }
    if (erB === null) {
      setFormError('กรุณากรอกผลประโยชน์เงินสมทบเป็นตัวเลขที่ถูกต้อง');
      return;
    }

    // Do NOT include `total_value` (GENERATED ALWAYS column in Supabase)
    const payload = {
      record_date: recordDate,
      investment_plan: investmentPlan.trim() || null,
      employee_contrib: empC,
      employer_contrib: erC,
      employee_benefit: empB,
      employer_benefit: erB,
      note: note.trim() || null,
    };

    try {
      await onSubmit?.(payload, initialData?.id ?? null);
      if (!isEditMode) {
        setEmployeeContrib('');
        setEmployerContrib('');
        setEmployeeBenefit('0');
        setEmployerBenefit('0');
        setNote('');
      }
      onClose?.();
    } catch (err) {
      setFormError(err?.message ?? 'ไม่สามารถบันทึกยอด PVD ได้ กรุณาลองใหม่อีกครั้ง');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pvd-log-modal-title"
      onClick={() => {
        if (!submitting) onClose?.();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2.5 backdrop-blur-xs sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-[#111827] dark:text-slate-50"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 dark:border-slate-800 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-600 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-400">
              {isEditMode ? <Pencil className="h-4 w-4" /> : <Landmark className="h-4 w-4" />}
            </span>
            <div className="min-w-0">
              <h2
                id="pvd-log-modal-title"
                className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-lg"
              >
                {isEditMode
                  ? 'แก้ไขประวัติกองทุนสำรองเลี้ยงชีพ (PVD)'
                  : 'อัปเดตยอดกองทุนสำรองเลี้ยงชีพ (PVD)'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                บันทึกหรืออัปเดตตามวันที่รายงานลงตาราง pvd_logs
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="cursor-pointer rounded p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs md:text-sm text-[#BE123C] dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Date + Investment Plan */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="pvd-date"
                  className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  วันที่รายงาน <span className="text-[#F43F5E]">*</span>
                </label>
                <input
                  id="pvd-date"
                  type="date"
                  required
                  disabled={submitting}
                  value={recordDate}
                  onChange={(e) => setRecordDate(e.target.value)}
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="pvd-plan"
                  className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  แผนการลงทุน
                </label>
                <input
                  id="pvd-plan"
                  type="text"
                  maxLength={120}
                  disabled={submitting}
                  value={investmentPlan}
                  onChange={(e) => setInvestmentPlan(e.target.value)}
                  placeholder="เช่น แผนสมดุล / แผนหุ้นต่างประเทศ"
                  className="input-executive w-full px-3 py-2 text-sm md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Contributions */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="pvd-emp-contrib"
                  className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  เงินสะสม (ฝั่งพนักงาน) (THB) <span className="text-[#F43F5E]">*</span>
                </label>
                <input
                  id="pvd-emp-contrib"
                  type="number"
                  step="any"
                  min="0"
                  required
                  disabled={submitting}
                  value={employeeContrib}
                  onChange={(e) => setEmployeeContrib(e.target.value)}
                  placeholder="เช่น 250000"
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="pvd-er-contrib"
                  className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  เงินสมทบ (ฝั่งนายจ้าง) (THB) <span className="text-[#F43F5E]">*</span>
                </label>
                <input
                  id="pvd-er-contrib"
                  type="number"
                  step="any"
                  min="0"
                  required
                  disabled={submitting}
                  value={employerContrib}
                  onChange={(e) => setEmployerContrib(e.target.value)}
                  placeholder="เช่น 250000"
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Benefits */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="pvd-emp-benefit"
                  className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  ผลประโยชน์เงินสะสม (THB)
                </label>
                <input
                  id="pvd-emp-benefit"
                  type="number"
                  step="any"
                  required
                  disabled={submitting}
                  value={employeeBenefit}
                  onChange={(e) => setEmployeeBenefit(e.target.value)}
                  placeholder="0"
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="pvd-er-benefit"
                  className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  ผลประโยชน์เงินสมทบ (THB)
                </label>
                <input
                  id="pvd-er-benefit"
                  type="number"
                  step="any"
                  required
                  disabled={submitting}
                  value={employerBenefit}
                  onChange={(e) => setEmployerBenefit(e.target.value)}
                  placeholder="0"
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Note */}
            <div>
              <label
                htmlFor="pvd-note"
                className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
              >
                หมายเหตุ{' '}
                <span className="font-normal text-slate-500 dark:text-slate-400">(ไม่บังคับ)</span>
              </label>
              <input
                id="pvd-note"
                type="text"
                maxLength={250}
                disabled={submitting}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น อัปเดตจาก Statement ประจำเดือน"
                className="input-executive w-full px-3 py-2 text-sm md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            {/* Real-time Preview Box */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700/80 dark:bg-slate-800/80">
              <p className="text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300">
                สรุปยอด PVD โดยประมาณ
              </p>
              <div className="mt-2.5 space-y-1.5 text-xs md:text-sm tabular-nums">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-600 dark:text-slate-400">
                    เงินต้นรวม (สะสม + สมทบ)
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {formatThbAmount(preview.totalContrib)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-600 dark:text-slate-400">ผลประโยชน์สะสมรวม</span>
                  <span
                    className={`font-semibold ${
                      preview.totalBenefit > 0
                        ? 'text-[#10B981] dark:text-emerald-400'
                        : preview.totalBenefit < 0
                          ? 'text-[#F43F5E] dark:text-rose-400'
                          : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {formatSignedThbAmount(preview.totalBenefit)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-2 dark:border-slate-700">
                  <span className="font-semibold text-slate-900 dark:text-slate-50">
                    มูลค่ารวมทั้งหมด (Total Value)
                  </span>
                  <span className="font-display text-base md:text-lg font-bold text-[#0284C7] dark:text-sky-400">
                    {formatThbAmount(preview.totalValue)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900/60 sm:px-6">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="cursor-pointer rounded-md border border-slate-200 bg-white px-4 py-2 text-xs md:text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#0284C7] px-4 py-2 text-xs md:text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 disabled:opacity-60 dark:bg-sky-500 dark:hover:bg-sky-400 dark:focus:ring-offset-[#111827]"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>กำลังบันทึก...</span>
                </>
              ) : isEditMode ? (
                <>
                  <Save className="h-4 w-4" />
                  <span>บันทึกการแก้ไข</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>บันทึกยอด PVD</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
