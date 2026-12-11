import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Loader2,
  Plus,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatNumber, toFiniteNumber } from '../../lib/formatters';
import { formatThbAmount, resolveFxRateToThb } from '../../utils/portfolioCalculations';
import {
  addDaysToIso,
  getDefaultWhtByCurrency,
  getTodayBangkokIso,
} from '../../hooks/useStockDividendCalendar';

const WHT_PRESETS = [0, 10, 15, 25, 30];

const STATUS_OPTIONS = [
  {
    id: 'ESTIMATED',
    label: 'คาดการณ์',
    sublabel: 'ESTIMATED',
    activeClass:
      'border-amber-500 bg-amber-500 text-white shadow-xs dark:border-amber-500 dark:bg-amber-500',
  },
  {
    id: 'CONFIRMED',
    label: 'ประกาศแล้ว',
    sublabel: 'CONFIRMED',
    activeClass:
      'border-[#10B981] bg-[#10B981] text-white shadow-xs dark:border-emerald-500 dark:bg-emerald-500',
  },
  {
    id: 'PAID',
    label: 'รับแล้ว',
    sublabel: 'PAID',
    activeClass:
      'border-[#0284C7] bg-[#0284C7] text-white shadow-xs dark:border-sky-500 dark:bg-sky-500',
  },
];

function parseInputNum(raw) {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim().replace(/,/g, '');
  if (trimmed === '') return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

export function DividendCalendarModal({
  isOpen,
  onClose,
  initialRow = null,
  stocks = [],
  portfolioSummary = null,
  onSubmit,
  submitting = false,
}) {
  const isEditMode = Boolean(initialRow?.id);

  const heldStocks = useMemo(() => {
    const list = (Array.isArray(stocks) ? stocks : []).filter(
      (s) => Boolean(s?.symbol) && (toFiniteNumber(s?.holding_amount) ?? 0) > 0
    );
    return list.sort((a, b) =>
      String(a?.symbol ?? '').localeCompare(String(b?.symbol ?? ''))
    );
  }, [stocks]);

  const [symbol, setSymbol] = useState('');
  const [exDate, setExDate] = useState(getTodayBangkokIso);
  const [payDate, setPayDate] = useState('');
  const [isPayDateManual, setIsPayDateManual] = useState(false);
  const [dpsLocal, setDpsLocal] = useState('');
  const [whtPct, setWhtPct] = useState('10');
  const [status, setStatus] = useState('CONFIRMED');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState(null);

  const selectedStock = useMemo(() => {
    const target = String(symbol ?? '').trim().toUpperCase();
    if (!target) return null;
    const allList = Array.isArray(stocks) ? stocks : [];
    return (
      allList.find(
        (s) => String(s?.symbol ?? '').trim().toUpperCase() === target
      ) ?? null
    );
  }, [stocks, symbol]);

  // Initialize form whenever modal opens or initialRow changes
  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);

    if (initialRow?.id) {
      setSymbol(String(initialRow.symbol ?? '').trim().toUpperCase());
      setExDate(initialRow.ex_date || getTodayBangkokIso());
      setPayDate(initialRow.pay_date || '');
      setIsPayDateManual(true);
      setDpsLocal(
        initialRow.dps_local !== null && initialRow.dps_local !== undefined
          ? String(initialRow.dps_local)
          : ''
      );
      setWhtPct(
        initialRow.wht_pct !== null && initialRow.wht_pct !== undefined
          ? String(initialRow.wht_pct)
          : String(getDefaultWhtByCurrency(initialRow.currency))
      );
      setStatus(initialRow.status || 'CONFIRMED');
      setNote(initialRow.note || '');
      return;
    }

    const firstStock = heldStocks[0] ?? null;
    const todayIso = getTodayBangkokIso();
    const defaultCur = String(firstStock?.currency ?? 'THB').trim().toUpperCase() || 'THB';
    setSymbol(firstStock?.symbol ? String(firstStock.symbol).trim().toUpperCase() : '');
    setExDate(todayIso);
    setPayDate(addDaysToIso(todayIso, 18));
    setIsPayDateManual(false);
    setDpsLocal('');
    setWhtPct(String(getDefaultWhtByCurrency(defaultCur)));
    setStatus('CONFIRMED');
    setNote('');
  }, [isOpen, initialRow, heldStocks]);

  // Auto-sync pay_date = ex_date + 18 days in Add mode unless manually edited
  useEffect(() => {
    if (!isOpen || isEditMode || isPayDateManual) return;
    if (exDate) {
      setPayDate(addDaysToIso(exDate, 18));
    }
  }, [isOpen, isEditMode, isPayDateManual, exDate]);

  // Close on Escape and lock body scroll while open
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

  const effectiveCurrency =
    String(
      (isEditMode ? initialRow?.currency : null) ??
        selectedStock?.currency ??
        'THB'
    )
      .trim()
      .toUpperCase() || 'THB';

  const effectiveHoldingAmount =
    toFiniteNumber(selectedStock?.holding_amount) ??
    toFiniteNumber(initialRow?.holding_amount) ??
    0;

  const effectiveFxRate = useMemo(() => {
    const liveFx = resolveFxRateToThb(effectiveCurrency, portfolioSummary);
    if (liveFx !== null && liveFx > 0) return liveFx;
    const rowFx = toFiniteNumber(initialRow?.fx_rate_thb);
    if (rowFx !== null && rowFx > 0) return rowFx;
    if (effectiveCurrency === 'USD') return 34.0;
    if (effectiveCurrency === 'HKD') return 4.4;
    return 1.0;
  }, [effectiveCurrency, portfolioSummary, initialRow]);

  const previewCalc = useMemo(() => {
    const dpsNum = parseInputNum(dpsLocal);
    const whtNum = parseInputNum(whtPct) ?? 0;
    if (dpsNum === null || dpsNum <= 0 || effectiveHoldingAmount <= 0) {
      return null;
    }
    const grossThb = effectiveHoldingAmount * dpsNum * effectiveFxRate;
    const safeWht = Math.max(0, Math.min(100, whtNum));
    const whtThb = grossThb * (safeWht / 100);
    const netThb = grossThb - whtThb;
    return {
      grossThb,
      whtThb,
      netThb,
      safeWht,
    };
  }, [dpsLocal, whtPct, effectiveHoldingAmount, effectiveFxRate]);

  if (!isOpen) return null;

  const handleSymbolChange = (nextSymbol) => {
    const upper = String(nextSymbol ?? '').trim().toUpperCase();
    setSymbol(upper);
    const found = heldStocks.find(
      (s) => String(s?.symbol ?? '').trim().toUpperCase() === upper
    );
    if (found) {
      const nextCur = String(found?.currency ?? 'THB').trim().toUpperCase() || 'THB';
      setWhtPct(String(getDefaultWhtByCurrency(nextCur)));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);

    const dpsNum = parseInputNum(dpsLocal);
    const whtNum = parseInputNum(whtPct);

    if (!symbol.trim()) {
      setFormError('กรุณาเลือกหุ้นที่ต้องการบันทึก');
      return;
    }
    if (!exDate) {
      setFormError('กรุณาระบุวันขึ้น XD (ex_date)');
      return;
    }
    if (payDate && payDate < exDate) {
      setFormError('วันจ่ายเงินปันผล (pay_date) ต้องไม่น้อยกว่าวันขึ้น XD');
      return;
    }
    if (dpsNum === null || dpsNum <= 0) {
      setFormError(`กรุณากรอกอัตราปันผลต่อหุ้น (${effectiveCurrency}) ให้มากกว่า 0`);
      return;
    }
    if (whtNum === null || whtNum < 0 || whtNum > 100) {
      setFormError('ภาษีหัก ณ ที่จ่าย (WHT %) ต้องอยู่ระหว่าง 0 ถึง 100');
      return;
    }

    const writablePayload = {
      ticker_id: selectedStock?.id ?? initialRow?.ticker_id ?? null,
      symbol: symbol.trim().toUpperCase(),
      currency: effectiveCurrency,
      ex_date: exDate,
      pay_date: payDate || null,
      dps_local: dpsNum,
      wht_pct: whtNum,
      status,
      note: note.trim() || null,
    };

    try {
      await onSubmit?.(writablePayload, initialRow?.id ?? null);
      onClose?.();
    } catch (err) {
      setFormError(err?.message ?? 'ไม่สามารถบันทึกรายการปฏิทินปันผลได้ กรุณาลองใหม่อีกครั้ง');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dividend-calendar-modal-title"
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
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#BAE6FD] bg-[#E0F2FE] text-[#0284C7] dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-400">
              <CalendarDays className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="dividend-calendar-modal-title"
                className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-lg"
              >
                {isEditMode ? `ยืนยัน / แก้ไขรอบปันผล (${symbol})` : 'เพิ่มรอบปันผล (XD Calendar)'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                บันทึกลงตาราง stock_dividend_calendar ด้วย source = MANUAL
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="cursor-pointer rounded p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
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

            {/* Symbol Selector (Add) or Locked Summary (Edit) */}
            <div>
              <label
                htmlFor="div-cal-symbol"
                className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
              >
                หุ้นในพอร์ต (Symbol) <span className="text-[#F43F5E]">*</span>
              </label>
              {isEditMode ? (
                <div className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800/80">
                  <div className="min-w-0">
                    <span className="font-display font-bold text-slate-900 dark:text-slate-50">
                      {symbol}
                    </span>
                    {selectedStock?.company_name && (
                      <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                        {selectedStock.company_name}
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700 tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    {effectiveCurrency} • ถือ {formatNumber(effectiveHoldingAmount, 0)} หุ้น
                  </span>
                </div>
              ) : (
                <select
                  id="div-cal-symbol"
                  required
                  disabled={submitting || heldStocks.length === 0}
                  value={symbol}
                  onChange={(e) => handleSymbolChange(e.target.value)}
                  className="input-executive w-full cursor-pointer px-3 py-2 text-sm font-medium md:text-base disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {heldStocks.length === 0 ? (
                    <option value="">ไม่พบหุ้นที่ถือครองในพอร์ต (holding_amount &gt; 0)</option>
                  ) : (
                    heldStocks.map((item) => {
                      const sym = String(item.symbol).trim().toUpperCase();
                      const qty = toFiniteNumber(item.holding_amount) ?? 0;
                      const cur = String(item.currency ?? 'THB').trim().toUpperCase();
                      return (
                        <option key={item.id ?? sym} value={sym}>
                          {sym}
                          {item.company_name ? ` — ${item.company_name}` : ''} ({cur} •{' '}
                          {formatNumber(qty, 0)} หุ้น)
                        </option>
                      );
                    })
                  )}
                </select>
              )}
            </div>

            {/* Ex-Date & Pay-Date */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="div-cal-ex-date"
                  className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  วันขึ้น XD (ex_date) <span className="text-[#F43F5E]">*</span>
                </label>
                <input
                  id="div-cal-ex-date"
                  type="date"
                  required
                  disabled={submitting}
                  value={exDate}
                  onChange={(e) => setExDate(e.target.value)}
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="div-cal-pay-date"
                  className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  วันจ่ายปันผล (pay_date)
                </label>
                <input
                  id="div-cal-pay-date"
                  type="date"
                  disabled={submitting}
                  value={payDate}
                  onChange={(e) => {
                    setIsPayDateManual(true);
                    setPayDate(e.target.value);
                  }}
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            {/* DPS Local & WHT % */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="div-cal-dps"
                  className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  ปันผลต่อหุ้น — DPS ({effectiveCurrency}) <span className="text-[#F43F5E]">*</span>
                </label>
                <input
                  id="div-cal-dps"
                  type="number"
                  step="any"
                  min="0"
                  required
                  disabled={submitting}
                  value={dpsLocal}
                  onChange={(e) => setDpsLocal(e.target.value)}
                  placeholder={effectiveCurrency === 'THB' ? 'เช่น 0.50' : 'เช่น 0.25'}
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="div-cal-wht"
                  className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  ภาษีหัก ณ ที่จ่าย — WHT (%) <span className="text-[#F43F5E]">*</span>
                </label>
                <input
                  id="div-cal-wht"
                  type="number"
                  step="any"
                  min="0"
                  max="100"
                  required
                  disabled={submitting}
                  value={whtPct}
                  onChange={(e) => setWhtPct(e.target.value)}
                  placeholder="เช่น 10 หรือ 15"
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  {WHT_PRESETS.map((preset) => {
                    const isSelected = parseInputNum(whtPct) === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        disabled={submitting}
                        onClick={() => setWhtPct(String(preset))}
                        className={`cursor-pointer rounded border px-2 py-0.5 text-[11px] font-semibold tabular-nums transition-colors ${
                          isSelected
                            ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0284C7] dark:border-sky-500 dark:bg-sky-500/20 dark:text-sky-300'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
                        }`}
                      >
                        {preset}%
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Status Toggle */}
            <div>
              <span className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300">
                สถานะ (Status) <span className="text-[#F43F5E]">*</span>
              </span>
              <div className="grid grid-cols-3 gap-2">
                {STATUS_OPTIONS.map((opt) => {
                  const active = status === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={submitting}
                      onClick={() => setStatus(opt.id)}
                      className={`cursor-pointer rounded-md border px-2.5 py-2 text-center transition-colors ${
                        active
                          ? opt.activeClass
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-slate-100'
                      }`}
                    >
                      <div className="text-xs md:text-sm font-bold">{opt.label}</div>
                      <div
                        className={`text-[10px] font-medium ${
                          active ? 'text-white/85' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {opt.sublabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Note */}
            <div>
              <label
                htmlFor="div-cal-note"
                className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
              >
                หมายเหตุ{' '}
                <span className="font-normal text-slate-500 dark:text-slate-400">(ไม่บังคับ)</span>
              </label>
              <input
                id="div-cal-note"
                type="text"
                maxLength={250}
                disabled={submitting}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น ปันผลงวดครึ่งปีหลัง / หุ้น ADR หัก WHT 25%"
                className="input-executive w-full px-3 py-2 text-sm md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            {/* Live Calculation Preview */}
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700/80 dark:bg-slate-800/80">
              <div className="flex items-center justify-between gap-3 text-xs md:text-sm tabular-nums">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  ยอดปันผลสุทธิคาดการณ์ (หลังหัก WHT)
                </span>
                <span className="font-display text-base md:text-lg font-bold text-[#10B981] dark:text-emerald-400">
                  {previewCalc ? formatThbAmount(previewCalc.netThb) : '—'}
                </span>
              </div>
              {previewCalc && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                  <span>
                    ก่อนหักภาษี: {formatThbAmount(previewCalc.grossThb)} • หัก WHT (
                    {previewCalc.safeWht}%): -{formatThbAmount(previewCalc.whtThb)}
                  </span>
                  {effectiveCurrency !== 'THB' && (
                    <span>
                      FX: {formatNumber(effectiveFxRate, 2)} THB/{effectiveCurrency}
                    </span>
                  )}
                </div>
              )}
              <div className="flex items-center gap-1.5 border-t border-slate-200/80 pt-2 text-[11px] text-slate-500 dark:border-slate-700/80 dark:text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#10B981] dark:text-emerald-400" />
                <span>
                  เมื่อกดบันทึก ระบบจะกำหนด source = MANUAL เพื่อไม่ให้สคริปต์อัตโนมัติมาเขียนทับ
                </span>
              </div>
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900/60 sm:px-6">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="cursor-pointer rounded-md border border-slate-200 bg-white px-4 py-2 text-xs md:text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting || (!isEditMode && heldStocks.length === 0)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#0284C7] px-4 py-2 text-xs md:text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-sky-500 dark:hover:bg-sky-400 dark:focus:ring-offset-[#111827]"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>กำลังบันทึก...</span>
                </>
              ) : isEditMode ? (
                <>
                  <Save className="h-4 w-4" />
                  <span>บันทึกและยืนยัน</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>เพิ่มรอบปันผล</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
