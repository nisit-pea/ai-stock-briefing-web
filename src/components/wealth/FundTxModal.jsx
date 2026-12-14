import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowLeftRight, Loader2, Pencil, Plus, RotateCcw, Save, X } from 'lucide-react';
import { formatThbAmount } from '../../utils/portfolioCalculations';

const FUND_TX_TYPES = [
  {
    value: 'BUY',
    label: 'ซื้อ (BUY)',
    activeClass: 'border-[var(--color-success)] bg-[var(--color-success)] text-white',
  },
  {
    value: 'SELL',
    label: 'ขาย (SELL)',
    activeClass: 'border-[var(--color-critical)] bg-[var(--color-critical)] text-white',
  },
  {
    value: 'SWITCH_IN',
    label: 'สับเปลี่ยนเข้า',
    activeClass: 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white',
  },
  {
    value: 'SWITCH_OUT',
    label: 'สับเปลี่ยนออก',
    activeClass: 'border-[var(--color-attention)] bg-[var(--color-attention)] text-[#0A1317]',
  },
];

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

function getYearFromDateString(dateStr) {
  const year = Number(String(dateStr ?? '').slice(0, 4));
  return Number.isFinite(year) && year >= 2000 && year <= 2100 ? year : new Date().getFullYear();
}

function parseInputNum(raw) {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim().replace(/,/g, '');
  if (trimmed === '') return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

export function FundTxModal({
  isOpen,
  onClose,
  assets = [],
  initialData = null,
  onSubmit,
  submitting = false,
}) {
  const isEditMode = Boolean(initialData?.id);
  const initialDate = getTodayBangkokDate();
  const [txDate, setTxDate] = useState(initialDate);
  const [symbol, setSymbol] = useState('');
  const [txType, setTxType] = useState('BUY'); // 'BUY' | 'SELL' | 'SWITCH_IN' | 'SWITCH_OUT'
  const [quantity, setQuantity] = useState('');
  const [pricePerUnit, setPricePerUnit] = useState('');
  const [fee, setFee] = useState('0');
  const [totalAmountThb, setTotalAmountThb] = useState('');
  const [isTotalManual, setIsTotalManual] = useState(false);
  const [taxYear, setTaxYear] = useState(() => String(getYearFromDateString(initialDate)));
  const [isTaxDeductible, setIsTaxDeductible] = useState(true);
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState(null);

  const selectedAsset = useMemo(
    () =>
      (Array.isArray(assets) ? assets : []).find(
        (a) => String(a?.symbol ?? '').trim().toUpperCase() === symbol.trim().toUpperCase()
      ) ?? null,
    [assets, symbol]
  );

  // Ensure default date & symbol (or pre-fill initialData in edit mode) when opening
  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);

    if (initialData?.id) {
      const initDate = String(initialData?.tx_date ?? '').slice(0, 10) || getTodayBangkokDate();
      const initSymbol = String(initialData?.symbol ?? '').trim().toUpperCase();
      const initType = String(initialData?.tx_type ?? 'BUY').trim().toUpperCase() || 'BUY';
      const initTaxYr =
        initialData?.tax_year !== null && initialData?.tax_year !== undefined
          ? String(initialData.tax_year)
          : String(getYearFromDateString(initDate));

      setTxDate(initDate);
      setSymbol(initSymbol);
      setTxType(initType);
      setQuantity(
        initialData?.quantity !== null && initialData?.quantity !== undefined
          ? String(initialData.quantity)
          : ''
      );
      setPricePerUnit(
        initialData?.price_per_unit !== null && initialData?.price_per_unit !== undefined
          ? String(initialData.price_per_unit)
          : ''
      );
      setFee(
        initialData?.fee !== null && initialData?.fee !== undefined
          ? String(initialData.fee)
          : '0'
      );
      setTotalAmountThb(
        initialData?.total_amount_thb !== null && initialData?.total_amount_thb !== undefined
          ? String(initialData.total_amount_thb)
          : ''
      );
      setIsTotalManual(true);
      setTaxYear(initTaxYr);
      setIsTaxDeductible(Boolean(initialData?.is_tax_deductible));
      setNote(String(initialData?.note ?? '').trim());
      return;
    }

    const today = getTodayBangkokDate();
    setTxDate(today);
    setTaxYear(String(getYearFromDateString(today)));
    setTxType('BUY');
    setQuantity('');
    setPricePerUnit('');
    setFee('0');
    setTotalAmountThb('');
    setIsTotalManual(false);
    setNote('');
    if (Array.isArray(assets) && assets.length > 0) {
      const matched =
        assets.find(
          (a) => String(a?.symbol ?? '').trim().toUpperCase() === symbol.trim().toUpperCase()
        ) ?? assets[0];
      setSymbol(matched?.symbol ?? '');
      setIsTaxDeductible(matched?.asset_class === 'RMF');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialData]);

  // Auto-update is_tax_deductible whenever selected asset_class or tx_type changes
  const handleSelectSymbol = (nextSymbol) => {
    setSymbol(nextSymbol);
    const matched = (Array.isArray(assets) ? assets : []).find(
      (a) => String(a?.symbol ?? '').trim().toUpperCase() === nextSymbol.trim().toUpperCase()
    );
    setIsTaxDeductible(matched?.asset_class === 'RMF' && txType === 'BUY');
  };

  const handleSelectTxType = (nextType) => {
    setTxType(nextType);
    setIsTotalManual(false);
    setIsTaxDeductible(selectedAsset?.asset_class === 'RMF' && nextType === 'BUY');
  };

  const handleDateChange = (nextDate) => {
    setTxDate(nextDate);
    if (nextDate && nextDate.length >= 4) {
      setTaxYear(String(getYearFromDateString(nextDate)));
    }
  };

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

  const computedAutoTotal = useMemo(() => {
    const qty = parseInputNum(quantity);
    const nav = parseInputNum(pricePerUnit);
    const feeNum = parseInputNum(fee) ?? 0;
    if (qty === null || qty <= 0 || nav === null || nav <= 0 || feeNum < 0) {
      return null;
    }
    const gross = qty * nav;
    const isOutflow = txType === 'SELL' || txType === 'SWITCH_OUT';
    const total = isOutflow ? gross - feeNum : gross + feeNum;
    return Number(total.toFixed(2));
  }, [quantity, pricePerUnit, fee, txType]);

  useEffect(() => {
    if (isTotalManual) return;
    if (computedAutoTotal !== null && computedAutoTotal >= 0) {
      setTotalAmountThb(String(computedAutoTotal));
    } else {
      setTotalAmountThb('');
    }
  }, [computedAutoTotal, isTotalManual]);

  if (!isOpen) return null;

  const handleResetAutoTotal = () => {
    setIsTotalManual(false);
    if (computedAutoTotal !== null && computedAutoTotal >= 0) {
      setTotalAmountThb(String(computedAutoTotal));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);

    const qtyNum = parseInputNum(quantity);
    const navNum = parseInputNum(pricePerUnit);
    const feeNum = parseInputNum(fee);
    const totalNum = parseInputNum(totalAmountThb);
    const taxYearNum = parseInputNum(taxYear);

    if (!txDate) {
      setFormError('กรุณาระบุวันที่ทำรายการ');
      return;
    }
    if (!selectedAsset?.symbol || !selectedAsset?.asset_class) {
      setFormError('กรุณาเลือกกองทุน RMF / LTF');
      return;
    }
    if (qtyNum === null || qtyNum <= 0) {
      setFormError('กรุณากรอกจำนวนหน่วยให้มากกว่า 0');
      return;
    }
    if (navNum === null || navNum <= 0) {
      setFormError('กรุณากรอก NAV ต่อหน่วย (THB) ให้มากกว่า 0');
      return;
    }
    if (feeNum === null || feeNum < 0) {
      setFormError('ค่าธรรมเนียมต้องเป็นตัวเลขที่ไม่ติดลบ');
      return;
    }
    if (totalNum === null || totalNum <= 0) {
      setFormError('ยอดรวม (THB) ต้องมากกว่า 0');
      return;
    }
    if (
      taxYearNum === null ||
      !Number.isInteger(taxYearNum) ||
      taxYearNum < 2000 ||
      taxYearNum > 2100
    ) {
      setFormError('กรุณากรอกปีภาษีเป็นปี ค.ศ. ที่ถูกต้อง (เช่น 2026)');
      return;
    }

    const payload = {
      tx_date: txDate,
      symbol: selectedAsset.symbol,
      asset_class: selectedAsset.asset_class,
      tx_type: txType,
      quantity: qtyNum,
      price_per_unit: navNum,
      fee: feeNum,
      total_amount_thb: totalNum,
      tax_year: taxYearNum,
      is_tax_deductible: Boolean(isTaxDeductible),
      note: note.trim() || null,
    };

    try {
      await onSubmit?.(payload, initialData?.id ?? null);
      if (!isEditMode) {
        setQuantity('');
        setPricePerUnit('');
        setFee('0');
        setTotalAmountThb('');
        setIsTotalManual(false);
        setNote('');
      }
      onClose?.();
    } catch (err) {
      setFormError(err?.message ?? 'ไม่สามารถบันทึกรายการกองทุนได้ กรุณาลองใหม่อีกครั้ง');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="fund-tx-modal-title"
      onClick={() => {
        if (!submitting) onClose?.();
      }}
      className="modal-backdrop-global fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-container-global flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              {isEditMode ? <Pencil className="h-4 w-4" /> : <ArrowLeftRight className="h-4 w-4" />}
            </span>
            <div className="min-w-0">
              <h2
                id="fund-tx-modal-title"
                className="font-display text-base font-bold tracking-tight text-[var(--text-primary)] sm:text-lg"
              >
                {isEditMode ? 'แก้ไขรายการกองทุน RMF / LTF' : 'บันทึกรายการกองทุน RMF / LTF'}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                รองรับซื้อ ขาย สับเปลี่ยนเข้า-ออก และการนับยอดลดหย่อนภาษีรายปี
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

            {/* Date + Tax Year */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="fund-tx-date"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  วันที่ทำรายการ <span className="text-[var(--color-critical)]">*</span>
                </label>
                <input
                  id="fund-tx-date"
                  type="date"
                  required
                  disabled={submitting}
                  value={txDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
              </div>

              <div>
                <label
                  htmlFor="fund-tax-year"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  ปีภาษี (ค.ศ.) <span className="text-[var(--color-critical)]">*</span>
                </label>
                <input
                  id="fund-tax-year"
                  type="number"
                  step="1"
                  min="2000"
                  max="2100"
                  required
                  disabled={submitting}
                  value={taxYear}
                  onChange={(e) => setTaxYear(e.target.value)}
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
              </div>
            </div>

            {/* Fund Symbol Dropdown */}
            <div>
              <label
                htmlFor="fund-tx-symbol"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
              >
                กองทุน (RMF / LTF) <span className="text-[var(--color-critical)]">*</span>
              </label>
              <select
                id="fund-tx-symbol"
                required
                disabled={submitting || assets.length === 0}
                value={symbol}
                onChange={(e) => handleSelectSymbol(e.target.value)}
                className="input-executive w-full cursor-pointer px-3 py-2 text-sm font-medium md:text-base disabled:cursor-not-allowed disabled:opacity-60"
              >
                {assets.length === 0 ? (
                  <option value="">ไม่พบรายชื่อกองทุน RMF / LTF ใน other_assets_master</option>
                ) : (
                  assets.map((item) => (
                    <option key={item.symbol} value={item.symbol}>
                      [{item.asset_class}] {item.symbol} — {item.asset_name}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* 4 Transaction Types */}
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm">
                ประเภทรายการ <span className="text-[var(--color-critical)]">*</span>
              </span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {FUND_TX_TYPES.map((opt) => {
                  const active = txType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSelectTxType(opt.value)}
                      className={`cursor-pointer rounded-full border px-2.5 py-2 text-xs font-bold transition-colors ${
                        active
                          ? opt.activeClass
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-secondary)] hover:border-[var(--border-input)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity + NAV */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="fund-tx-qty"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  จำนวนหน่วย <span className="text-[var(--color-critical)]">*</span>
                </label>
                <input
                  id="fund-tx-qty"
                  type="number"
                  step="any"
                  min="0"
                  required
                  disabled={submitting}
                  value={quantity}
                  onChange={(e) => {
                    setIsTotalManual(false);
                    setQuantity(e.target.value);
                  }}
                  placeholder="เช่น 125.4321"
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
              </div>

              <div>
                <label
                  htmlFor="fund-tx-nav"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  NAV ต่อหน่วย (THB) <span className="text-[var(--color-critical)]">*</span>
                </label>
                <input
                  id="fund-tx-nav"
                  type="number"
                  step="any"
                  min="0"
                  required
                  disabled={submitting}
                  value={pricePerUnit}
                  onChange={(e) => {
                    setIsTotalManual(false);
                    setPricePerUnit(e.target.value);
                  }}
                  placeholder="เช่น 15.8425"
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
              </div>
            </div>

            {/* Fee + Total Amount THB */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="fund-tx-fee"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  ค่าธรรมเนียม (THB)
                </label>
                <input
                  id="fund-tx-fee"
                  type="number"
                  step="any"
                  min="0"
                  required
                  disabled={submitting}
                  value={fee}
                  onChange={(e) => {
                    setIsTotalManual(false);
                    setFee(e.target.value);
                  }}
                  placeholder="0"
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="fund-tx-total"
                    className="block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                  >
                    ยอดรวมสุทธิ (THB) <span className="text-[var(--color-critical)]">*</span>
                  </label>
                  {isTotalManual && (
                    <button
                      type="button"
                      onClick={handleResetAutoTotal}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[var(--brand-primary)] hover:underline"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>คำนวณอัตโนมัติ</span>
                    </button>
                  )}
                </div>
                <input
                  id="fund-tx-total"
                  type="number"
                  step="any"
                  min="0"
                  required
                  disabled={submitting}
                  value={totalAmountThb}
                  onChange={(e) => {
                    setIsTotalManual(true);
                    setTotalAmountThb(e.target.value);
                  }}
                  placeholder="คำนวณอัตโนมัติ (แก้ไขเองได้)"
                  className="input-executive w-full px-3 py-2 text-sm font-semibold tabular-nums md:text-base"
                />
              </div>
            </div>

            {/* Tax Deductible Checkbox */}
            <label className="flex cursor-pointer select-none items-start gap-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-3.5 py-3 text-xs text-[var(--text-primary)] transition-colors hover:border-[var(--border-input)] md:text-sm">
              <input
                type="checkbox"
                checked={isTaxDeductible}
                disabled={submitting}
                onChange={(e) => setIsTaxDeductible(e.target.checked)}
                className="mt-0.5 h-4 w-4 cursor-pointer rounded border-[var(--border-input)] accent-[var(--brand-primary)]"
              />
              <div>
                <span className="font-semibold">นับเป็นยอดซื้อลดหย่อนภาษี</span>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  ตั้งค่าอัตโนมัติเป็นติ๊กเฉพาะรายการซื้อ (BUY) กองทุน RMF และไม่ติ๊กสำหรับ
                  สับเปลี่ยน (SWITCH_IN/OUT) หรือขาย
                </p>
              </div>
            </label>

            {/* Note */}
            <div>
              <label
                htmlFor="fund-tx-note"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
              >
                หมายเหตุ{' '}
                <span className="font-normal text-[var(--text-muted)]">(ไม่บังคับ)</span>
              </label>
              <input
                id="fund-tx-note"
                type="text"
                maxLength={250}
                disabled={submitting}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น ซื้อลดหย่อนภาษีปลายปี / สับเปลี่ยนจากกองทุนเดิม"
                className="input-executive w-full px-3 py-2 text-sm md:text-base"
              />
            </div>

            {/* Summary Preview */}
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] p-4">
              <div className="flex items-center justify-between gap-4 text-xs tabular-nums md:text-sm">
                <span className="font-semibold text-[var(--text-secondary)]">
                  ยอดรวมที่จะบันทึก ({txType})
                </span>
                <span className="font-display text-base font-bold text-[var(--brand-primary)] md:text-lg">
                  {parseInputNum(totalAmountThb) !== null
                    ? formatThbAmount(parseInputNum(totalAmountThb))
                    : '—'}
                </span>
              </div>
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
              disabled={submitting || assets.length === 0}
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
                  <span>บันทึกรายการกองทุน</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
