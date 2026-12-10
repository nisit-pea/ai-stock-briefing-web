import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Loader2,
  Pencil,
  PlusCircle,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { toFiniteNumber } from '../lib/formatters';
import {
  derivePriceSymbol,
  recalculateStockPortfolio,
} from '../utils/stockPortfolioApi';

const MARKET_OPTIONS = ['SET', 'mai', 'US', 'HKEX', 'TSE', 'KOSDAQ'];
const CURRENCY_OPTIONS = ['THB', 'USD', 'HKD', 'JPY', 'KRW'];
const STATUS_OPTIONS = ['Watchlist', 'Holding', 'Closed'];

const MARKET_DEFAULT_CURRENCY = {
  SET: 'THB',
  mai: 'THB',
  US: 'USD',
  HKEX: 'HKD',
  TSE: 'JPY',
  KOSDAQ: 'KRW',
};

function normalizeMarketValue(rawMarket) {
  const val = String(rawMarket ?? '').trim();
  if (!val) return 'SET';
  const upper = val.toUpperCase();
  if (upper === 'SET') return 'SET';
  if (upper === 'MAI') return 'mai';
  if (upper === 'US') return 'US';
  if (upper === 'HK' || upper === 'HKEX') return 'HKEX';
  if (upper === 'TSE' || upper === 'JP') return 'TSE';
  if (upper === 'KOSDAQ' || upper === 'KR') return 'KOSDAQ';
  return MARKET_OPTIONS.includes(val) ? val : 'SET';
}

function normalizeCurrencyValue(rawCurrency, normalizedMarket) {
  const upper = String(rawCurrency ?? '').trim().toUpperCase();
  if (CURRENCY_OPTIONS.includes(upper)) return upper;
  return MARKET_DEFAULT_CURRENCY[normalizedMarket] ?? 'THB';
}

function normalizeStatusValue(stock) {
  const raw = String(stock?.portfolio_status ?? '').trim().toLowerCase();
  if (raw === 'holding' || raw === 'hold' || raw === 'ถือครอง') return 'Holding';
  if (raw === 'closed' || raw === 'sold' || raw === 'exited' || raw === 'ปิดสถานะ') {
    return 'Closed';
  }
  if (raw === 'watchlist' || raw === 'watch' || raw === 'watching' || raw === 'ติดตาม') {
    return 'Watchlist';
  }
  if (stock?.is_active === false) {
    return 'Closed';
  }
  const holdingAmount = toFiniteNumber(stock?.holding_amount);
  return holdingAmount !== null && holdingAmount > 0 ? 'Holding' : 'Watchlist';
}

function parseOptionalDecimal(raw) {
  if (raw === null || raw === undefined) return { valid: true, value: null };
  const trimmed = String(raw).trim().replace(/,/g, '');
  if (trimmed === '') return { valid: true, value: null };
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) {
    return { valid: false, value: null };
  }
  return { valid: true, value: num };
}

export function ManageSymbolModal({
  isOpen,
  stock = null,
  stocks = [],
  session = null,
  onClose,
  onSuccess,
}) {
  const isEditMode = Boolean(stock?.symbol);

  const [symbol, setSymbol] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [market, setMarket] = useState('SET');
  const [currency, setCurrency] = useState('THB');
  const [sector, setSector] = useState('');
  const [status, setStatus] = useState('Watchlist');
  const [priceSymbol, setPriceSymbol] = useState('');
  const [newsSymbol, setNewsSymbol] = useState('');
  const [isDr, setIsDr] = useState(false);
  const [targetUpside, setTargetUpside] = useState('');
  const [targetDownside, setTargetDownside] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const isBusy = submitting || deleting;
  const holdingAmount = toFiniteNumber(stock?.holding_amount);
  const hasHolding = holdingAmount !== null && holdingAmount > 0;
  const canDelete = isEditMode && !hasHolding;

  const existingSectors = useMemo(() => {
    const set = new Set();
    for (const item of Array.isArray(stocks) ? stocks : []) {
      const s = String(item?.sector ?? '').trim();
      if (s) set.add(s);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [stocks]);

  // Populate or reset form whenever modal opens or target stock changes
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setShowDeleteConfirm(false);

    if (stock?.symbol) {
      const normalizedMarket = normalizeMarketValue(stock?.market);
      const normalizedCurrency = normalizeCurrencyValue(stock?.currency, normalizedMarket);
      const upsideNum = toFiniteNumber(stock?.target_upside);
      const downsideNum = toFiniteNumber(stock?.target_downside);

      setSymbol(String(stock.symbol).trim());
      setCompanyName(String(stock?.company_name ?? '').trim());
      setMarket(normalizedMarket);
      setCurrency(normalizedCurrency);
      setSector(String(stock?.sector ?? '').trim());
      setStatus(normalizeStatusValue(stock));
      setPriceSymbol(String(stock?.price_symbol ?? '').trim());
      setNewsSymbol(String(stock?.news_symbol ?? '').trim());
      setIsDr(Boolean(stock?.is_dr));
      setTargetUpside(upsideNum !== null && upsideNum > 0 ? String(upsideNum) : '');
      setTargetDownside(downsideNum !== null && downsideNum > 0 ? String(downsideNum) : '');
    } else {
      setSymbol('');
      setCompanyName('');
      setMarket('SET');
      setCurrency('THB');
      setSector('');
      setStatus('Watchlist');
      setPriceSymbol('');
      setNewsSymbol('');
      setIsDr(false);
      setTargetUpside('');
      setTargetDownside('');
    }
  }, [isOpen, stock]);

  // Close on Escape and lock body scroll while open
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isBusy) {
        if (showDeleteConfirm) {
          setShowDeleteConfirm(false);
        } else {
          onClose?.();
        }
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isBusy, showDeleteConfirm, onClose]);

  if (!isOpen) return null;

  const handleMarketChange = (nextMarket) => {
    setMarket(nextMarket);
    const defaultCurrency = MARKET_DEFAULT_CURRENCY[nextMarket];
    if (defaultCurrency) {
      setCurrency(defaultCurrency);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isBusy) return;
    setErrorMsg(null);

    if (!supabase) {
      setErrorMsg('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      return;
    }

    const trimmedSymbol = String(symbol ?? '').trim().toUpperCase();
    if (!trimmedSymbol) {
      setErrorMsg('กรุณากรอก Symbol ของหุ้น (เช่น HMPRO, NVDA, 1522)');
      return;
    }

    const parsedUpside = parseOptionalDecimal(targetUpside);
    if (!parsedUpside.valid) {
      setErrorMsg('กรุณากรอก Target Upside เป็นตัวเลขที่ถูกต้อง (หรือเว้นว่างเพื่อล้างค่า)');
      return;
    }

    const parsedDownside = parseOptionalDecimal(targetDownside);
    if (!parsedDownside.valid) {
      setErrorMsg('กรุณากรอก Target Downside เป็นตัวเลขที่ถูกต้อง (หรือเว้นว่างเพื่อล้างค่า)');
      return;
    }

    const resolvedPriceSymbol =
      String(priceSymbol ?? '').trim() || derivePriceSymbol(trimmedSymbol, market);
    const resolvedNewsSymbol = String(newsSymbol ?? '').trim() || trimmedSymbol;
    const isActive = status !== 'Closed' && status !== 'Deleted';
    const nowIso = new Date().toISOString();

    const baseFields = {
      company_name: String(companyName ?? '').trim() || trimmedSymbol,
      market,
      currency,
      sector: String(sector ?? '').trim() || null,
      price_symbol: resolvedPriceSymbol,
      news_symbol: resolvedNewsSymbol,
      is_dr: Boolean(isDr),
      portfolio_status: status,
      target_upside: parsedUpside.value,
      target_downside: parsedDownside.value,
      is_active: isActive,
      updated_at: nowIso,
    };

    setSubmitting(true);
    try {
      if (isEditMode && stock?.id) {
        const { error: updateErr } = await supabase
          .from('watchlist_tickers')
          .update(baseFields)
          .eq('id', stock.id);
        if (updateErr) throw updateErr;
      } else {
        // Check if symbol already exists in watchlist_tickers (e.g. previously Closed/Deleted)
        const { data: existingRow, error: lookupErr } = await supabase
          .from('watchlist_tickers')
          .select('id')
          .eq('symbol', trimmedSymbol)
          .maybeSingle();
        if (lookupErr) throw lookupErr;

        if (existingRow?.id) {
          const { error: updateErr } = await supabase
            .from('watchlist_tickers')
            .update(baseFields)
            .eq('id', existingRow.id);
          if (updateErr) throw updateErr;
        } else {
          const { error: insertErr } = await supabase.from('watchlist_tickers').insert({
            symbol: trimmedSymbol,
            ...baseFields,
          });
          if (insertErr) throw insertErr;
        }
      }

      await recalculateStockPortfolio();

      onSuccess?.({
        mode: isEditMode ? 'edit' : 'add',
        symbol: trimmedSymbol,
        message: isEditMode
          ? `อัปเดตข้อมูลหุ้น ${trimmedSymbol} ใน Supabase เรียบร้อยแล้ว`
          : `เพิ่มหุ้น ${trimmedSymbol} เข้า Watchlist (Supabase) เรียบร้อยแล้ว`,
      });
      onClose?.();
    } catch (err) {
      setErrorMsg(err?.message ?? 'ไม่สามารถบันทึกข้อมูลหุ้นได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!canDelete || isBusy) return;
    setErrorMsg(null);

    if (!supabase) {
      setErrorMsg('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      setShowDeleteConfirm(false);
      return;
    }

    const trimmedSymbol = String(symbol ?? '').trim().toUpperCase();
    if (!trimmedSymbol) {
      setErrorMsg('ไม่พบชื่อหุ้นที่ต้องการลบ');
      setShowDeleteConfirm(false);
      return;
    }

    setDeleting(true);
    try {
      const updatePayload = {
        portfolio_status: 'Deleted',
        is_active: false,
        updated_at: new Date().toISOString(),
      };

      const query = supabase.from('watchlist_tickers').update(updatePayload);
      const { error: delErr } = stock?.id
        ? await query.eq('id', stock.id)
        : await query.eq('symbol', trimmedSymbol);

      if (delErr) throw delErr;

      await recalculateStockPortfolio();

      setShowDeleteConfirm(false);
      onSuccess?.({
        mode: 'delete',
        symbol: trimmedSymbol,
        message: `ลบหุ้น ${trimmedSymbol} ออกจากรายการติดตามเรียบร้อยแล้ว`,
      });
      onClose?.();
    } catch (err) {
      setShowDeleteConfirm(false);
      setErrorMsg(err?.message ?? 'ไม่สามารถลบหุ้นได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-symbol-modal-title"
      onClick={() => {
        if (!isBusy) onClose?.();
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-2.5 backdrop-blur-xs sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-[#111827] dark:text-slate-50"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-4 dark:border-slate-800 dark:bg-[#111827] sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#BAE6FD] bg-[#E0F2FE] text-[#0284C7] dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-400">
              {isEditMode ? <Pencil className="h-4 w-4" /> : <PlusCircle className="h-4 w-4" />}
            </span>
            <div className="min-w-0">
              <h2
                id="manage-symbol-modal-title"
                className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-lg"
              >
                {isEditMode ? `แก้ไขข้อมูลหุ้น (${symbol})` : 'เพิ่มหุ้นใหม่เข้า Watchlist'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEditMode
                  ? 'อัปเดตชื่อบริษัท, เป้าหมายราคา และสถานะใน watchlist_tickers (Supabase)'
                  : 'เพิ่มรายชื่อหุ้นใหม่ตรงเข้าตาราง watchlist_tickers ใน Supabase'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isBusy}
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

            {/* Row 1: Symbol + Status */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="manage-symbol-code"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Symbol <span className="text-[#F43F5E]">*</span>
                </label>
                <input
                  id="manage-symbol-code"
                  type="text"
                  value={symbol}
                  onChange={(e) => {
                    if (!isEditMode) {
                      setSymbol(e.target.value.toUpperCase());
                    }
                  }}
                  readOnly={isEditMode}
                  disabled={isBusy}
                  required
                  placeholder="เช่น HMPRO, NVDA, 1522"
                  className={`input-executive w-full px-3 py-2 text-sm font-semibold uppercase tracking-wide dark:border-slate-700 dark:text-slate-100 ${
                    isEditMode
                      ? 'cursor-not-allowed bg-slate-100 text-slate-600 dark:bg-slate-800/60 dark:text-slate-400'
                      : 'dark:bg-slate-800'
                  }`}
                />
              </div>

              <div>
                <label
                  htmlFor="manage-symbol-status"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Status
                </label>
                <select
                  id="manage-symbol-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  disabled={isBusy}
                  className="input-executive w-full px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 2: Company Name */}
            <div>
              <label
                htmlFor="manage-symbol-company"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Company Name
              </label>
              <input
                id="manage-symbol-company"
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                disabled={isBusy}
                placeholder="ชื่อบริษัท เช่น NVIDIA Corporation"
                className="input-executive w-full px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            {/* Row 3: Market + Currency */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="manage-symbol-market"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Market
                </label>
                <select
                  id="manage-symbol-market"
                  value={market}
                  onChange={(e) => handleMarketChange(e.target.value)}
                  disabled={isBusy}
                  className="input-executive w-full px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {MARKET_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="manage-symbol-currency"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Currency
                </label>
                <select
                  id="manage-symbol-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  disabled={isBusy}
                  className="input-executive w-full px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {CURRENCY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 4: Sector */}
            <div>
              <label
                htmlFor="manage-symbol-sector"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Sector (กลุ่มอุตสาหกรรม)
              </label>
              <input
                id="manage-symbol-sector"
                type="text"
                list="manage-symbol-sector-options"
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                disabled={isBusy}
                placeholder="เช่น Technology, Commerce, Energy"
                className="input-executive w-full px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              {existingSectors.length > 0 && (
                <datalist id="manage-symbol-sector-options">
                  {existingSectors.map((sec) => (
                    <option key={sec} value={sec} />
                  ))}
                </datalist>
              )}
            </div>

            {/* Row 4.5: Price Symbol / News Symbol / DR */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-[#0F172A]">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  ตั้งค่าสัญลักษณ์ดึงราคา / ข่าว (ไม่บังคับ)
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={isDr}
                    disabled={isBusy}
                    onChange={(e) => setIsDr(e.target.checked)}
                    className="h-3.5 w-3.5 cursor-pointer rounded border-slate-300 accent-[#0284C7] dark:border-slate-600 dark:accent-sky-500"
                  />
                  <span>หุ้น DR</span>
                </label>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="manage-symbol-price-sym"
                    className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Price Symbol (Yahoo)
                  </label>
                  <input
                    id="manage-symbol-price-sym"
                    type="text"
                    value={priceSymbol}
                    onChange={(e) => setPriceSymbol(e.target.value)}
                    disabled={isBusy}
                    placeholder={
                      symbol.trim()
                        ? derivePriceSymbol(symbol.trim(), market)
                        : 'เว้นว่าง = สร้างอัตโนมัติ'
                    }
                    className="input-executive w-full px-3 py-1.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="manage-symbol-news-sym"
                    className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
                  >
                    News Symbol (หุ้นแม่ / ข่าว)
                  </label>
                  <input
                    id="manage-symbol-news-sym"
                    type="text"
                    value={newsSymbol}
                    onChange={(e) => setNewsSymbol(e.target.value)}
                    disabled={isBusy}
                    placeholder={symbol.trim() || 'เว้นว่าง = ใช้ Symbol เดียวกัน'}
                    className="input-executive w-full px-3 py-1.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>

            {/* Row 5: Target Upside + Target Downside */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-[#0F172A]">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  ช่วงราคาเป้าหมาย ({currency})
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  เว้นว่างได้เพื่อล้างค่า
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="manage-symbol-upside"
                    className="mb-1 block text-xs font-semibold text-[#047857] dark:text-emerald-400"
                  >
                    Target Upside
                  </label>
                  <input
                    id="manage-symbol-upside"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={targetUpside}
                    onChange={(e) => setTargetUpside(e.target.value)}
                    disabled={isBusy}
                    placeholder="เช่น 150.00"
                    className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manage-symbol-downside"
                    className="mb-1 block text-xs font-semibold text-[#BE123C] dark:text-rose-400"
                  >
                    Target Downside
                  </label>
                  <input
                    id="manage-symbol-downside"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={targetDownside}
                    onChange={(e) => setTargetDownside(e.target.value)}
                    disabled={isBusy}
                    placeholder="เช่น 110.00"
                    className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-[#0F172A] sm:px-6">
            <div>
              {isEditMode &&
                (canDelete ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setShowDeleteConfirm(true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#FECDD3] bg-[#FFF1F2] px-3 py-2 text-xs font-semibold text-[#BE123C] transition-colors hover:border-[#F43F5E] hover:bg-[#F43F5E] hover:text-white disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-400 dark:hover:border-rose-500 dark:hover:bg-rose-500 dark:hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>ลบหุ้น</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled
                      className="inline-flex cursor-not-allowed items-center gap-1.5 rounded border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-400 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>ลบหุ้น</span>
                    </button>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      ขายหุ้นออกให้หมดก่อนลบ
                    </span>
                  </div>
                ))}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={onClose}
                className="cursor-pointer rounded border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#0284C7] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-sky-500 dark:hover:bg-sky-400 dark:focus:ring-offset-[#0F172A]"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>กำลังบันทึกและซิงก์...</span>
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5" />
                    <span>{isEditMode ? 'บันทึกการแก้ไข' : 'บันทึกหุ้นใหม่'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {/* Delete Confirmation Dialog */}
        {showDeleteConfirm && canDelete && (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-symbol-confirm-title"
            className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]"
          >
            <div className="w-full max-w-sm rounded-xl border border-[#FECDD3] bg-white p-5 shadow-2xl dark:border-rose-500/40 dark:bg-[#0F172A]">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#FECDD3] bg-[#FFF1F2] text-[#E11D48] dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-400">
                  <AlertTriangle className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <h3
                    id="delete-symbol-confirm-title"
                    className="font-display text-sm md:text-base font-bold text-slate-900 dark:text-slate-50"
                  >
                    ยืนยันการลบหุ้น {symbol}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    คุณต้องการลบหุ้น <strong className="font-semibold text-slate-900 dark:text-slate-100">{symbol}</strong> ({market}) ใช่หรือไม่? ระบบจะอัปเดตสถานะเป็น Deleted ในตาราง watchlist_tickers (Supabase) ทันที
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setShowDeleteConfirm(false)}
                  className="cursor-pointer rounded border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#E11D48] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#BE123C] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-rose-600 dark:hover:bg-rose-500"
                >
                  {deleting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>กำลังลบและซิงก์...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>ยืนยันลบหุ้น</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
