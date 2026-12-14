import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Loader2, Pencil, Plus, Save, Wallet, X } from 'lucide-react';
import { formatThbAmount } from '../../utils/portfolioCalculations';

const DEFAULT_FX_RATE = '34.00';

const CASH_CURRENCY_OPTIONS = [
  { value: 'THB', label: 'THB (฿)' },
  { value: 'USD', label: 'USD ($)' },
  { value: 'USDT', label: 'USDT' },
];

function normalizeCashCurrency(raw) {
  const cur = String(raw ?? 'THB').trim().toUpperCase();
  if (cur === 'USD') return 'USD';
  if (cur === 'USDT') return 'USDT';
  return 'THB';
}

function parseInputNum(raw) {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim().replace(/,/g, '');
  if (trimmed === '') return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function formatDefaultFxRate(value) {
  const num = parseInputNum(value);
  if (num === null || num <= 0) return DEFAULT_FX_RATE;
  return Number(num.toFixed(4)).toString();
}

export function OtherCashModal({
  isOpen,
  onClose,
  initialData = null,
  defaultUsdtRate = null,
  defaultUsdThbRate = null,
  onSubmit,
  submitting = false,
}) {
  const isEditMode = Boolean(initialData?.id);

  const [accountName, setAccountName] = useState('');
  const [assetGroup, setAssetGroup] = useState('CRYPTO'); // 'CRYPTO' | 'GOLD_TH'
  const [currency, setCurrency] = useState('THB'); // 'THB' | 'USD' | 'USDT'
  const [balance, setBalance] = useState('');
  const [fxRateThb, setFxRateThb] = useState(() => formatDefaultFxRate(defaultUsdtRate));
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);

    if (initialData?.id) {
      const cur = normalizeCashCurrency(initialData?.currency);
      const grp = String(initialData?.asset_group ?? 'CRYPTO').trim().toUpperCase() === 'GOLD_TH' ? 'GOLD_TH' : 'CRYPTO';
      setAccountName(String(initialData?.account_name ?? '').trim());
      setAssetGroup(grp);
      setCurrency(cur);
      setBalance(
        initialData?.balance !== null && initialData?.balance !== undefined
          ? String(initialData.balance)
          : ''
      );
      if (cur === 'USD') {
        setFxRateThb(formatDefaultFxRate(initialData?.fx_rate_thb ?? defaultUsdThbRate));
      } else if (cur === 'USDT') {
        setFxRateThb(formatDefaultFxRate(initialData?.fx_rate_thb ?? defaultUsdtRate));
      } else {
        setFxRateThb('1');
      }
      setNote(String(initialData?.note ?? '').trim());
    } else {
      setAccountName('');
      setAssetGroup('CRYPTO');
      setCurrency('THB');
      setBalance('');
      setFxRateThb('1');
      setNote('');
    }
  }, [isOpen, initialData, defaultUsdtRate, defaultUsdThbRate]);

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

  const isUsd = currency === 'USD';
  const isUsdt = currency === 'USDT';
  const isForeignCurrency = isUsd || isUsdt;

  const previewThb = useMemo(() => {
    const balNum = parseInputNum(balance);
    if (balNum === null || balNum < 0) return null;
    const fxNum = isForeignCurrency ? parseInputNum(fxRateThb) : 1;
    if (fxNum === null || fxNum <= 0) return null;
    return Number((balNum * fxNum).toFixed(2));
  }, [balance, isForeignCurrency, fxRateThb]);

  if (!isOpen) return null;

  const handleCurrencyChange = (nextCurrency) => {
    const normalized = normalizeCashCurrency(nextCurrency);
    setCurrency(normalized);
    if (normalized === 'THB') {
      setFxRateThb('1');
    } else if (normalized === 'USD') {
      const existingUsdFx =
        isEditMode && normalizeCashCurrency(initialData?.currency) === 'USD'
          ? initialData?.fx_rate_thb
          : null;
      setFxRateThb(formatDefaultFxRate(existingUsdFx ?? defaultUsdThbRate));
    } else {
      const existingUsdtFx =
        isEditMode && normalizeCashCurrency(initialData?.currency) === 'USDT'
          ? initialData?.fx_rate_thb
          : null;
      setFxRateThb(formatDefaultFxRate(existingUsdtFx ?? defaultUsdtRate));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = accountName.trim();
    const balNum = parseInputNum(balance);
    const fxNum = isForeignCurrency ? parseInputNum(fxRateThb) : 1;

    if (!trimmedName) {
      setFormError('กรุณากรอกชื่อบัญชีเงินสด');
      return;
    }
    if (balNum === null || balNum < 0) {
      setFormError('กรุณากรอกยอดคงเหลือเป็นตัวเลขที่ไม่ติดลบ');
      return;
    }
    if (isForeignCurrency && (fxNum === null || fxNum <= 0)) {
      setFormError(
        isUsd
          ? 'กรุณากรอกอัตราแลกเปลี่ยน USD/THB ให้มากกว่า 0'
          : 'กรุณากรอกเรท THB/USDT ให้มากกว่า 0'
      );
      return;
    }

    // Never include `balance_thb` (GENERATED ALWAYS column in Supabase)
    const payload = {
      account_name: trimmedName,
      asset_group: assetGroup,
      currency,
      balance: balNum,
      fx_rate_thb: isForeignCurrency ? fxNum : 1,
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
      className="modal-backdrop-global fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-container-global flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              {isEditMode ? <Pencil className="h-4 w-4" /> : <Wallet className="h-4 w-4" />}
            </span>
            <div className="min-w-0">
              <h2
                id="other-cash-modal-title"
                className="font-display text-base font-bold tracking-tight text-[var(--text-primary)] sm:text-lg"
              >
                {isEditMode ? 'แก้ไขบัญชีเงินสด' : 'เพิ่มบัญชีเงินสด (Crypto & ทองคำ)'}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                บันทึกยอดเงินสดรอลงทุนแยกจากพอร์ตหุ้นลงตาราง other_cash_balances
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-soft)] hover:text-[var(--text-primary)] disabled:opacity-50"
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
                className="flex items-start gap-2.5 rounded-2xl border border-[color-mix(in_srgb,var(--color-critical)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-critical)_10%,transparent)] px-3.5 py-2.5 text-xs text-[var(--color-critical)] md:text-sm"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Account Name */}
            <div>
              <label
                htmlFor="other-cash-account-name"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
              >
                ชื่อบัญชีเงินสด <span className="text-[var(--color-critical)]">*</span>
              </label>
              <input
                id="other-cash-account-name"
                type="text"
                maxLength={120}
                required
                disabled={submitting}
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder="เช่น Global Savings (USD) / Bitkub THB / Binance USDT"
                className="input-executive w-full px-3 py-2 text-sm md:text-base"
              />
            </div>

            {/* Asset Group + Currency */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm">
                  พอร์ต <span className="text-[var(--color-critical)]">*</span>
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    {
                      value: 'CRYPTO',
                      label: 'Crypto',
                      activeClass:
                        'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white',
                    },
                    {
                      value: 'GOLD_TH',
                      label: 'ทองคำไทย',
                      activeClass:
                        'border-[var(--color-attention)] bg-[var(--color-attention)] text-[#0A1317]',
                    },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={submitting}
                      onClick={() => setAssetGroup(opt.value)}
                      className={`cursor-pointer rounded-full border px-2.5 py-2 text-xs font-bold transition-colors md:text-sm ${
                        assetGroup === opt.value
                          ? opt.activeClass
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-secondary)] hover:border-[var(--border-input)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm">
                  สกุลเงิน <span className="text-[var(--color-critical)]">*</span>
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {CASH_CURRENCY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={submitting}
                      onClick={() => handleCurrencyChange(opt.value)}
                      className={`cursor-pointer rounded-full border px-2 py-2 text-xs font-bold transition-colors ${
                        currency === opt.value
                          ? opt.value === 'USD'
                            ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                            : 'border-[var(--btn-ink)] bg-[var(--btn-ink)] text-[var(--btn-on-ink)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-secondary)] hover:border-[var(--border-input)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Balance + Optional FX Rate */}
            <div className={`grid grid-cols-1 gap-4 ${isForeignCurrency ? 'sm:grid-cols-2' : ''}`}>
              <div>
                <label
                  htmlFor="other-cash-balance"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  ยอดคงเหลือ ({currency}) <span className="text-[var(--color-critical)]">*</span>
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
                  placeholder={isForeignCurrency ? 'เช่น 1500.00' : 'เช่น 50000.00'}
                  className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums md:text-base"
                />
              </div>

              {isForeignCurrency && (
                <div>
                  <label
                    htmlFor="other-cash-fx"
                    className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                  >
                    {isUsd ? 'อัตราแลกเปลี่ยน USD/THB' : 'เรท THB/USDT'}{' '}
                    <span className="text-[var(--color-critical)]">*</span>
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
                    placeholder={
                      isUsd
                        ? `เช่น ${formatDefaultFxRate(defaultUsdThbRate)}`
                        : `เช่น ${formatDefaultFxRate(defaultUsdtRate)}`
                    }
                    className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums md:text-base"
                  />
                  {isUsd && (
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      ค่าเริ่มต้นจากอัตรา USD/THB ล่าสุดของพอร์ต (แก้ไขเองได้)
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Note */}
            <div>
              <label
                htmlFor="other-cash-note"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
              >
                หมายเหตุ{' '}
                <span className="font-normal text-[var(--text-muted)]">(ไม่บังคับ)</span>
              </label>
              <input
                id="other-cash-note"
                type="text"
                maxLength={250}
                disabled={submitting}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น บัญชี Global Savings เป๋าตัง / เงินรอช้อน BTC"
                className="input-executive w-full px-3 py-2 text-sm md:text-base"
              />
            </div>

            {/* Real-time THB Preview */}
            <div className="rounded-2xl border border-[color-mix(in_srgb,var(--brand-primary)_25%,transparent)] bg-[var(--brand-tint)] p-4">
              <div className="flex items-center justify-between gap-4 text-xs tabular-nums md:text-sm">
                <span className="font-semibold text-[var(--text-secondary)]">
                  ยอดเทียบเท่าเงินบาท (THB)
                </span>
                <span className="font-display text-base font-bold text-[var(--brand-primary)] md:text-lg">
                  {previewThb !== null ? formatThbAmount(previewThb) : '—'}
                </span>
              </div>
              {isUsd && (
                <p className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
                  คำนวณจากยอด ${balance || '0'} USD × เรท {fxRateThb || '0'} THB/USD
                </p>
              )}
              {isUsdt && (
                <p className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
                  คำนวณจากยอด {balance || '0'} USDT × เรท {fxRateThb || '0'} THB/USDT
                </p>
              )}
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-4 py-3.5 sm:px-6">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="btn-pill-outline text-xs md:text-sm"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-pill-cobalt text-xs md:text-sm"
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
