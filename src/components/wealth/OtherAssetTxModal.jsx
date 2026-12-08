import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Coins, Loader2, Plus, RotateCcw, X } from 'lucide-react';
import { formatThbAmount } from '../../utils/portfolioCalculations';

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

export function OtherAssetTxModal({
  isOpen,
  onClose,
  assets = [],
  onSubmit,
  submitting = false,
}) {
  const [txDate, setTxDate] = useState(getTodayBangkokDate);
  const [symbol, setSymbol] = useState('');
  const [txType, setTxType] = useState('BUY'); // 'BUY' | 'SELL'
  const [quantity, setQuantity] = useState('');
  const [pricePerUnit, setPricePerUnit] = useState('');
  const [fee, setFee] = useState('0');
  const [totalAmountThb, setTotalAmountThb] = useState('');
  const [isTotalManual, setIsTotalManual] = useState(false);
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState(null);

  const selectedAsset = useMemo(
    () =>
      (Array.isArray(assets) ? assets : []).find(
        (a) => String(a?.symbol ?? '').trim().toUpperCase() === symbol.trim().toUpperCase()
      ) ?? null,
    [assets, symbol]
  );

  // Reset form errors and ensure default date & default symbol when opening
  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setTxDate(getTodayBangkokDate());
    setIsTotalManual(false);
    if (!symbol && Array.isArray(assets) && assets.length > 0) {
      setSymbol(assets[0]?.symbol ?? '');
    }
  }, [isOpen, assets, symbol]);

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
    const price = parseInputNum(pricePerUnit);
    const feeNum = parseInputNum(fee) ?? 0;
    if (qty === null || qty <= 0 || price === null || price <= 0 || feeNum < 0) {
      return null;
    }
    const gross = qty * price;
    const total = txType === 'SELL' ? gross - feeNum : gross + feeNum;
    return Number(total.toFixed(2));
  }, [quantity, pricePerUnit, fee, txType]);

  // Keep total_amount_thb automatically synced unless user manually edited it
  useEffect(() => {
    if (isTotalManual) return;
    if (computedAutoTotal !== null && computedAutoTotal >= 0) {
      setTotalAmountThb(String(computedAutoTotal));
    } else {
      setTotalAmountThb('');
    }
  }, [computedAutoTotal, isTotalManual]);

  if (!isOpen) return null;

  const assetClass = selectedAsset?.asset_class ?? '';
  const unitLabel = selectedAsset?.unit ?? 'หน่วย';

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
    const priceNum = parseInputNum(pricePerUnit);
    const feeNum = parseInputNum(fee);
    const totalNum = parseInputNum(totalAmountThb);

    if (!txDate) {
      setFormError('กรุณาระบุวันที่ทำรายการ');
      return;
    }
    if (!selectedAsset?.symbol || !selectedAsset?.asset_class) {
      setFormError('กรุณาเลือกสินทรัพย์ที่ต้องการบันทึก');
      return;
    }
    if (qtyNum === null || qtyNum <= 0) {
      setFormError('กรุณากรอกจำนวนให้มากกว่า 0');
      return;
    }
    if (priceNum === null || priceNum <= 0) {
      setFormError('กรุณากรอกราคาต่อหน่วย (THB) ให้มากกว่า 0');
      return;
    }
    if (feeNum === null || feeNum < 0) {
      setFormError('ค่าบล็อกทองคำ / ค่าธรรมเนียมต้องเป็นตัวเลขและไม่ติดลบ');
      return;
    }
    if (totalNum === null || totalNum <= 0) {
      setFormError('ยอดรวมสุทธิ (THB) ต้องมากกว่า 0');
      return;
    }

    const payload = {
      tx_date: txDate,
      symbol: selectedAsset.symbol,
      asset_class: selectedAsset.asset_class,
      tx_type: txType,
      quantity: qtyNum,
      price_per_unit: priceNum,
      fee: feeNum,
      total_amount_thb: totalNum,
      note: note.trim() || null,
    };

    try {
      await onSubmit?.(payload);
      setQuantity('');
      setPricePerUnit('');
      setFee('0');
      setTotalAmountThb('');
      setIsTotalManual(false);
      setNote('');
      onClose?.();
    } catch (err) {
      setFormError(err?.message ?? 'ไม่สามารถบันทึกรายการได้ กรุณาลองใหม่อีกครั้ง');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="other-asset-tx-modal-title"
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
              <Coins className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="other-asset-tx-modal-title"
                className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-lg"
              >
                บันทึกซื้อ-ขายสินทรัพย์
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                บันทึกรายการเข้าสู่ตาราง other_transactions ใน Supabase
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

            {/* Date + Type */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="other-tx-date"
                  className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  วันที่ทำรายการ <span className="text-[#F43F5E]">*</span>
                </label>
                <input
                  id="other-tx-date"
                  type="date"
                  required
                  disabled={submitting}
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <span className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300">
                  ประเภท <span className="text-[#F43F5E]">*</span>
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setTxType('BUY')}
                    className={`cursor-pointer rounded-md border px-3 py-2 text-sm font-bold tracking-wide transition-colors ${
                      txType === 'BUY'
                        ? 'border-[#10B981] bg-[#10B981] text-white shadow-xs dark:border-emerald-500 dark:bg-emerald-500'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-emerald-300 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-emerald-500/50 dark:hover:text-emerald-400'
                    }`}
                  >
                    BUY (ซื้อ)
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setTxType('SELL')}
                    className={`cursor-pointer rounded-md border px-3 py-2 text-sm font-bold tracking-wide transition-colors ${
                      txType === 'SELL'
                        ? 'border-[#F43F5E] bg-[#F43F5E] text-white shadow-xs dark:border-rose-500 dark:bg-rose-500'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-rose-300 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-rose-500/50 dark:hover:text-rose-400'
                    }`}
                  >
                    SELL (ขาย)
                  </button>
                </div>
              </div>
            </div>

            {/* Symbol Dropdown */}
            <div>
              <label
                htmlFor="other-tx-symbol"
                className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
              >
                สินทรัพย์ (Symbol) <span className="text-[#F43F5E]">*</span>
              </label>
              <select
                id="other-tx-symbol"
                required
                disabled={submitting || assets.length === 0}
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                className="input-executive w-full cursor-pointer px-3 py-2 text-sm font-medium md:text-base disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {assets.length === 0 ? (
                  <option value="">ไม่พบรายการสินทรัพย์ใน other_assets_master</option>
                ) : (
                  assets.map((item) => (
                    <option key={item.symbol} value={item.symbol}>
                      {item.symbol} — {item.asset_name} ({item.unit})
                    </option>
                  ))
                )}
              </select>
              {selectedAsset && (
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  ประเภทอัตโนมัติ:{' '}
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {selectedAsset.asset_class}
                  </span>{' '}
                  • หน่วย: {unitLabel}
                </p>
              )}
            </div>

            {/* Quantity + Price per unit */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="other-tx-qty"
                  className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  จำนวน ({unitLabel}) <span className="text-[#F43F5E]">*</span>
                </label>
                <input
                  id="other-tx-qty"
                  type="number"
                  step="any"
                  min="0"
                  required
                  disabled={submitting}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder={
                    assetClass === 'CRYPTO'
                      ? 'เช่น 0.00525000'
                      : assetClass === 'GOLD_TH'
                        ? 'เช่น 1 หรือ 0.5 / 0.25'
                        : 'เช่น 1'
                  }
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="other-tx-price"
                  className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  ราคาต่อหน่วย (THB) <span className="text-[#F43F5E]">*</span>
                </label>
                <input
                  id="other-tx-price"
                  type="number"
                  step="any"
                  min="0"
                  required
                  disabled={submitting}
                  value={pricePerUnit}
                  onChange={(e) => setPricePerUnit(e.target.value)}
                  placeholder={assetClass === 'GOLD_TH' ? 'เช่น 42500' : 'เช่น 3200000'}
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Fee + Total Amount THB */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="other-tx-fee"
                  className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  ค่าบล็อกทองคำ / ค่าธรรมเนียม (THB)
                </label>
                <input
                  id="other-tx-fee"
                  type="number"
                  step="any"
                  min="0"
                  required
                  disabled={submitting}
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  placeholder="0"
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="other-tx-total"
                    className="block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                  >
                    ยอดรวมสุทธิ (THB) <span className="text-[#F43F5E]">*</span>
                  </label>
                  {isTotalManual && (
                    <button
                      type="button"
                      onClick={handleResetAutoTotal}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#0284C7] hover:underline dark:text-sky-400"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>คำนวณอัตโนมัติ</span>
                    </button>
                  )}
                </div>
                <input
                  id="other-tx-total"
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
                  className="input-executive w-full px-3 py-2 text-sm font-semibold tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Note */}
            <div>
              <label
                htmlFor="other-tx-note"
                className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
              >
                หมายเหตุ{' '}
                <span className="font-normal text-slate-500 dark:text-slate-400">(ไม่บังคับ)</span>
              </label>
              <input
                id="other-tx-note"
                type="text"
                maxLength={250}
                disabled={submitting}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น ซื้อทองแท่งฮั่วเซ่งเฮง / DCA ผ่าน Bitkub"
                className="input-executive w-full px-3 py-2 text-sm md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            {/* Summary Preview */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700/80 dark:bg-slate-800/80">
              <div className="flex items-center justify-between gap-4 text-xs md:text-sm tabular-nums">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  ยอดรวมที่จะบันทึก ({txType === 'BUY' ? 'ซื้อ' : 'ขาย'})
                </span>
                <span
                  className={`font-display text-base md:text-lg font-bold ${
                    txType === 'BUY'
                      ? 'text-[#0284C7] dark:text-sky-400'
                      : 'text-[#10B981] dark:text-emerald-400'
                  }`}
                >
                  {parseInputNum(totalAmountThb) !== null
                    ? formatThbAmount(parseInputNum(totalAmountThb))
                    : '—'}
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
              disabled={submitting || assets.length === 0}
              className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#0284C7] px-4 py-2 text-xs md:text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-sky-500 dark:hover:bg-sky-400 dark:focus:ring-offset-[#111827]"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>กำลังบันทึก...</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>บันทึกรายการ</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
