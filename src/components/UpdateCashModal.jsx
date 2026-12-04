import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Calculator, Loader2, Wallet, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatNumber, toFiniteNumber } from '../lib/formatters';
import { formatSignedThbAmount, formatThbAmount } from '../utils/portfolioCalculations';

function parseCashInput(raw) {
  if (raw === null || raw === undefined) return 0;
  const trimmed = String(raw).trim().replace(/,/g, '');
  if (trimmed === '') return 0;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

export function UpdateCashModal({
  isOpen,
  portfolioSummary = null,
  session = null,
  onClose,
  onSuccess,
}) {
  const [cashThb, setCashThb] = useState('');
  const [cashUsd, setCashUsd] = useState('');
  const [cashHkd, setCashHkd] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  // Reset form and feedback banners whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setCashThb('');
    setCashUsd('');
    setCashHkd('');
    setErrorMsg(null);
  }, [isOpen]);

  // Close on Escape and lock body scroll while open
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        onClose?.();
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, submitting, onClose]);

  const currentTotalCashThb = toFiniteNumber(portfolioSummary?.total_cash_thb);
  const rawFxUsd = toFiniteNumber(portfolioSummary?.fx_usd_thb);
  const rawFxHkd = toFiniteNumber(portfolioSummary?.fx_hkd_thb);
  const fxUsdThb = rawFxUsd !== null && rawFxUsd > 0 ? rawFxUsd : null;
  const fxHkdThb = rawFxHkd !== null && rawFxHkd > 0 ? rawFxHkd : null;

  const preview = useMemo(() => {
    const thbNum = parseCashInput(cashThb);
    const usdNum = parseCashInput(cashUsd);
    const hkdNum = parseCashInput(cashHkd);

    if (
      thbNum === null ||
      usdNum === null ||
      hkdNum === null ||
      thbNum < 0 ||
      usdNum < 0 ||
      hkdNum < 0
    ) {
      return {
        usdInThb: null,
        hkdInThb: null,
        missingFxForUsd: false,
        missingFxForHkd: false,
        newTotalCashThb: null,
        diffThb: null,
      };
    }

    const missingFxForUsd = usdNum > 0 && fxUsdThb === null;
    const missingFxForHkd = hkdNum > 0 && fxHkdThb === null;

    const usdInThb = fxUsdThb !== null ? usdNum * fxUsdThb : null;
    const hkdInThb = fxHkdThb !== null ? hkdNum * fxHkdThb : null;

    if (missingFxForUsd || missingFxForHkd) {
      return {
        usdInThb,
        hkdInThb,
        missingFxForUsd,
        missingFxForHkd,
        newTotalCashThb: null,
        diffThb: null,
      };
    }

    const newTotalCashThb = thbNum + (usdNum > 0 ? usdInThb : 0) + (hkdNum > 0 ? hkdInThb : 0);
    const diffThb =
      currentTotalCashThb !== null ? newTotalCashThb - currentTotalCashThb : null;

    return {
      usdInThb,
      hkdInThb,
      missingFxForUsd: false,
      missingFxForHkd: false,
      newTotalCashThb,
      diffThb,
    };
  }, [cashThb, cashUsd, cashHkd, fxUsdThb, fxHkdThb, currentTotalCashThb]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);

    const parsedThb = parseCashInput(cashThb);
    const parsedUsd = parseCashInput(cashUsd);
    const parsedHkd = parseCashInput(cashHkd);

    if (parsedThb === null || parsedUsd === null || parsedHkd === null) {
      setErrorMsg('กรุณากรอกยอดเงินสดเป็นตัวเลขที่ถูกต้อง');
      return;
    }
    if (parsedThb < 0 || parsedUsd < 0 || parsedHkd < 0) {
      setErrorMsg('ยอดเงินสดต้องไม่ติดลบ');
      return;
    }

    const payload = {
      action: 'update_cash',
      cash_thb: Number(parsedThb) || 0,
      cash_usd: Number(parsedUsd) || 0,
      cash_hkd: Number(parsedHkd) || 0,
    };

    setSubmitting(true);
    try {
      let accessToken = session?.access_token ?? null;
      if (!accessToken && supabase) {
        const { data } = await supabase.auth.getSession();
        accessToken = data?.session?.access_token ?? null;
      }

      if (!accessToken) {
        throw new Error('ไม่พบ Session การเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
      }

      const response = await fetch('/api/add-transaction', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok || result?.ok === false) {
        const serverErr =
          result?.error ??
          result?.message ??
          `เกิดข้อผิดพลาดในการบันทึกยอดเงินสด (HTTP ${response.status})`;
        throw new Error(serverErr);
      }

      onSuccess?.();
      onClose?.();
    } catch (err) {
      setErrorMsg(err?.message ?? 'ไม่สามารถบันทึกยอดเงินสดได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSubmitting(false);
    }
  };

  const diffColorClass =
    preview.diffThb === null
      ? 'text-slate-400 dark:text-slate-500'
      : preview.diffThb > 0
        ? 'text-[#10B981]'
        : preview.diffThb < 0
          ? 'text-[#F43F5E]'
          : 'text-slate-600 dark:text-slate-300';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-cash-modal-title"
      onClick={() => {
        if (!submitting) onClose?.();
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-2.5 backdrop-blur-xs sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-[#111827] dark:text-slate-50"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-4 dark:border-slate-800 dark:bg-[#111827] sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-400">
              <Wallet className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="update-cash-modal-title"
                className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-lg"
              >
                แก้ไขยอดเงินสด (Update Cash)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                อัปเดตยอดเงินสดคงเหลือ 3 สกุล (THB / USD / HKD) เข้า Google Sheets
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

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            {/* Top Reference Card: Current Cash + FX Rates */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#0F172A]">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  ยอดเงินสดรวมปัจจุบัน (THB)
                </span>
                <span className="font-display text-lg font-bold text-slate-900 tabular-nums dark:text-slate-50">
                  {currentTotalCashThb !== null ? formatThbAmount(currentTotalCashThb) : '-'}
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200/80 pt-2 text-xs text-slate-600 tabular-nums dark:border-slate-800 dark:text-slate-400">
                <span>
                  USD/THB:{' '}
                  <strong className="font-semibold text-slate-800 dark:text-slate-200">
                    {fxUsdThb !== null ? formatNumber(fxUsdThb, 2) : '-'}
                  </strong>
                </span>
                <span>
                  HKD/THB:{' '}
                  <strong className="font-semibold text-slate-800 dark:text-slate-200">
                    {fxHkdThb !== null ? formatNumber(fxHkdThb, 2) : '-'}
                  </strong>
                </span>
              </div>
            </div>

            {/* Error Alert */}
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs text-[#BE123C] dark:border-[#F43F5E]/40 dark:bg-[#F43F5E]/15 dark:text-[#FDA4AF]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* 3 Currency Inputs */}
            <div className="space-y-3.5">
              {/* 1. THB */}
              <div>
                <label
                  htmlFor="update-cash-thb"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  เงินสด THB (฿)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">
                    ฿
                  </span>
                  <input
                    id="update-cash-thb"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={cashThb}
                    onChange={(e) => setCashThb(e.target.value)}
                    disabled={submitting}
                    placeholder="0.00"
                    className="input-executive w-full py-2 pl-8 pr-3 text-right text-sm font-semibold tabular-nums disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* 2. USD */}
              <div>
                <label
                  htmlFor="update-cash-usd"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  เงินสด USD ($)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">
                    $
                  </span>
                  <input
                    id="update-cash-usd"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={cashUsd}
                    onChange={(e) => setCashUsd(e.target.value)}
                    disabled={submitting}
                    placeholder="0.00"
                    className="input-executive w-full py-2 pl-8 pr-3 text-right text-sm font-semibold tabular-nums disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <p className="mt-1 text-right text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                  {fxUsdThb !== null ? (
                    <>
                      เทียบเท่า:{' '}
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {preview.usdInThb !== null ? formatThbAmount(preview.usdInThb) : '-'}
                      </span>{' '}
                      (เรต {formatNumber(fxUsdThb, 2)} ฿/USD)
                    </>
                  ) : (
                    <span className="text-amber-600 dark:text-amber-400">
                      ไม่พบเรต USD/THB ในฐานข้อมูล (-)
                    </span>
                  )}
                </p>
              </div>

              {/* 3. HKD */}
              <div>
                <label
                  htmlFor="update-cash-hkd"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  เงินสด HKD (HK$)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                    HK$
                  </span>
                  <input
                    id="update-cash-hkd"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={cashHkd}
                    onChange={(e) => setCashHkd(e.target.value)}
                    disabled={submitting}
                    placeholder="0.00"
                    className="input-executive w-full py-2 pl-11 pr-3 text-right text-sm font-semibold tabular-nums disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <p className="mt-1 text-right text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                  {fxHkdThb !== null ? (
                    <>
                      เทียบเท่า:{' '}
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {preview.hkdInThb !== null ? formatThbAmount(preview.hkdInThb) : '-'}
                      </span>{' '}
                      (เรต {formatNumber(fxHkdThb, 2)} ฿/HKD)
                    </>
                  ) : (
                    <span className="text-amber-600 dark:text-amber-400">
                      ไม่พบเรต HKD/THB ในฐานข้อมูล (-)
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* Real-time Preview Summary Box */}
            <div className="rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] p-3.5 dark:border-sky-500/35 dark:bg-sky-500/10">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#0369A1] dark:text-sky-300">
                <Calculator className="h-3.5 w-3.5" />
                <span>สรุปประมาณการยอดเงินสดใหม่</span>
              </div>
              <div className="space-y-1.5 text-xs tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600 dark:text-slate-300">
                    ยอดเงินสดรวมใหม่ (THB)
                  </span>
                  <span className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
                    {preview.newTotalCashThb !== null
                      ? formatThbAmount(preview.newTotalCashThb)
                      : '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-[#BAE6FD]/60 pt-1.5 dark:border-sky-500/20">
                  <span className="text-slate-600 dark:text-slate-300">ส่วนต่างจากยอดเดิม</span>
                  <span className={`font-semibold ${diffColorClass}`}>
                    {preview.diffThb !== null ? formatSignedThbAmount(preview.diffThb) : '-'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-[#0F172A] sm:px-6">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="cursor-pointer rounded border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#0284C7] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-sky-500 dark:hover:bg-sky-400 dark:focus:ring-offset-[#0F172A]"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>กำลังบันทึก...</span>
                </>
              ) : (
                <>
                  <Wallet className="h-3.5 w-3.5" />
                  <span>บันทึกยอดเงินสด</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
