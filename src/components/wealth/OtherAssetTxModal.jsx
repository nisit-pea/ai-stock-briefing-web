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

const GOLD_OTHER_EXCHANGE = 'ร้านทองทั่วไป / อื่นๆ';
const GOLD_EXCHANGE_PRESETS = [
  'Gold Wallet - MTS Gold (แม่ทองสุก)',
  'Gold Wallet - YLG',
  'Gold Wallet - Aurora (ARR)',
  GOLD_OTHER_EXCHANGE,
];

const GOLD_SYMBOL_SPECS = {
  GOLD_BAR_965: {
    symbol: 'GOLD_BAR_965',
    asset_class: 'GOLD_TH',
    asset_name: 'ทองคำแท่ง 96.5%',
    unit: 'บาททอง (BG)',
    unitShort: 'BG',
    minWalletQty: 0.05,
  },
  GOLD_9999_OZ: {
    symbol: 'GOLD_9999_OZ',
    asset_class: 'GOLD_TH',
    asset_name: 'ทองคำแท่ง 99.99% (Gold Wallet)',
    unit: 'ออนซ์ (OZ)',
    unitShort: 'OZ',
    minWalletQty: 0.05,
  },
};

function isGoldWalletExchangeName(name) {
  return String(name ?? '').trim().toLowerCase().startsWith('gold wallet');
}

function resolveDefaultGoldCurrency(sym, type, exchangeName) {
  const normSym = String(sym ?? '').trim().toUpperCase();
  if (normSym === 'GOLD_9999_OZ') return 'USD';
  if (type === 'SELL' && isGoldWalletExchangeName(exchangeName)) return 'USD';
  return 'THB';
}

function formatUsdAmount(value) {
  const num = parseInputNum(value);
  if (num === null) return '—';
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
  return `$${formatted} USD`;
}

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
  defaultUsdThbRate = null,
  initialData = null,
  onSubmit,
  submitting = false,
}) {
  const isEditMode = Boolean(initialData?.id);
  const [txDate, setTxDate] = useState(getTodayBangkokDate);
  const [symbol, setSymbol] = useState('');
  const [txType, setTxType] = useState('BUY'); // 'BUY' | 'SELL'
  const [exchange, setExchange] = useState('Bitkub'); // 'Bitkub' | 'Binance' (for CRYPTO)
  const [goldExchangePreset, setGoldExchangePreset] = useState(GOLD_EXCHANGE_PRESETS[0]);
  const [goldCustomExchange, setGoldCustomExchange] = useState('');
  const [goldCurrency, setGoldCurrency] = useState('THB'); // 'USD' | 'THB' (for GOLD_TH)
  const [fxRateThb, setFxRateThb] = useState(() => formatDefaultFxRate(defaultUsdtRate));
  const [goldFxRateThb, setGoldFxRateThb] = useState(() => formatDefaultFxRate(defaultUsdThbRate));
  const [quantity, setQuantity] = useState('');
  const [pricePerUnit, setPricePerUnit] = useState('');
  const [fee, setFee] = useState('0');
  const [totalAmountThb, setTotalAmountThb] = useState('');
  const [isTotalManual, setIsTotalManual] = useState(false);
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState(null);

  const effectiveAssets = useMemo(() => {
    const rawList = Array.isArray(assets) ? assets : [];
    const seen = new Set();
    const enriched = rawList.map((item) => {
      const sym = String(item?.symbol ?? '').trim().toUpperCase();
      seen.add(sym);
      const spec = GOLD_SYMBOL_SPECS[sym];
      if (!spec) return item;
      return {
        ...item,
        symbol: sym,
        asset_class: item?.asset_class || spec.asset_class,
        asset_name: item?.asset_name || spec.asset_name,
        unit: spec.unit,
        unitShort: spec.unitShort,
      };
    });

    // Ensure both Gold Wallet symbols (GOLD_BAR_965 & GOLD_9999_OZ) are selectable
    for (const spec of Object.values(GOLD_SYMBOL_SPECS)) {
      if (!seen.has(spec.symbol)) {
        enriched.push({ ...spec });
      }
    }
    return enriched;
  }, [assets]);

  const selectedAsset = useMemo(
    () =>
      effectiveAssets.find(
        (a) => String(a?.symbol ?? '').trim().toUpperCase() === symbol.trim().toUpperCase()
      ) ?? null,
    [effectiveAssets, symbol]
  );

  // Reset form errors and initialize defaults (or pre-fill initialData in edit mode) when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);

    const list = effectiveAssets;

    if (initialData?.id) {
      const initSymbol = String(initialData?.symbol ?? '').trim().toUpperCase();
      const matchedAsset =
        list.find((a) => String(a?.symbol ?? '').trim().toUpperCase() === initSymbol) ?? null;
      const initClass = String(
        initialData?.asset_class ?? matchedAsset?.asset_class ?? ''
      )
        .trim()
        .toUpperCase();
      const initType =
        String(initialData?.tx_type ?? 'BUY').trim().toUpperCase() === 'SELL' ? 'SELL' : 'BUY';

      if (initClass === 'GOLD_TH') {
        const rawGoldEx = String(initialData?.exchange ?? '').trim();
        const exactPreset = GOLD_EXCHANGE_PRESETS.find((p) => p === rawGoldEx);
        if (exactPreset && exactPreset !== GOLD_OTHER_EXCHANGE) {
          setGoldExchangePreset(exactPreset);
          setGoldCustomExchange('');
        } else if (rawGoldEx) {
          setGoldExchangePreset(GOLD_OTHER_EXCHANGE);
          setGoldCustomExchange(rawGoldEx === GOLD_OTHER_EXCHANGE ? '' : rawGoldEx);
        } else {
          setGoldExchangePreset(GOLD_EXCHANGE_PRESETS[0]);
          setGoldCustomExchange('');
        }

        const initCur =
          String(initialData?.tx_currency ?? 'THB').trim().toUpperCase() === 'USD' ? 'USD' : 'THB';
        setGoldCurrency(initCur);

        const parsedGoldFx = parseInputNum(initialData?.fx_rate_thb);
        setGoldFxRateThb(
          initCur === 'USD' && parsedGoldFx !== null && parsedGoldFx > 0
            ? String(initialData.fx_rate_thb)
            : formatDefaultFxRate(defaultUsdThbRate)
        );
      } else {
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
        setExchange(initExchange);
        setFxRateThb(initFx);
      }

      setTxDate(String(initialData?.tx_date ?? '').slice(0, 10) || getTodayBangkokDate());
      setSymbol(initSymbol || matchedAsset?.symbol || '');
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
    setGoldFxRateThb(formatDefaultFxRate(defaultUsdThbRate));
    setGoldExchangePreset(GOLD_EXCHANGE_PRESETS[0]);
    setGoldCustomExchange('');

    const currentAsset =
      list.find(
        (a) => String(a?.symbol ?? '').trim().toUpperCase() === symbol.trim().toUpperCase()
      ) ?? list[0] ?? null;

    if (currentAsset?.symbol) {
      setSymbol(currentAsset.symbol);
    }
    const currentClass = String(currentAsset?.asset_class ?? '').trim().toUpperCase();
    if (currentClass === 'CRYPTO') {
      setExchange(resolveDefaultCryptoExchange(currentAsset));
    } else if (currentClass === 'GOLD_TH') {
      setGoldCurrency(
        resolveDefaultGoldCurrency(currentAsset?.symbol, 'BUY', GOLD_EXCHANGE_PRESETS[0])
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialData]);

  // If assets load after modal is already open, initialize default symbol & exchange once
  useEffect(() => {
    if (!isOpen || symbol) return;
    const firstAsset = effectiveAssets[0] ?? null;
    if (!firstAsset?.symbol) return;
    setSymbol(firstAsset.symbol);
    const firstClass = String(firstAsset?.asset_class ?? '').trim().toUpperCase();
    if (firstClass === 'CRYPTO') {
      setExchange(resolveDefaultCryptoExchange(firstAsset));
    } else if (firstClass === 'GOLD_TH') {
      setGoldCurrency(
        resolveDefaultGoldCurrency(firstAsset.symbol, txType, GOLD_EXCHANGE_PRESETS[0])
      );
    }
  }, [isOpen, effectiveAssets, symbol, txType]);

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
  const normalizedSymbol = String(selectedAsset?.symbol ?? '').trim().toUpperCase();
  const isCrypto = assetClass === 'CRYPTO';
  const isGoldTh = assetClass === 'GOLD_TH';
  const goldSpec = GOLD_SYMBOL_SPECS[normalizedSymbol] ?? null;
  const goldUnitShort = goldSpec?.unitShort ?? 'BG';

  const activeGoldExchange =
    goldExchangePreset === GOLD_OTHER_EXCHANGE
      ? goldCustomExchange.trim() || GOLD_OTHER_EXCHANGE
      : goldExchangePreset;
  const isGoldWalletExchange = isGoldTh && isGoldWalletExchangeName(activeGoldExchange);

  const activeExchange = isCrypto
    ? exchange === 'Binance'
      ? 'Binance'
      : 'Bitkub'
    : isGoldTh
      ? activeGoldExchange
      : (selectedAsset?.amc_or_exchange ?? null);

  const isBinanceCrypto = isCrypto && activeExchange === 'Binance';
  const isGoldUsd = isGoldTh && goldCurrency === 'USD';
  const txCurrency = isGoldTh ? goldCurrency : isBinanceCrypto ? 'USDT' : 'THB';

  const computedTotalUsd = useMemo(() => {
    if (!isGoldUsd) return null;
    const qty = parseInputNum(quantity);
    const price = parseInputNum(pricePerUnit);
    const feeNum = parseInputNum(fee) ?? 0;
    if (qty === null || qty <= 0 || price === null || price <= 0 || feeNum < 0) {
      return null;
    }
    const netUsd = txType === 'SELL' ? qty * price - feeNum : qty * price + feeNum;
    return Number(netUsd.toFixed(2));
  }, [isGoldUsd, quantity, pricePerUnit, fee, txType]);

  const computedAutoTotal = useMemo(() => {
    const qty = parseInputNum(quantity);
    const price = parseInputNum(pricePerUnit);
    const feeNum = parseInputNum(fee) ?? 0;
    const fxNum = isGoldUsd
      ? parseInputNum(goldFxRateThb)
      : isBinanceCrypto
        ? parseInputNum(fxRateThb)
        : 1;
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
    if (isGoldUsd) {
      const netUsd = txType === 'SELL' ? qty * price - feeNum : qty * price + feeNum;
      return Number((netUsd * fxNum).toFixed(2));
    }
    const grossThb = isBinanceCrypto ? qty * price * fxNum : qty * price;
    const total = txType === 'SELL' ? grossThb - feeNum : grossThb + feeNum;
    return Number(total.toFixed(2));
  }, [quantity, pricePerUnit, fee, txType, isGoldUsd, goldFxRateThb, isBinanceCrypto, fxRateThb]);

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

  const unitLabel = goldSpec?.unit ?? selectedAsset?.unit ?? 'หน่วย';

  const handleSymbolChange = (nextSymbol) => {
    setSymbol(nextSymbol);
    setIsTotalManual(false);
    const nextAsset =
      effectiveAssets.find(
        (a) => String(a?.symbol ?? '').trim().toUpperCase() === nextSymbol.trim().toUpperCase()
      ) ?? null;
    const nextClass = String(nextAsset?.asset_class ?? '').trim().toUpperCase();
    if (nextClass === 'CRYPTO') {
      setExchange(resolveDefaultCryptoExchange(nextAsset));
    } else if (nextClass === 'GOLD_TH') {
      const nextCur = resolveDefaultGoldCurrency(
        nextAsset?.symbol,
        txType,
        goldExchangePreset
      );
      setGoldCurrency(nextCur);
      if (nextCur === 'USD') {
        const curFx = parseInputNum(goldFxRateThb);
        if (curFx === null || curFx <= 1) {
          setGoldFxRateThb(formatDefaultFxRate(defaultUsdThbRate));
        }
      }
    }
  };

  const handleTxTypeChange = (nextType) => {
    setTxType(nextType);
    setIsTotalManual(false);
    if (isGoldTh) {
      if (nextType === 'SELL' && isGoldWalletExchangeName(activeGoldExchange)) {
        setGoldCurrency('USD');
        const curFx = parseInputNum(goldFxRateThb);
        if (curFx === null || curFx <= 1) {
          setGoldFxRateThb(formatDefaultFxRate(defaultUsdThbRate));
        }
      } else if (nextType === 'BUY' && normalizedSymbol === 'GOLD_9999_OZ') {
        setGoldCurrency('USD');
      }
    }
  };

  const handleGoldExchangePresetChange = (nextPreset) => {
    setGoldExchangePreset(nextPreset);
    setIsTotalManual(false);
    if (txType === 'SELL' && isGoldWalletExchangeName(nextPreset)) {
      setGoldCurrency('USD');
      const curFx = parseInputNum(goldFxRateThb);
      if (curFx === null || curFx <= 1) {
        setGoldFxRateThb(formatDefaultFxRate(defaultUsdThbRate));
      }
    }
  };

  const handleGoldCurrencyChange = (nextCurrency) => {
    setGoldCurrency(nextCurrency);
    setIsTotalManual(false);
    if (nextCurrency === 'USD') {
      const curFx = parseInputNum(goldFxRateThb);
      if (curFx === null || curFx <= 1) {
        setGoldFxRateThb(formatDefaultFxRate(defaultUsdThbRate));
      }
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
    const fxNum = isGoldUsd
      ? parseInputNum(goldFxRateThb)
      : isBinanceCrypto
        ? parseInputNum(fxRateThb)
        : 1;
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
    if (isGoldTh && isGoldWalletExchange && qtyNum < 0.05) {
      setFormError(`การซื้อ-ขายผ่าน Gold Wallet กำหนดจำนวนขั้นต่ำ 0.05 ${goldUnitShort}`);
      return;
    }
    if (priceNum === null || priceNum <= 0) {
      setFormError(`กรุณากรอกราคาต่อหน่วย (${txCurrency}) ให้มากกว่า 0`);
      return;
    }
    if (isGoldUsd && (fxNum === null || fxNum <= 0)) {
      setFormError('กรุณากรอกอัตราแลกเปลี่ยน USD/THB (fx_rate_thb) ให้มากกว่า 0');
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
      fx_rate_thb: isGoldUsd || isBinanceCrypto ? fxNum : 1,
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
                    onClick={() => handleTxTypeChange('BUY')}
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
                    onClick={() => handleTxTypeChange('SELL')}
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
                disabled={submitting || effectiveAssets.length === 0}
                value={symbol}
                onChange={(e) => handleSymbolChange(e.target.value)}
                className="input-executive w-full cursor-pointer px-3 py-2 text-sm font-medium md:text-base disabled:cursor-not-allowed disabled:opacity-60"
              >
                {effectiveAssets.length === 0 ? (
                  <option value="">ไม่พบรายการสินทรัพย์ใน other_assets_master</option>
                ) : (
                  effectiveAssets.map((item) => (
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

            {/* Gold Wallet Channel / Partner Shop + Currency (GOLD_TH only) */}
            {isGoldTh && (
              <div className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] p-3.5 sm:p-4">
                <div>
                  <label
                    htmlFor="gold-exchange-preset"
                    className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                  >
                    ช่องทาง / ร้านทองพันธมิตร (Gold Wallet){' '}
                    <span className="text-[var(--color-critical)]">*</span>
                  </label>
                  <select
                    id="gold-exchange-preset"
                    disabled={submitting}
                    value={goldExchangePreset}
                    onChange={(e) => handleGoldExchangePresetChange(e.target.value)}
                    className="input-executive w-full cursor-pointer px-3 py-2 text-sm font-medium md:text-base"
                  >
                    {GOLD_EXCHANGE_PRESETS.map((preset) => (
                      <option key={preset} value={preset}>
                        {preset}
                      </option>
                    ))}
                  </select>
                  {goldExchangePreset === GOLD_OTHER_EXCHANGE && (
                    <input
                      type="text"
                      maxLength={120}
                      disabled={submitting}
                      value={goldCustomExchange}
                      onChange={(e) => setGoldCustomExchange(e.target.value)}
                      placeholder="ระบุชื่อร้านทอง เช่น ฮั่วเซ่งเฮง / แม่ทองสุก / สมาคมค้าทองคำ"
                      className="input-executive mt-2 w-full px-3 py-2 text-sm md:text-base"
                    />
                  )}
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm">
                    สกุลเงินที่ทำรายการ (tx_currency){' '}
                    <span className="text-[var(--color-critical)]">*</span>
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { value: 'USD', label: 'USD (Global Savings)' },
                      { value: 'THB', label: 'THB (เงินบาท)' },
                    ].map((opt) => {
                      const isSelected = goldCurrency === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={submitting}
                          onClick={() => handleGoldCurrencyChange(opt.value)}
                          className={`cursor-pointer rounded-full border px-3 py-2 text-xs font-bold tracking-wide transition-colors sm:text-sm ${
                            isSelected
                              ? opt.value === 'USD'
                                ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                                : 'border-[var(--btn-ink)] bg-[var(--btn-ink)] text-[var(--btn-on-ink)]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-input)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  {txType === 'SELL' && isGoldWalletExchange && (
                    <p className="mt-1.5 text-[11px] font-medium text-[var(--brand-primary)]">
                      หมายเหตุ: การขายทองบน Gold Wallet จะรับเงินเข้าบัญชี Global Savings เป็นสกุล USD (ปรับเปลี่ยนได้หากรับเป็น THB)
                    </p>
                  )}
                  {normalizedSymbol === 'GOLD_9999_OZ' && txType === 'BUY' && (
                    <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                      ทองคำแท่ง 99.99% (Gold Wallet) ซื้อ-ขายเป็นสกุล USD (หน่วยออนซ์ OZ) เป็นค่าเริ่มต้น
                    </p>
                  )}
                </div>
              </div>
            )}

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
                  step={isGoldTh ? '0.01' : 'any'}
                  min={isGoldTh && isGoldWalletExchange ? '0.05' : '0'}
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
                      : normalizedSymbol === 'GOLD_9999_OZ'
                        ? 'เช่น 0.05 หรือ 0.10 / 1.00'
                        : assetClass === 'GOLD_TH'
                          ? 'เช่น 0.05 หรือ 0.25 / 1.00'
                          : 'เช่น 1'
                  }
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
                {isGoldTh && (
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                    ขั้นต่ำ Gold Wallet 0.05 {goldUnitShort} (รองรับทศนิยม 2 ตำแหน่ง)
                  </p>
                )}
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
                    isGoldUsd
                      ? normalizedSymbol === 'GOLD_9999_OZ'
                        ? 'เช่น 2650.00'
                        : 'เช่น 1250.00'
                      : isBinanceCrypto
                        ? 'เช่น 95000'
                        : assetClass === 'GOLD_TH'
                          ? 'เช่น 42500'
                          : 'เช่น 3200000'
                  }
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
              </div>
            </div>

            {/* FX Rate USD/THB (GOLD_TH USD only) */}
            {isGoldUsd && (
              <div>
                <label
                  htmlFor="gold-tx-fx-rate"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  อัตราแลกเปลี่ยน USD/THB (fx_rate_thb){' '}
                  <span className="text-[var(--color-critical)]">*</span>
                </label>
                <input
                  id="gold-tx-fx-rate"
                  type="number"
                  step="any"
                  min="0"
                  required
                  disabled={submitting}
                  value={goldFxRateThb}
                  onChange={(e) => {
                    setIsTotalManual(false);
                    setGoldFxRateThb(e.target.value);
                  }}
                  placeholder="เช่น 34.00"
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  ดึงค่าเริ่มต้นจากอัตราแลกเปลี่ยนล่าสุดในระบบ (ปรับแก้ตามเรทแลกจริงของ Global Savings ได้)
                </p>
              </div>
            )}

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
                  {isGoldUsd
                    ? 'ค่าธรรมเนียม / ค่าบล็อก (USD)'
                    : 'ค่าบล็อกทองคำ / ค่าธรรมเนียม (THB)'}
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
                {isGoldTh && (
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                    ฟรีค่าธรรมเนียมซื้อ-ขายบน Gold Wallet (กรอกเพิ่มกรณีมีค่าบล็อกถอนทองจริง)
                  </p>
                )}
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
                placeholder={
                  isGoldTh
                    ? 'เช่น ซื้อผ่าน Gold Wallet เป๋าตัง / ออมทอง MTS Gold'
                    : 'เช่น ซื้อทองแท่งฮั่วเซ่งเฮง / DCA ผ่าน Bitkub'
                }
                className="input-executive w-full px-3 py-2 text-sm md:text-base"
              />
            </div>

            {/* Summary Preview */}
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] p-4">
              {isGoldUsd && (
                <div className="mb-2 flex items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-2 text-xs tabular-nums md:text-sm">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    ยอดรวมสกุล USD ({txType === 'BUY' ? 'ซื้อ' : 'ขาย'})
                  </span>
                  <span className="font-display text-sm font-bold text-[var(--text-primary)] md:text-base">
                    {computedTotalUsd !== null ? formatUsdAmount(computedTotalUsd) : '—'}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-4 text-xs tabular-nums md:text-sm">
                <span className="font-semibold text-[var(--text-secondary)]">
                  ยอดรวมที่จะบันทึกเป็นเงินบาท ({txType === 'BUY' ? 'ซื้อ' : 'ขาย'})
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
                  ช่องทาง/ร้าน: {activeExchange} • สกุลราคา: {txCurrency}
                  {isGoldUsd && parseInputNum(goldFxRateThb) !== null
                    ? ` • เรท: ${parseInputNum(goldFxRateThb)} THB/USD`
                    : ''}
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
              disabled={submitting || effectiveAssets.length === 0}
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
