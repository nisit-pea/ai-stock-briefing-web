import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Loader2, Pencil, Plus, Save, Wallet, X } from 'lucide-react';
import { formatThbAmount } from '../../utils/portfolioCalculations';

const DEFAULT_USDT_RATE = '34.00';

function parseInputNum(raw) {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim().replace(/,/g, '');
  if (trimmed === '') return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function formatDefaultFxRate(value) {
  const num = parseInputNum(value);
  if (num === null || num <= 0) return DEFAULT_USDT_RATE;
  return Number(num.toFixed(4)).toString();
}

export function OtherCashModal({
  isOpen,
  onClose,
  initialData = null,
  defaultUsdtRate = null,
  onSubmit,
  submitting = false,
}) {
  const isEditMode = Boolean(initialData?.id);

  const [accountName, setAccountName] = useState('');
  const [assetGroup, setAssetGroup] = useState('CRYPTO'); // 'CRYPTO' | 'GOLD_TH'
  const [currency, setCurrency] = useState('THB'); // 'THB' | 'USDT'
  const [balance, setBalance] = useState('');
  const [fxRateThb, setFxRateThb] = useState(() => formatDefaultFxRate(defaultUsdtRate));
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);

    if (initialData?.id) {
      const cur = String(initialData?.currency ?? 'THB').trim().toUpperCase() === 'USDT' ? 'USDT' : 'THB';
      const grp = String(initialData?.asset_group ?? 'CRYPTO').trim().toUpperCase() === 'GOLD_TH' ? 'GOLD_TH' : 'CRYPTO';
      setAccountName(String(initialData?.account_name ?? '').trim());
      setAssetGroup(grp);
      setCurrency(cur);
      setBalance(
        initialData?.balance !== null && initialData?.balance !== undefined
          ? String(initialData.balance)
          : ''
      );
      setFxRateThb(
        cur === 'USDT'
          ? formatDefaultFxRate(initialData?.fx_rate_thb ?? defaultUsdtRate)
          : '1'
      );
      setNote(String(initialData?.note ?? '').trim());
    } else {
      setAccountName('');
      setAssetGroup('CRYPTO');
      setCurrency('THB');
      setBalance('');
      setFxRateThb(formatDefaultFxRate(defaultUsdtRate));
      setNote('');
    }
  }, [isOpen, initialData, defaultUsdtRate]);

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

  const isUsdt = currency === 'USDT';

  const previewThb = useMemo(() => {
    const balNum = parseInputNum(balance);
    if (balNum === null || balNum < 0) return null;
    const fxNum = isUsdt ? parseInputNum(fxRateThb) : 1;
    if (fxNum === null || fxNum <= 0) return null;
    return Number((balNum * fxNum).toFixed(2));
  }, [balance, isUsdt, fxRateThb]);

  if (!isOpen) return null;

  const handleCurrencyChange = (nextCurrency) => {
    setCurrency(nextCurrency);
    if (nextCurrency === 'THB') {
      setFxRateThb('1');
    } else {
      const currentFx = parseInputNum(fxRateThb);
      if (currentFx === null || currentFx <= 1) {
        setFxRateThb(formatDefaultFxRate(defaultUsdtRate));
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = accountName.trim();
    const balNum = parseInputNum(balance);
    const fxNum = isUsdt ? parseInputNum(fxRateThb) : 1;

    if (!trimmedName) {
      setFormError('กรุณากรอกชื่อบัญชีเงินสด');
      return;
    }
    if (balNum === null || balNum < 0) {
      setFormError('กรุณากรอกยอดคงเหลือเป็นตัวเลขที่ไม่ติดลบ');
      return;
    }
    if (isUsdt && (fxNum === null || fxNum <= 0)) {
      setFormError('กรุณากรอกเรท THB/USDT ให้มากกว่า 0');
      return;
    }

    // Never include `balance_thb` (GENERATED ALWAYS column in Supabase)
    const payload = {
      account_name: trimmedName,
      asset_group: assetGroup,
      currency,
      balance: balNum,
      fx_rate_thb: isUsdt ? fxNum : 1,
      note: note.trim() || null,
    };

    try {
      await onSubmit?.(payload, initialData?.id ?? null);
      onClose?.();
    } catch (err) {
      setFormError(err?.message ?? 'ไม่สามารถบันทึกข้อมูลบัญชีเงินสดได้ กรุณาลองใหม่อีกครั้ง');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="other-cash-modal-title"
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
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-200 bg-cyan-50 text-cyan-600 dark:border-cyan-500/40 dark:bg-cyan-500/15 dark:text-cyan-400">
              {isEditMode ? <Pencil className="h-4 w-4" /> : <Wallet className="h-4 w-4" />}
            </span>
            <div className="min-w-0">
              <h2
                id="other-cash-modal-title"
                className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-lg"
              >
                {isEditMode ? 'แก้ไขบัญชีเงินสด' : 'เพิ่มบัญชีเงินสด (Crypto & ทองคำ)'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                บันทึกยอดเงินสดรอลงทุนแยกจากพอร์ตหุ้นลงตาราง other_cash_balances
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

            {/* Account Name */}
            <div>
              <label
                htmlFor="other-cash-account-name"
                className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
              >
                ชื่อบัญชีเงินสด <span className="text-[#F43F5E]">*</span>
              </label>
              <input
                id="other-cash-account-name"
                type="text"
                maxLength={120}
                required
                disabled={submitting}
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder="เช่น Bitkub THB / Binance USDT / บัญชีออมทอง"
                className="input-executive w-full px-3 py-2 text-sm md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            {/* Asset Group + Currency */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <span className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300">
                  พอร์ต <span className="text-[#F43F5E]">*</span>
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    {
                      value: 'CRYPTO',
                      label: 'Crypto',
                      activeClass:
                        'border-violet-500 bg-violet-500 text-white dark:border-violet-500 dark:bg-violet-500',
                    },
                    {
                      value: 'GOLD_TH',
                      label: 'ทองคำไทย',
                      activeClass:
                        'border-amber-500 bg-amber-500 text-white dark:border-amber-500 dark:bg-amber-500',
                    },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={submitting}
                      onClick={() => setAssetGroup(opt.value)}
                      className={`cursor-pointer rounded-md border px-2.5 py-2 text-xs md:text-sm font-bold transition-colors ${
                        assetGroup === opt.value
                          ? `${opt.activeClass} shadow-xs`
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300">
                  สกุลเงิน <span className="text-[#F43F5E]">*</span>
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: 'THB', label: 'THB (฿)' },
                    { value: 'USDT', label: 'USDT' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={submitting}
                      onClick={() => handleCurrencyChange(opt.value)}
                      className={`cursor-pointer rounded-md border px-2.5 py-2 text-xs md:text-sm font-bold transition-colors ${
                        currency === opt.value
                          ? 'border-[#0284C7] bg-[#0284C7] text-white shadow-xs dark:border-sky-500 dark:bg-sky-500'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Balance + Optional FX Rate */}
            <div className={`grid grid-cols-1 gap-4 ${isUsdt ? 'sm:grid-cols-2' : ''}`}>
              <div>
                <label
                  htmlFor="other-cash-balance"
                  className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  ยอดคงเหลือ ({currency}) <span className="text-[#F43F5E]">*</span>
                </label>
                <input
                  id="other-cash-balance"
                  type="number"
                  step="any"
                  min="0"
                  required
                  disabled={submitting}
                  value={balance}
                  onChange={(e) => setBalance(e.target.value)}
                  placeholder={isUsdt ? 'เช่น 1500.00' : 'เช่น 50000.00'}
                  className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              {isUsdt && (
                <div>
                  <label
                    htmlFor="other-cash-fx"
                    className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                  >
                    เรท THB/USDT <span className="text-[#F43F5E]">*</span>
                  </label>
                  <input
                    id="other-cash-fx"
                    type="number"
                    step="any"
                    min="0"
                    required
                    disabled={submitting}
                    value={fxRateThb}
                    onChange={(e) => setFxRateThb(e.target.value)}
                    placeholder="เช่น 34.00"
                    className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              )}
            </div>

            {/* Note */}
            <div>
              <label
                htmlFor="other-cash-note"
                className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
              >
                หมายเหตุ{' '}
                <span className="font-normal text-slate-500 dark:text-slate-400">(ไม่บังคับ)</span>
              </label>
              <input
                id="other-cash-note"
                type="text"
                maxLength={250}
                disabled={submitting}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น เงินรอช้อน BTC / เงินสำรองซื้อทอง"
                className="input-executive w-full px-3 py-2 text-sm md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            {/* Real-time THB Preview */}
            <div className="rounded-lg border border-cyan-200 bg-cyan-50/70 p-3.5 dark:border-cyan-500/35 dark:bg-cyan-500/10">
              <div className="flex items-center justify-between gap-4 text-xs md:text-sm tabular-nums">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  ยอดเทียบเท่าเงินบาท (THB)
                </span>
                <span className="font-display text-base md:text-lg font-bold text-cyan-700 dark:text-cyan-300">
                  {previewThb !== null ? formatThbAmount(previewThb) : '—'}
                </span>
              </div>
              {isUsdt && (
                <p className="mt-1 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                  คำนวณจากยอด {balance || '0'} USDT × เรท {fxRateThb || '0'} THB/USDT
                </p>
              )}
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
                  <span>เพิ่มบัญชีเงินสด</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
