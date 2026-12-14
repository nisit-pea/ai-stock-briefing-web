import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Coins, Loader2, Pencil, Plus, RotateCcw, Save, X } from 'lucide-react';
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

const CRYPTO_EXCHANGES = ['Bitkub', 'Binance'];
const DEFAULT_USDT_RATE = '34.00';

function parseInputNum(raw) {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim().replace(/,/g, '');
  if (trimmed === '') return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function resolveDefaultCryptoExchange(asset) {
  const raw = String(asset?.amc_or_exchange ?? '').trim().toLowerCase();
  return raw.includes('binance') ? 'Binance' : 'Bitkub';
}

function formatDefaultFxRate(value) {
  const num = parseInputNum(value);
  if (num === null || num <= 0) return DEFAULT_USDT_RATE;
  return Number(num.toFixed(4)).toString();
}

export function OtherAssetTxModal({
  isOpen,
  onClose,
  assets = [],
  defaultUsdtRate = null,
  initialData = null,
  onSubmit,
  submitting = false,
}) {
  const isEditMode = Boolean(initialData?.id);
  const [txDate, setTxDate] = useState(getTodayBangkokDate);
  const [symbol, setSymbol] = useState('');
  const [txType, setTxType] = useState('BUY'); // 'BUY' | 'SELL'
  const [exchange, setExchange] = useState('Bitkub'); // 'Bitkub' | 'Binance' (for CRYPTO)
  const [fxRateThb, setFxRateThb] = useState(() => formatDefaultFxRate(defaultUsdtRate));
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

  // Reset form errors and initialize defaults (or pre-fill initialData in edit mode) when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);

    const list = Array.isArray(assets) ? assets : [];

    if (initialData?.id) {
      const initSymbol = String(initialData?.symbol ?? '').trim().toUpperCase();
      const matchedAsset =
        list.find((a) => String(a?.symbol ?? '').trim().toUpperCase() === initSymbol) ?? null;
      const initType =
        String(initialData?.tx_type ?? 'BUY').trim().toUpperCase() === 'SELL' ? 'SELL' : 'BUY';
      const initExchange =
        String(initialData?.exchange ?? '').trim().toLowerCase().includes('binance')
          ? 'Binance'
          : String(initialData?.exchange ?? '').trim().toLowerCase().includes('bitkub')
            ? 'Bitkub'
            : resolveDefaultCryptoExchange(matchedAsset);
      const initFx =
        parseInputNum(initialData?.fx_rate_thb) !== null &&
        parseInputNum(initialData?.fx_rate_thb) > 0
          ? String(initialData.fx_rate_thb)
          : formatDefaultFxRate(defaultUsdtRate);

      setTxDate(String(initialData?.tx_date ?? '').slice(0, 10) || getTodayBangkokDate());
      setSymbol(initSymbol || matchedAsset?.symbol || '');
      setTxType(initType);
      setExchange(initExchange);
      setFxRateThb(initFx);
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
      setNote(String(initialData?.note ?? '').trim());
      return;
    }

    setTxDate(getTodayBangkokDate());
    setTxType('BUY');
    setQuantity('');
    setPricePerUnit('');
    setFee('0');
    setTotalAmountThb('');
    setIsTotalManual(false);
    setNote('');
    setFxRateThb(formatDefaultFxRate(defaultUsdtRate));

    const currentAsset =
      list.find(
        (a) => String(a?.symbol ?? '').trim().toUpperCase() === symbol.trim().toUpperCase()
      ) ?? list[0] ?? null;

    if (currentAsset?.symbol) {
      setSymbol(currentAsset.symbol);
    }
    if (String(currentAsset?.asset_class ?? '').trim().toUpperCase() === 'CRYPTO') {
      setExchange(resolveDefaultCryptoExchange(currentAsset));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialData]);

  // If assets load after modal is already open, initialize default symbol & exchange once
  useEffect(() => {
    if (!isOpen || symbol) return;
    const list = Array.isArray(assets) ? assets : [];
    const firstAsset = list[0] ?? null;
    if (!firstAsset?.symbol) return;
    setSymbol(firstAsset.symbol);
    if (String(firstAsset?.asset_class ?? '').trim().toUpperCase() === 'CRYPTO') {
      setExchange(resolveDefaultCryptoExchange(firstAsset));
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

  const assetClass = String(selectedAsset?.asset_class ?? '').trim().toUpperCase();
  const isCrypto = assetClass === 'CRYPTO';
  const isGoldTh = assetClass === 'GOLD_TH';
  const activeExchange = isCrypto
    ? exchange === 'Binance'
      ? 'Binance'
      : 'Bitkub'
    : isGoldTh
      ? 'สมาคมค้าทองคำ'
      : (selectedAsset?.amc_or_exchange ?? null);
  const isBinanceCrypto = isCrypto && activeExchange === 'Binance';
  const txCurrency = isBinanceCrypto ? 'USDT' : 'THB';

  const computedAutoTotal = useMemo(() => {
    const qty = parseInputNum(quantity);
    const price = parseInputNum(pricePerUnit);
    const feeNum = parseInputNum(fee) ?? 0;
    const fxNum = isBinanceCrypto ? parseInputNum(fxRateThb) : 1;
    if (
      qty === null ||
      qty <= 0 ||
      price === null ||
      price <= 0 ||
      feeNum < 0 ||
      fxNum === null ||
      fxNum <= 0
    ) {
      return null;
    }
    const grossThb = isBinanceCrypto ? qty * price * fxNum : qty * price;
    const total = txType === 'SELL' ? grossThb - feeNum : grossThb + feeNum;
    return Number(total.toFixed(2));
  }, [quantity, pricePerUnit, fee, txType, isBinanceCrypto, fxRateThb]);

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

  const unitLabel = selectedAsset?.unit ?? 'หน่วย';

  const handleSymbolChange = (nextSymbol) => {
    setSymbol(nextSymbol);
    setIsTotalManual(false);
    const nextAsset =
      (Array.isArray(assets) ? assets : []).find(
        (a) => String(a?.symbol ?? '').trim().toUpperCase() === nextSymbol.trim().toUpperCase()
      ) ?? null;
    if (String(nextAsset?.asset_class ?? '').trim().toUpperCase() === 'CRYPTO') {
      setExchange(resolveDefaultCryptoExchange(nextAsset));
    }
  };

  const handleExchangeChange = (nextExchange) => {
    setExchange(nextExchange);
    setIsTotalManual(false);
  };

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
    const fxNum = isBinanceCrypto ? parseInputNum(fxRateThb) : 1;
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
      setFormError(`กรุณากรอกราคาต่อหน่วย (${txCurrency}) ให้มากกว่า 0`);
      return;
    }
    if (isBinanceCrypto && (fxNum === null || fxNum <= 0)) {
      setFormError('กรุณากรอกเรท THB/USDT (fx_rate_thb) ให้มากกว่า 0');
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
      exchange: activeExchange,
      tx_currency: txCurrency,
      fx_rate_thb: isBinanceCrypto ? fxNum : 1,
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
              {isEditMode ? <Pencil className="h-4 w-4" /> : <Coins className="h-4 w-4" />}
            </span>
            <div className="min-w-0">
              <h2
                id="other-asset-tx-modal-title"
                className="font-display text-base font-bold tracking-tight text-[var(--text-primary)] sm:text-lg"
              >
                {isEditMode ? 'แก้ไขรายการซื้อ-ขายสินทรัพย์' : 'บันทึกซื้อ-ขายสินทรัพย์'}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                บันทึกรายการเข้าสู่ตาราง other_transactions ใน Supabase
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-soft)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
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

            {/* Date + Type */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="other-tx-date"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  วันที่ทำรายการ <span className="text-[var(--color-critical)]">*</span>
                </label>
                <input
                  id="other-tx-date"
                  type="date"
                  required
                  disabled={submitting}
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm">
                  ประเภท <span className="text-[var(--color-critical)]">*</span>
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setTxType('BUY')}
                    className={`cursor-pointer rounded-full border px-3 py-2 text-sm font-bold tracking-wide transition-colors ${
                      txType === 'BUY'
                        ? 'border-[var(--color-success)] bg-[var(--color-success)] text-white'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-secondary)] hover:border-[var(--color-success)] hover:text-[var(--color-success)]'
                    }`}
                  >
                    BUY (ซื้อ)
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setTxType('SELL')}
                    className={`cursor-pointer rounded-full border px-3 py-2 text-sm font-bold tracking-wide transition-colors ${
                      txType === 'SELL'
                        ? 'border-[var(--color-critical)] bg-[var(--color-critical)] text-white'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-secondary)] hover:border-[var(--color-critical)] hover:text-[var(--color-critical)]'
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
                className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
              >
                สินทรัพย์ (Symbol) <span className="text-[var(--color-critical)]">*</span>
              </label>
              <select
                id="other-tx-symbol"
                required
                disabled={submitting || assets.length === 0}
                value={symbol}
                onChange={(e) => handleSymbolChange(e.target.value)}
                className="input-executive w-full cursor-pointer px-3 py-2 text-sm font-medium md:text-base disabled:cursor-not-allowed disabled:opacity-60"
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
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  ประเภทอัตโนมัติ:{' '}
                  <span className="font-semibold text-[var(--text-primary)]">
                    {selectedAsset.asset_class}
                  </span>{' '}
                  • หน่วย: {unitLabel}
                </p>
              )}
            </div>

            {/* Exchange Toggle (CRYPTO only) */}
            {isCrypto && (
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm">
                  กระดานเทรด (Exchange) <span className="text-[var(--color-critical)]">*</span>
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {CRYPTO_EXCHANGES.map((ex) => {
                    const isSelected = activeExchange === ex;
                    return (
                      <button
                        key={ex}
                        type="button"
                        disabled={submitting}
                        onClick={() => handleExchangeChange(ex)}
                        className={`cursor-pointer rounded-full border px-3 py-2 text-sm font-bold tracking-wide transition-colors ${
                          isSelected
                            ? ex === 'Binance'
                              ? 'border-[var(--color-attention)] bg-[var(--color-attention)] text-[#0A1317]'
                              : 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-secondary)] hover:border-[var(--border-input)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {ex === 'Bitkub' ? 'Bitkub (THB)' : 'Binance (USDT)'}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quantity + Price per unit */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="other-tx-qty"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  จำนวน ({unitLabel}) <span className="text-[var(--color-critical)]">*</span>
                </label>
                <input
                  id="other-tx-qty"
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
                  placeholder={
                    assetClass === 'CRYPTO'
                      ? 'เช่น 0.00525000'
                      : assetClass === 'GOLD_TH'
                        ? 'เช่น 1 หรือ 0.5 / 0.25'
                        : 'เช่น 1'
                  }
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
              </div>

              <div>
                <label
                  htmlFor="other-tx-price"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  ราคาต่อหน่วย ({txCurrency}) <span className="text-[var(--color-critical)]">*</span>
                </label>
                <input
                  id="other-tx-price"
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
                  placeholder={
                    isBinanceCrypto
                      ? 'เช่น 95000'
                      : assetClass === 'GOLD_TH'
                        ? 'เช่น 42500'
                        : 'เช่น 3200000'
                  }
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
              </div>
            </div>

            {/* FX Rate THB/USDT (Binance CRYPTO only) */}
            {isBinanceCrypto && (
              <div>
                <label
                  htmlFor="other-tx-fx-rate"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  เรท THB/USDT (fx_rate_thb) <span className="text-[var(--color-critical)]">*</span>
                </label>
                <input
                  id="other-tx-fx-rate"
                  type="number"
                  step="any"
                  min="0"
                  required
                  disabled={submitting}
                  value={fxRateThb}
                  onChange={(e) => {
                    setIsTotalManual(false);
                    setFxRateThb(e.target.value);
                  }}
                  placeholder="เช่น 34.00"
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  ปรับแก้ได้ตามเรทจริงที่ซื้อ USDT (เช่น จาก Bitkub) เพื่อคำนวณยอดรวมเป็นเงินบาทอัตโนมัติ
                </p>
              </div>
            )}

            {/* Fee + Total Amount THB */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="other-tx-fee"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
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
                    htmlFor="other-tx-total"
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
                  className="input-executive w-full px-3 py-2 text-sm font-semibold tabular-nums md:text-base"
                />
              </div>
            </div>

            {/* Note */}
            <div>
              <label
                htmlFor="other-tx-note"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
              >
                หมายเหตุ{' '}
                <span className="font-normal text-[var(--text-muted)]">(ไม่บังคับ)</span>
              </label>
              <input
                id="other-tx-note"
                type="text"
                maxLength={250}
                disabled={submitting}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น ซื้อทองแท่งฮั่วเซ่งเฮง / DCA ผ่าน Bitkub"
                className="input-executive w-full px-3 py-2 text-sm md:text-base"
              />
            </div>

            {/* Summary Preview */}
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] p-4">
              <div className="flex items-center justify-between gap-4 text-xs tabular-nums md:text-sm">
                <span className="font-semibold text-[var(--text-secondary)]">
                  ยอดรวมที่จะบันทึก ({txType === 'BUY' ? 'ซื้อ' : 'ขาย'})
                </span>
                <span
                  className={`font-display text-base font-bold md:text-lg ${
                    txType === 'BUY'
                      ? 'text-[var(--brand-primary)]'
                      : 'text-[var(--color-success)]'
                  }`}
                >
                  {parseInputNum(totalAmountThb) !== null
                    ? formatThbAmount(parseInputNum(totalAmountThb))
                    : '—'}
                </span>
              </div>
              {activeExchange && (
                <p className="mt-1.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                  กระดาน/แหล่ง: {activeExchange} • สกุลราคา: {txCurrency}
                  {isBinanceCrypto && parseInputNum(fxRateThb) !== null
                    ? ` • เรท: ${parseInputNum(fxRateThb)} THB/USDT`
                    : ''}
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
