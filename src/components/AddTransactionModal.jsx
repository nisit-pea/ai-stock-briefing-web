import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownUp,
  Calculator,
  CheckCircle2,
  ChevronDown,
  Coins,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  createDefaultWatchlistTicker,
  extractYearFromDate,
  findWatchlistTickerBySymbol,
  inferMarketFromCurrency,
  recalculateStockPortfolio,
} from '../utils/stockPortfolioApi';
import {
  formatNumber,
  formatPercent,
  formatPrice,
  isSetIndexTicker,
  toFiniteNumber,
} from '../lib/formatters';
import {
  computeStockPositionMetrics,
  formatThbAmount,
  isHoldingPosition,
} from '../utils/portfolioCalculations';
import {
  DIVIDEND_BANK_HELP_TEXT,
  DIVIDEND_LEDGER_BANKS,
  DIVIDEND_LEDGER_MIN_DATE,
  isThaiDividendStock,
  syncDividendsToMyLedger,
} from '../utils/dividendLedgerSync';
import { MarketBadge } from './Badges';

const DIVIDEND_CURRENCIES = ['THB', 'USD', 'HKD'];

const WHT_PRESETS = [
  { value: '10', label: '10% (หุ้นไทย)' },
  { value: '15', label: '15% (หุ้น US)' },
  { value: '0', label: '0% (HK / ยกเว้น)' },
];

const CORP_TAX_PRESETS = [
  { value: '20', label: '20%' },
  { value: '25', label: '25%' },
  { value: '30', label: '30%' },
  { value: '0', label: '0% (ไม่มีเครดิต)' },
];

function getTodayLocalDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseInputNumber(raw) {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim().replace(/,/g, '');
  if (trimmed === '') return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function formatCalculatedUnitPrice(value, currency) {
  const num = toFiniteNumber(value);
  if (num === null) return '-';
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 4,
    maximumFractionDigits: 6,
  }).format(num);
  const cur = String(currency ?? '').trim().toUpperCase();
  if (cur === 'THB') return `฿${formatted}`;
  if (cur === 'USD') return `$${formatted}`;
  if (cur === 'HKD') return `HK$${formatted}`;
  return cur ? `${formatted} ${cur}` : formatted;
}

function formatShareQty(value) {
  const num = toFiniteNumber(value);
  if (num === null) return '-';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 6,
  }).format(num);
}

function resolveDefaultFxRate(stock, portfolioSummary) {
  const currency = String(stock?.currency ?? '').trim().toUpperCase();
  if (currency === 'THB') return '1';
  if (currency === 'USD') {
    const rate = toFiniteNumber(portfolioSummary?.fx_usd_thb);
    return rate !== null && rate > 0 ? String(rate) : '';
  }
  if (currency === 'HKD') {
    const rate = toFiniteNumber(portfolioSummary?.fx_hkd_thb);
    return rate !== null && rate > 0 ? String(rate) : '';
  }
  return '';
}

function SymbolCombobox({ id, value, onChange, onSelectStock, stocks = [], disabled = false }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const selectableStocks = useMemo(() => {
    const list = (Array.isArray(stocks) ? stocks : []).filter(
      (s) => s?.symbol && !isSetIndexTicker(s)
    );
    return [...list].sort((a, b) => {
      const aHold = isHoldingPosition(a) ? 0 : 1;
      const bHold = isHoldingPosition(b) ? 0 : 1;
      if (aHold !== bHold) return aHold - bHold;
      return String(a?.symbol ?? '').localeCompare(String(b?.symbol ?? ''));
    });
  }, [stocks]);

  const filteredOptions = useMemo(() => {
    const q = String(value ?? '').trim().toLowerCase();
    if (!q) return selectableStocks;
    return selectableStocks.filter((s) => {
      const sym = String(s?.symbol ?? '').toLowerCase();
      const name = String(s?.company_name ?? '').toLowerCase();
      const mkt = String(s?.market ?? '').toLowerCase();
      return sym.includes(q) || name.includes(q) || mkt.includes(q);
    });
  }, [selectableStocks, value]);

  const exactMatch = useMemo(() => {
    const upper = String(value ?? '').trim().toUpperCase();
    if (!upper) return null;
    return (
      selectableStocks.find((s) => String(s?.symbol ?? '').trim().toUpperCase() === upper) ?? null
    );
  }, [selectableStocks, value]);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleInputChange = (e) => {
    const nextUpper = e.target.value.toUpperCase();
    onChange(nextUpper);
    setOpen(true);

    const matched = selectableStocks.find(
      (s) => String(s?.symbol ?? '').trim().toUpperCase() === nextUpper.trim()
    );
    if (matched) {
      onSelectStock?.(matched);
    }
  };

  const handlePick = (stock) => {
    const sym = String(stock?.symbol ?? '').trim().toUpperCase();
    onChange(sym);
    onSelectStock?.(stock);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          id={id}
          type="text"
          value={value}
          disabled={disabled}
          onFocus={() => setOpen(true)}
          onChange={handleInputChange}
          placeholder="เลือกจากรายการ หรือพิมพ์ Symbol (เช่น NVDA, ADVANC, 0818)"
          autoComplete="off"
          spellCheck={false}
          className="input-executive w-full py-2 pl-9 pr-9 text-sm font-semibold uppercase tracking-wide md:text-base disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-400"
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((prev) => !prev)}
          aria-label="เปิดรายชื่อหุ้น"
          className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-400 hover:text-slate-700 disabled:cursor-not-allowed dark:hover:text-slate-200"
        >
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {exactMatch && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <MarketBadge market={exactMatch?.market} />
          <span className="truncate font-medium text-slate-700 dark:text-slate-300">
            {exactMatch?.company_name ?? '—'}
          </span>
          {exactMatch?.currency && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-300">
              {exactMatch.currency}
            </span>
          )}
          {isHoldingPosition(exactMatch) && (
            <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 font-semibold text-[#047857] tabular-nums dark:bg-emerald-500/15 dark:text-emerald-400">
              ถือครอง {formatNumber(exactMatch?.holding_amount, 2)} หุ้น
            </span>
          )}
        </div>
      )}

      {open && !disabled && (
        <div className="absolute left-0 right-0 z-30 mt-1 max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-[#0F172A]">
          {filteredOptions.length === 0 ? (
            <div className="px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              ไม่พบ &quot;{value.trim() || '—'}&quot; ใน Watchlist — กรุณาเพิ่มหุ้นเข้า Watchlist ก่อน หรือเลือกสร้างแถวตั้งต้นอัตโนมัติด้านล่าง
            </div>
          ) : (
            filteredOptions.map((item) => {
              const holding = isHoldingPosition(item);
              const isSelected =
                String(item?.symbol ?? '').trim().toUpperCase() ===
                String(value ?? '').trim().toUpperCase();
              return (
                <button
                  key={item.id ?? item.symbol}
                  type="button"
                  onClick={() => handlePick(item)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                    isSelected
                      ? 'bg-[#E0F2FE] text-[#0369A1] dark:bg-sky-500/20 dark:text-sky-300'
                      : 'text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold">{item?.symbol}</span>
                      <MarketBadge market={item?.market} />
                      {holding && (
                        <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-semibold text-[#047857] dark:bg-emerald-500/15 dark:text-emerald-400">
                          Holding
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {item?.company_name ?? '—'}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                    {item?.currency ?? ''}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

export function AddTransactionModal({
  isOpen,
  initialMode = 'transaction',
  stocks = [],
  portfolioSummary = null,
  session = null,
  onClose,
  onSuccess,
}) {
  const [mode, setMode] = useState(initialMode === 'dividend' ? 'dividend' : 'transaction'); // 'transaction' | 'dividend'

  // Transaction mode state
  const [txDate, setTxDate] = useState(getTodayLocalDate);
  const [txSymbol, setTxSymbol] = useState('');
  const [txCurrency, setTxCurrency] = useState('THB'); // 'THB' | 'USD' | 'HKD'
  const [txType, setTxType] = useState('BUY'); // 'BUY' | 'SELL'
  const [priceInputMode, setPriceInputMode] = useState('unit'); // 'unit' | 'total'
  const [quantity, setQuantity] = useState('');
  const [priceLocal, setPriceLocal] = useState('');
  const [totalLocal, setTotalLocal] = useState('');
  const [feeLocal, setFeeLocal] = useState('0');
  const [fxRate, setFxRate] = useState('1');
  const [netAmountThbInput, setNetAmountThbInput] = useState('');
  const [isNetAmountManual, setIsNetAmountManual] = useState(false);
  const [realizedCgThb, setRealizedCgThb] = useState('');
  const [isRealizedManual, setIsRealizedManual] = useState(false);
  const [autoCreateTxTicker, setAutoCreateTxTicker] = useState(false);
  const [txNotes, setTxNotes] = useState('');
  const [simulateOnly, setSimulateOnly] = useState(false);

  // Dividend mode state
  const [divDate, setDivDate] = useState(getTodayLocalDate);
  const [divSymbol, setDivSymbol] = useState('');
  const [dividendCurrency, setDividendCurrency] = useState('THB'); // 'THB' | 'USD' | 'HKD'
  const [divGrossAmount, setDivGrossAmount] = useState('');
  const [divFxRate, setDivFxRate] = useState('1');
  const [whtPct, setWhtPct] = useState('10');
  const [whtThbInput, setWhtThbInput] = useState('');
  const [isWhtManual, setIsWhtManual] = useState(false);
  const [netDivThbInput, setNetDivThbInput] = useState('');
  const [isNetDivManual, setIsNetDivManual] = useState(false);
  const [corpTaxPct, setCorpTaxPct] = useState('20');
  const [taxCreditThbInput, setTaxCreditThbInput] = useState('');
  const [isTaxCreditManual, setIsTaxCreditManual] = useState(false);
  const [autoCreateDivTicker, setAutoCreateDivTicker] = useState(false);
  const [divReceiveBank, setDivReceiveBank] = useState('');
  const [divNotes, setDivNotes] = useState('');

  // Request feedback state
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const [syncWarningMsg, setSyncWarningMsg] = useState(null);

  // Reset transient banners, sync initialMode & refresh default date when opening modal
  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode === 'dividend' ? 'dividend' : 'transaction');
    setErrorMsg(null);
    setSuccessMsg(null);
    setSyncWarningMsg(null);
    setAutoCreateTxTicker(false);
    setAutoCreateDivTicker(false);
    const today = getTodayLocalDate();
    setTxDate((prev) => prev || today);
    setDivDate((prev) => prev || today);
  }, [isOpen, initialMode]);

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

  const applyTransactionCurrencyDefaults = (nextCurrency) => {
    const cur = DIVIDEND_CURRENCIES.includes(nextCurrency) ? nextCurrency : 'THB';
    setTxCurrency(cur);
    if (cur === 'USD') {
      const rate = toFiniteNumber(portfolioSummary?.fx_usd_thb);
      setFxRate(rate !== null && rate > 0 ? String(rate) : '');
    } else if (cur === 'HKD') {
      const rate = toFiniteNumber(portfolioSummary?.fx_hkd_thb);
      setFxRate(rate !== null && rate > 0 ? String(rate) : '');
    } else {
      setFxRate('1');
    }
  };

  const handleSelectTxStock = (stock) => {
    const cur = String(stock?.currency ?? '').trim().toUpperCase();
    if (cur === 'USD') {
      applyTransactionCurrencyDefaults('USD');
    } else if (cur === 'HKD') {
      applyTransactionCurrencyDefaults('HKD');
    } else {
      applyTransactionCurrencyDefaults('THB');
    }
  };

  const applyDividendCurrencyDefaults = (nextCurrency) => {
    const cur = DIVIDEND_CURRENCIES.includes(nextCurrency) ? nextCurrency : 'THB';
    setDividendCurrency(cur);
    if (cur === 'USD') {
      const rate = toFiniteNumber(portfolioSummary?.fx_usd_thb);
      setDivFxRate(rate !== null && rate > 0 ? String(rate) : '');
      setWhtPct('15');
      setCorpTaxPct('0');
      setDivReceiveBank('');
    } else if (cur === 'HKD') {
      const rate = toFiniteNumber(portfolioSummary?.fx_hkd_thb);
      setDivFxRate(rate !== null && rate > 0 ? String(rate) : '');
      setWhtPct('0');
      setCorpTaxPct('0');
      setDivReceiveBank('');
    } else {
      setDivFxRate('1');
      setWhtPct('10');
      setCorpTaxPct('20');
    }
  };

  const handleSelectDivStock = (stock) => {
    const cur = String(stock?.currency ?? '').trim().toUpperCase();
    if (cur === 'USD') {
      applyDividendCurrencyDefaults('USD');
    } else if (cur === 'HKD') {
      applyDividendCurrencyDefaults('HKD');
    } else {
      applyDividendCurrencyDefaults('THB');
    }
  };

  const handlePriceInputModeChange = (nextInputMode) => {
    if (submitting || nextInputMode === priceInputMode) return;
    const qty = parseInputNumber(quantity);
    const fee = parseInputNumber(feeLocal) ?? 0;
    const safeFee = fee >= 0 ? fee : 0;

    if (nextInputMode === 'total') {
      const unitPrice = parseInputNumber(priceLocal);
      if (qty !== null && qty > 0 && unitPrice !== null && unitPrice > 0) {
        const computedTotal =
          txType === 'SELL' ? qty * unitPrice - safeFee : qty * unitPrice + safeFee;
        if (computedTotal > 0) {
          setTotalLocal(String(Number(computedTotal.toFixed(2))));
        }
      }
    } else {
      const totalVal = parseInputNumber(totalLocal);
      if (qty !== null && qty > 0 && totalVal !== null && totalVal > 0) {
        const rawUnit =
          txType === 'SELL' ? (totalVal + safeFee) / qty : (totalVal - safeFee) / qty;
        if (rawUnit > 0) {
          setPriceLocal(String(Number(rawUnit.toFixed(6))));
        }
      }
    }

    setPriceInputMode(nextInputMode);
    setErrorMsg(null);
  };

  // Real-time Transaction summary calculation
  const txPreview = useMemo(() => {
    const qty = parseInputNumber(quantity);
    const fee = parseInputNumber(feeLocal) ?? 0;
    const safeFee = fee >= 0 ? fee : 0;
    const effectiveFxRate = txCurrency === 'THB' ? 1 : parseInputNumber(fxRate);

    if (priceInputMode === 'total') {
      const totalVal = parseInputNumber(totalLocal);
      if (qty === null || qty <= 0 || totalVal === null || totalVal <= 0) {
        return {
          unitPrice: null,
          grossLocal: null,
          feeLocal: safeFee,
          netLocal: null,
          netAmountThb: null,
        };
      }

      const rawUnitPrice =
        txType === 'SELL'
          ? Math.max(0, (totalVal + safeFee) / qty)
          : Math.max(0, (totalVal - safeFee) / qty);
      const computedUnitPrice = Number(rawUnitPrice.toFixed(6));
      const grossLocal = txType === 'SELL' ? totalVal + safeFee : Math.max(0, totalVal - safeFee);
      const netLocal = totalVal;
      const netAmountThb =
        effectiveFxRate !== null && effectiveFxRate > 0 ? netLocal * effectiveFxRate : null;

      return {
        unitPrice: computedUnitPrice,
        grossLocal,
        feeLocal: safeFee,
        netLocal,
        netAmountThb,
      };
    }

    const price = parseInputNumber(priceLocal);
    if (qty === null || qty <= 0 || price === null || price <= 0) {
      return {
        unitPrice: null,
        grossLocal: null,
        feeLocal: safeFee,
        netLocal: null,
        netAmountThb: null,
      };
    }

    const grossLocal = qty * price;
    const netLocal = txType === 'SELL' ? grossLocal - safeFee : grossLocal + safeFee;
    const netAmountThb =
      effectiveFxRate !== null && effectiveFxRate > 0 ? netLocal * effectiveFxRate : null;

    return {
      unitPrice: price,
      grossLocal,
      feeLocal: safeFee,
      netLocal,
      netAmountThb,
    };
  }, [quantity, priceLocal, totalLocal, priceInputMode, feeLocal, fxRate, txType, txCurrency]);

  // Real-time Average Cost Simulator (BUY mode only — uses existing holdings from stocks + portfolioSummary)
  const buyAvgCostSimulation = useMemo(() => {
    if (mode !== 'transaction' || txType !== 'BUY') return null;

    const buyQty = parseInputNumber(quantity);
    const localTotal = txPreview.netLocal;
    const netThb = txPreview.netAmountThb;

    if (
      buyQty === null ||
      buyQty <= 0 ||
      txPreview.unitPrice === null ||
      txPreview.unitPrice <= 0 ||
      localTotal === null ||
      localTotal <= 0
    ) {
      return null;
    }

    const upperSymbol = txSymbol.trim().toUpperCase();
    const matchedStock = upperSymbol
      ? (Array.isArray(stocks) ? stocks : []).find(
          (s) => String(s?.symbol ?? '').trim().toUpperCase() === upperSymbol
        ) ?? null
      : null;

    const hasExistingHolding = isHoldingPosition(matchedStock);
    const metrics = matchedStock
      ? computeStockPositionMetrics(matchedStock, { portfolioSummary })
      : null;

    const prevQty =
      hasExistingHolding && metrics?.holdingAmount !== null && metrics.holdingAmount > 0
        ? metrics.holdingAmount
        : 0;
    const prevAvgCostThb =
      prevQty > 0 && metrics?.avgCostThb !== null && metrics.avgCostThb >= 0
        ? metrics.avgCostThb
        : 0;
    const prevTotalCostThb =
      prevQty > 0
        ? metrics?.costThb !== null && metrics.costThb >= 0
          ? metrics.costThb
          : prevAvgCostThb * prevQty
        : 0;

    let prevAvgCostLocal = null;
    if (prevQty === 0) {
      prevAvgCostLocal = 0;
    } else if (txCurrency === 'THB') {
      prevAvgCostLocal = prevQty > 0 ? prevTotalCostThb / prevQty : 0;
    } else if (
      metrics?.currency === txCurrency &&
      metrics?.avgCostLocal !== null &&
      metrics.avgCostLocal >= 0
    ) {
      prevAvgCostLocal = metrics.avgCostLocal;
    }

    const newQty = prevQty + buyQty;
    const newTotalCostThb = netThb !== null ? prevTotalCostThb + netThb : null;
    const newAvgCostThb =
      newTotalCostThb !== null && newQty > 0 ? newTotalCostThb / newQty : null;
    const avgCostThbDiffPct =
      prevQty > 0 && prevAvgCostThb > 0 && newAvgCostThb !== null
        ? ((newAvgCostThb - prevAvgCostThb) / prevAvgCostThb) * 100
        : null;

    const newAvgCostLocal =
      prevAvgCostLocal !== null && newQty > 0
        ? (prevAvgCostLocal * prevQty + localTotal) / newQty
        : null;
    const avgCostLocalDiffPct =
      prevQty > 0 &&
      prevAvgCostLocal !== null &&
      prevAvgCostLocal > 0 &&
      newAvgCostLocal !== null
        ? ((newAvgCostLocal - prevAvgCostLocal) / prevAvgCostLocal) * 100
        : null;

    const stockCurrencyUpper = String(matchedStock?.currency ?? '').trim().toUpperCase();
    const rawCurrentPrice = toFiniteNumber(matchedStock?.latestClose);
    const currentPrice =
      rawCurrentPrice !== null &&
      rawCurrentPrice > 0 &&
      stockCurrencyUpper === txCurrency
        ? rawCurrentPrice
        : null;
    const vsCurrentPricePct =
      currentPrice !== null && newAvgCostLocal !== null && newAvgCostLocal > 0
        ? ((currentPrice - newAvgCostLocal) / newAvgCostLocal) * 100
        : null;

    return {
      prevQty,
      newQty,
      prevAvgCostThb,
      newAvgCostThb,
      avgCostThbDiffPct,
      prevAvgCostLocal,
      newAvgCostLocal,
      avgCostLocalDiffPct,
      currentPrice,
      vsCurrentPricePct,
    };
  }, [
    mode,
    txType,
    quantity,
    txPreview.netLocal,
    txPreview.netAmountThb,
    txPreview.unitPrice,
    txSymbol,
    stocks,
    portfolioSummary,
    txCurrency,
  ]);

  const matchedTxStock = useMemo(() => {
    const upper = txSymbol.trim().toUpperCase();
    if (!upper) return null;
    return (
      (Array.isArray(stocks) ? stocks : []).find(
        (s) => String(s?.symbol ?? '').trim().toUpperCase() === upper
      ) ?? null
    );
  }, [stocks, txSymbol]);

  const matchedDivStock = useMemo(() => {
    const upper = divSymbol.trim().toUpperCase();
    if (!upper) return null;
    return (
      (Array.isArray(stocks) ? stocks : []).find(
        (s) => String(s?.symbol ?? '').trim().toUpperCase() === upper
      ) ?? null
    );
  }, [stocks, divSymbol]);

  const isThaiDividend = useMemo(
    () => isThaiDividendStock(matchedDivStock, dividendCurrency),
    [matchedDivStock, dividendCurrency]
  );

  // Auto-sync editable Net Amount THB when not manually edited
  useEffect(() => {
    if (isNetAmountManual) return;
    if (txPreview.netAmountThb !== null && Number.isFinite(txPreview.netAmountThb)) {
      setNetAmountThbInput(String(Number(txPreview.netAmountThb.toFixed(2))));
    } else {
      setNetAmountThbInput('');
    }
  }, [txPreview.netAmountThb, isNetAmountManual]);

  const effectiveNetAmountThbNum = useMemo(() => {
    const manual = parseInputNumber(netAmountThbInput);
    if (isNetAmountManual && manual !== null) return manual;
    return txPreview.netAmountThb !== null ? Number(txPreview.netAmountThb.toFixed(2)) : null;
  }, [netAmountThbInput, isNetAmountManual, txPreview.netAmountThb]);

  const autoRealizedPnlThb = useMemo(() => {
    if (txType !== 'SELL') return 0;
    const qty = parseInputNumber(quantity);
    const avgCostThb = toFiniteNumber(matchedTxStock?.avg_cost);
    if (
      effectiveNetAmountThbNum === null ||
      qty === null ||
      qty <= 0 ||
      avgCostThb === null ||
      avgCostThb < 0
    ) {
      return null;
    }
    return Number((effectiveNetAmountThbNum - qty * avgCostThb).toFixed(2));
  }, [txType, quantity, matchedTxStock?.avg_cost, effectiveNetAmountThbNum]);

  // Auto-sync Realized PnL THB for SELL when not manually edited
  useEffect(() => {
    if (txType !== 'SELL') {
      setRealizedCgThb('0');
      setIsRealizedManual(false);
      return;
    }
    if (isRealizedManual) return;
    if (autoRealizedPnlThb !== null) {
      setRealizedCgThb(String(autoRealizedPnlThb));
    } else {
      setRealizedCgThb('');
    }
  }, [txType, autoRealizedPnlThb, isRealizedManual]);

  // Real-time Dividend & Tax Credit summary calculation (supports THB, USD, HKD -> THB)
  const divPreview = useMemo(() => {
    const grossAmount = parseInputNumber(divGrossAmount);
    const fx = dividendCurrency === 'THB' ? 1 : parseInputNumber(divFxRate);
    const wht = parseInputNumber(whtPct);
    const corpTax = parseInputNumber(corpTaxPct);

    if (grossAmount === null || grossAmount <= 0 || fx === null || fx <= 0) {
      return {
        grossThb: null,
        whtThb: null,
        netCashThb: null,
        taxCreditThb: null,
      };
    }

    const computedGrossThb =
      dividendCurrency === 'THB'
        ? Number(grossAmount.toFixed(2))
        : Number((Number(grossAmount) * Number(fx)).toFixed(2));

    const safeWhtPct = wht !== null && wht >= 0 && wht <= 100 ? wht : 0;
    const safeCorpTaxPct = corpTax !== null && corpTax >= 0 && corpTax < 100 ? corpTax : 0;

    const whtThb = Number((computedGrossThb * (safeWhtPct / 100)).toFixed(2));
    const netCashThb = Number((computedGrossThb - whtThb).toFixed(2));
    const taxCreditThb =
      safeCorpTaxPct > 0
        ? Number((computedGrossThb * (safeCorpTaxPct / (100 - safeCorpTaxPct))).toFixed(2))
        : 0;

    return {
      grossThb: computedGrossThb,
      whtThb,
      netCashThb,
      taxCreditThb,
    };
  }, [divGrossAmount, dividendCurrency, divFxRate, whtPct, corpTaxPct]);

  // Auto-sync editable Dividend WHT, Net Dividend, and Tax Credit fields
  useEffect(() => {
    if (isWhtManual) return;
    setWhtThbInput(divPreview.whtThb !== null ? String(divPreview.whtThb) : '');
  }, [divPreview.whtThb, isWhtManual]);

  const effectiveWhtThbNum = useMemo(() => {
    const manual = parseInputNumber(whtThbInput);
    if (isWhtManual && manual !== null) return manual;
    return divPreview.whtThb;
  }, [whtThbInput, isWhtManual, divPreview.whtThb]);

  useEffect(() => {
    if (isNetDivManual) return;
    if (divPreview.grossThb !== null && effectiveWhtThbNum !== null) {
      setNetDivThbInput(String(Number((divPreview.grossThb - effectiveWhtThbNum).toFixed(2))));
    } else {
      setNetDivThbInput('');
    }
  }, [divPreview.grossThb, effectiveWhtThbNum, isNetDivManual]);

  useEffect(() => {
    if (isTaxCreditManual) return;
    setTaxCreditThbInput(divPreview.taxCreditThb !== null ? String(divPreview.taxCreditThb) : '');
  }, [divPreview.taxCreditThb, isTaxCreditManual]);

  if (!isOpen) return null;

  const handleSwitchMode = (nextMode) => {
    if (submitting) return;
    setMode(nextMode);
    setErrorMsg(null);
    setSuccessMsg(null);
    setSyncWarningMsg(null);
  };

  const isBuySimulateOnly = mode === 'transaction' && txType === 'BUY' && simulateOnly;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isBuySimulateOnly) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSyncWarningMsg(null);

    if (!supabase) {
      setErrorMsg('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      return;
    }

    if (mode === 'transaction') {
      const symbolClean = txSymbol.trim().toUpperCase();
      const qtyNum = parseInputNumber(quantity);
      const feeNum = parseInputNumber(feeLocal) ?? 0;
      const effectiveFxRate = txCurrency === 'THB' ? 1 : parseInputNumber(fxRate);
      const netAmountNum = parseInputNumber(netAmountThbInput);
      const realizedNum = txType === 'SELL' ? parseInputNumber(realizedCgThb) : 0;

      if (!txDate) {
        setErrorMsg('กรุณาระบุวันที่ทำรายการ');
        return;
      }
      if (!symbolClean) {
        setErrorMsg('กรุณาเลือกหรือกรอกชื่อหุ้น (Symbol)');
        return;
      }
      if (qtyNum === null || qtyNum <= 0) {
        setErrorMsg('กรุณากรอกจำนวนหุ้นให้มากกว่า 0');
        return;
      }
      if (feeNum < 0) {
        setErrorMsg('ค่าธรรมเนียมต้องไม่ติดลบ');
        return;
      }

      let effectiveUnitPrice;
      if (priceInputMode === 'total') {
        const totalNum = parseInputNumber(totalLocal);
        if (totalNum === null || totalNum <= 0) {
          setErrorMsg(`กรุณากรอกยอดเงินรวม (${txCurrency}) ให้มากกว่า 0`);
          return;
        }
        if (txType === 'BUY' && totalNum <= feeNum) {
          setErrorMsg(
            `ยอดเงินรวม (${txCurrency}) ต้องมากกว่าค่าธรรมเนียมเพื่อให้ราคาต่อหุ้นมากกว่า 0`
          );
          return;
        }
        const rawUnitPrice =
          txType === 'SELL'
            ? Math.max(0, (totalNum + feeNum) / qtyNum)
            : Math.max(0, (totalNum - feeNum) / qtyNum);
        effectiveUnitPrice = Number(rawUnitPrice.toFixed(6));
        if (!Number.isFinite(effectiveUnitPrice) || effectiveUnitPrice <= 0) {
          setErrorMsg('ราคาต่อหุ้นที่คำนวณได้ต้องมากกว่า 0');
          return;
        }
      } else {
        const priceNum = parseInputNumber(priceLocal);
        if (priceNum === null || priceNum <= 0) {
          setErrorMsg('กรุณากรอกราคาต่อหุ้นให้มากกว่า 0');
          return;
        }
        effectiveUnitPrice = priceNum;
      }

      if (txCurrency !== 'THB' && (effectiveFxRate === null || effectiveFxRate <= 0)) {
        setErrorMsg(`กรุณากรอกอัตราแลกเปลี่ยน (FX Rate THB/${txCurrency}) ให้มากกว่า 0`);
        return;
      }

      const fallbackNetThb =
        txType === 'SELL'
          ? (qtyNum * effectiveUnitPrice - feeNum) * effectiveFxRate
          : (qtyNum * effectiveUnitPrice + feeNum) * effectiveFxRate;
      const finalNetAmountThb =
        netAmountNum !== null && netAmountNum >= 0
          ? Number(netAmountNum.toFixed(2))
          : Number(fallbackNetThb.toFixed(2));

      if (!Number.isFinite(finalNetAmountThb) || finalNetAmountThb <= 0) {
        setErrorMsg('ยอดสุทธิ (Net Amount THB) ต้องมากกว่า 0');
        return;
      }

      if (txType === 'SELL' && realizedCgThb.trim() !== '' && realizedNum === null) {
        setErrorMsg('กรุณากรอก Realized P&L (THB) เป็นตัวเลขที่ถูกต้อง');
        return;
      }

      setSubmitting(true);
      try {
        const existingTicker = await findWatchlistTickerBySymbol(symbolClean);
        if (!existingTicker) {
          if (!autoCreateTxTicker) {
            throw new Error(
              `ไม่พบหุ้น "${symbolClean}" ในตาราง watchlist_tickers กรุณาเพิ่มหุ้นเข้า Watchlist ก่อน หรือติ๊กช่อง "สร้างแถวตั้งต้นใน Watchlist อัตโนมัติ"`
            );
          }
          await createDefaultWatchlistTicker({
            symbol: symbolClean,
            currency: txCurrency,
            portfolioStatus: txType === 'BUY' ? 'Holding' : 'Watchlist',
          });
        } else if (txType === 'BUY' && existingTicker.is_active === false) {
          await supabase
            .from('watchlist_tickers')
            .update({
              is_active: true,
              portfolio_status: 'Holding',
              updated_at: new Date().toISOString(),
            })
            .eq('id', existingTicker.id);
        }

        const finalRealizedPnl =
          txType === 'SELL'
            ? realizedNum !== null
              ? Number(realizedNum.toFixed(2))
              : existingTicker?.avg_cost !== null && existingTicker?.avg_cost !== undefined
                ? Number((finalNetAmountThb - qtyNum * Number(existingTicker.avg_cost)).toFixed(2))
                : 0
            : 0;

        const { error: insertError } = await supabase.from('stock_transactions').insert({
          tx_date: txDate,
          symbol: symbolClean,
          tx_type: txType,
          quantity: qtyNum,
          price_local: effectiveUnitPrice,
          fee_local: feeNum,
          fx_rate_thb: effectiveFxRate,
          net_amount_thb: finalNetAmountThb,
          realized_pnl_thb: finalRealizedPnl,
          tx_year: extractYearFromDate(txDate),
          note: txNotes.trim() || null,
          source: 'WEB',
        });

        if (insertError) throw insertError;

        await recalculateStockPortfolio();

        setSuccessMsg(
          `บันทึกรายการ ${txType} ${symbolClean} ลง Supabase และคำนวณพอร์ตใหม่เรียบร้อยแล้ว`
        );

        setQuantity('');
        setPriceLocal('');
        setTotalLocal('');
        setFeeLocal('0');
        setNetAmountThbInput('');
        setIsNetAmountManual(false);
        setRealizedCgThb('');
        setIsRealizedManual(false);
        setAutoCreateTxTicker(false);
        setTxNotes('');

        onSuccess?.();
      } catch (err) {
        setErrorMsg(err?.message ?? 'ไม่สามารถบันทึกรายการซื้อ-ขายได้ กรุณาลองใหม่อีกครั้ง');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Dividend mode
    const symbolClean = divSymbol.trim().toUpperCase();
    const grossAmountNum = parseInputNumber(divGrossAmount);
    const fxNum = dividendCurrency === 'THB' ? 1 : parseInputNumber(divFxRate);
    const whtPctNum = parseInputNumber(whtPct);
    const corpTaxNum = parseInputNumber(corpTaxPct);
    const whtThbNum = parseInputNumber(whtThbInput);
    const netDivThbNum = parseInputNumber(netDivThbInput);
    const taxCreditThbNum = parseInputNumber(taxCreditThbInput);

    if (!divDate) {
      setErrorMsg('กรุณาระบุวันที่รับปันผล');
      return;
    }
    if (!symbolClean) {
      setErrorMsg('กรุณาเลือกหรือกรอกชื่อหุ้น (Symbol)');
      return;
    }
    if (grossAmountNum === null || grossAmountNum <= 0) {
      setErrorMsg(
        dividendCurrency === 'THB'
          ? 'กรุณากรอกยอดปันผลรับรวม (บาท) ให้มากกว่า 0'
          : `กรุณากรอกยอดปันผลรับรวม (${dividendCurrency}) ให้มากกว่า 0`
      );
      return;
    }
    if (dividendCurrency !== 'THB' && (fxNum === null || fxNum <= 0)) {
      setErrorMsg('กรุณากรอกอัตราแลกเปลี่ยน (FX Rate THB) ให้มากกว่า 0');
      return;
    }

    const computedGrossThb =
      dividendCurrency === 'THB'
        ? Number(grossAmountNum.toFixed(2))
        : Number((Number(grossAmountNum) * Number(fxNum)).toFixed(2));

    if (!Number.isFinite(computedGrossThb) || computedGrossThb <= 0) {
      setErrorMsg('ยอดปันผลรับรวม (บาท) ต้องมากกว่า 0');
      return;
    }
    if (whtPctNum === null || whtPctNum < 0 || whtPctNum > 100) {
      setErrorMsg('ภาษีหัก ณ ที่จ่าย (%) ต้องอยู่ระหว่าง 0 - 100');
      return;
    }
    if (corpTaxNum === null || corpTaxNum < 0 || corpTaxNum >= 100) {
      setErrorMsg('ฐานภาษีบริษัท (%) ต้องอยู่ระหว่าง 0 - 99.99');
      return;
    }

    const finalWhtThb =
      whtThbNum !== null && whtThbNum >= 0
        ? Number(whtThbNum.toFixed(2))
        : Number((computedGrossThb * (whtPctNum / 100)).toFixed(2));
    const finalNetDivThb =
      netDivThbNum !== null && netDivThbNum >= 0
        ? Number(netDivThbNum.toFixed(2))
        : Number((computedGrossThb - finalWhtThb).toFixed(2));
    const finalTaxCreditThb =
      taxCreditThbNum !== null && taxCreditThbNum >= 0
        ? Number(taxCreditThbNum.toFixed(2))
        : corpTaxNum > 0
          ? Number((computedGrossThb * (corpTaxNum / (100 - corpTaxNum))).toFixed(2))
          : 0;

    setSubmitting(true);
    try {
      const existingTicker = await findWatchlistTickerBySymbol(symbolClean);
      if (!existingTicker) {
        if (!autoCreateDivTicker) {
          throw new Error(
            `ไม่พบหุ้น "${symbolClean}" ในตาราง watchlist_tickers กรุณาเพิ่มหุ้นเข้า Watchlist ก่อน หรือติ๊กช่อง "สร้างแถวตั้งต้นใน Watchlist อัตโนมัติ"`
          );
        }
        await createDefaultWatchlistTicker({
          symbol: symbolClean,
          currency: dividendCurrency,
          portfolioStatus: 'Watchlist',
        });
      }

      const resolvedReceiveBank =
        isThaiDividend && DIVIDEND_LEDGER_BANKS.includes(divReceiveBank)
          ? divReceiveBank
          : null;

      const { data: savedRow, error: insertError } = await supabase
        .from('stock_dividends')
        .insert({
          payment_date: divDate,
          symbol: symbolClean,
          gross_dividend_thb: computedGrossThb,
          wht_thb: finalWhtThb,
          net_dividend_thb: finalNetDivThb,
          corp_tax_rate_pct: Number(corpTaxNum),
          tax_credit_thb: finalTaxCreditThb,
          tax_year: extractYearFromDate(divDate),
          receive_bank: resolvedReceiveBank,
          note: divNotes.trim() || null,
          source: 'WEB',
        })
        .select('id, payment_date, symbol, net_dividend_thb, note, receive_bank, my_ledger_tx_id')
        .single();

      if (insertError) throw insertError;

      await recalculateStockPortfolio();

      // Auto-sync to My Ledger immediately for eligible Thai stock dividends (pay_date >= 2026-01-01, net > 0, receive_bank set)
      const shouldAutoSync =
        isThaiDividend &&
        Boolean(resolvedReceiveBank) &&
        divDate >= DIVIDEND_LEDGER_MIN_DATE &&
        finalNetDivThb > 0 &&
        Boolean(savedRow?.id);

      if (shouldAutoSync) {
        const syncRes = await syncDividendsToMyLedger([savedRow]);
        if (syncRes.ok) {
          setSuccessMsg(
            `บันทึกเงินปันผล ${symbolClean} ลง Supabase และซิงก์เข้า My Ledger (${resolvedReceiveBank}) เรียบร้อยแล้ว`
          );
        } else {
          setSuccessMsg(
            `บันทึกเงินปันผล ${symbolClean} ลง Portfolio เรียบร้อยแล้ว`
          );
          setSyncWarningMsg(
            `ซิงก์เข้า My Ledger ไม่สำเร็จ (${syncRes.error ?? 'เชื่อมต่อไม่ได้'}) — ข้อมูลถูกบันทึกใน Portfolio แล้ว สามารถกดปุ่มซิงก์ซ้ำในหน้า Dividend & Tax Credit ได้ภายหลัง`
          );
        }
      } else {
        setSuccessMsg(
          `บันทึกเงินปันผล ${symbolClean} ลง Supabase และคำนวณพอร์ตใหม่เรียบร้อยแล้ว`
        );
      }

      setDivGrossAmount('');
      setWhtThbInput('');
      setIsWhtManual(false);
      setNetDivThbInput('');
      setIsNetDivManual(false);
      setTaxCreditThbInput('');
      setIsTaxCreditManual(false);
      setAutoCreateDivTicker(false);
      setDivReceiveBank('');
      setDivNotes('');

      onSuccess?.();
    } catch (err) {
      setErrorMsg(err?.message ?? 'ไม่สามารถบันทึกเงินปันผลได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-transaction-modal-title"
      onClick={() => {
        if (!submitting) onClose?.();
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-2.5 backdrop-blur-xs sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-container-global flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--brand-primary)]/30 bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              <Plus className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="add-transaction-modal-title"
                className="font-display text-base font-bold tracking-tight text-[var(--text-primary)] sm:text-lg"
              >
                บันทึกข้อมูลพอร์ตหุ้น (Supabase)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                บันทึกตรงเข้าฐานข้อมูล Supabase และคำนวณพอร์ตใหม่อัตโนมัติทันที
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-soft)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 2-Mode Switcher (Capsule Pills) */}
        <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-4 py-3 sm:px-6">
          <div
            role="tablist"
            aria-label="เลือกประเภทการบันทึก"
            className="grid grid-cols-2 gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'transaction'}
              disabled={submitting}
              onClick={() => handleSwitchMode('transaction')}
              className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs md:text-sm font-semibold transition-colors ${
                mode === 'transaction'
                  ? 'bg-[var(--btn-ink)] text-[var(--btn-on-ink)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ArrowDownUp className="h-3.5 w-3.5 shrink-0" />
              <span>ซื้อ / ขายหุ้น (Transaction)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'dividend'}
              disabled={submitting}
              onClick={() => handleSwitchMode('dividend')}
              className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs md:text-sm font-semibold transition-colors ${
                mode === 'dividend'
                  ? 'bg-[var(--btn-ink)] text-[var(--btn-on-ink)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Coins className="h-3.5 w-3.5 shrink-0" />
              <span>รับเงินปันผล (Dividend)</span>
            </button>
          </div>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs md:text-sm text-[#BE123C] dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs md:text-sm text-[#047857] dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {syncWarningMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-[color-mix(in_srgb,var(--color-warning)_40%,transparent)] bg-[color-mix(in_srgb,var(--color-warning)_12%,transparent)] px-3.5 py-2.5 text-xs md:text-sm text-[var(--color-attention)] dark:text-[var(--color-warning)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{syncWarningMsg}</span>
              </div>
            )}

            {mode === 'transaction' ? (
              <>
                {/* Date + Type */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="tx-date"
                      className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                    >
                      วันที่ (Date) <span className="text-[#F43F5E]">*</span>
                    </label>
                    <input
                      id="tx-date"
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
                      ประเภท (Type) <span className="text-[#F43F5E]">*</span>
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

                {/* Symbol */}
                <div>
                  <label
                    htmlFor="tx-symbol"
                    className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                  >
                    ชื่อหุ้น (Symbol) <span className="text-[#F43F5E]">*</span>
                  </label>
                  <SymbolCombobox
                    id="tx-symbol"
                    value={txSymbol}
                    onChange={setTxSymbol}
                    onSelectStock={handleSelectTxStock}
                    stocks={stocks}
                    disabled={submitting}
                  />
                  {txSymbol.trim() !== '' && !matchedTxStock && (
                    <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300">
                      <p className="font-semibold">
                        ไม่พบหุ้น &quot;{txSymbol.trim().toUpperCase()}&quot; ใน Watchlist
                      </p>
                      <p className="mt-0.5 text-[11px] opacity-90">
                        กรุณาเพิ่มหุ้นเข้า Watchlist ก่อน เพื่อไม่ให้การคำนวณพอร์ตตกหล่น หรือเลือกสร้างแถวตั้งต้นอัตโนมัติ:
                      </p>
                      <label className="mt-2 flex cursor-pointer items-center gap-2 font-semibold">
                        <input
                          type="checkbox"
                          checked={autoCreateTxTicker}
                          disabled={submitting}
                          onChange={(e) => setAutoCreateTxTicker(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-amber-400 accent-amber-600"
                        />
                        <span>
                          สร้างแถวตั้งต้นใน watchlist_tickers อัตโนมัติ (ตลาด{' '}
                          {inferMarketFromCurrency(txCurrency)} / {txCurrency})
                        </span>
                      </label>
                    </div>
                  )}
                </div>

                {/* Transaction Currency Selector (THB / USD / HKD) */}
                <div>
                  <span className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300">
                    สกุลเงินซื้อ-ขาย <span className="text-[#F43F5E]">*</span>
                  </span>
                  <div
                    role="group"
                    aria-label="เลือกสกุลเงินซื้อ-ขาย"
                    className="grid grid-cols-3 gap-1.5"
                  >
                    {DIVIDEND_CURRENCIES.map((cur) => {
                      const active = txCurrency === cur;
                      return (
                        <button
                          key={cur}
                          type="button"
                          aria-pressed={active}
                          disabled={submitting}
                          onClick={() => applyTransactionCurrencyDefaults(cur)}
                          className={`cursor-pointer rounded-md border px-3 py-2 text-xs md:text-sm font-bold tabular-nums transition-colors ${
                            active
                              ? 'border-[#0284C7] bg-[#0284C7] text-white shadow-xs dark:border-sky-500 dark:bg-sky-500'
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600'
                          }`}
                        >
                          {cur}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Price Input Mode Switcher ('unit' | 'total') */}
                <div>
                  <span className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300">
                    วิธีกรอกราคา
                  </span>
                  <div
                    role="group"
                    aria-label="เลือกวิธีกรอกราคา"
                    className="grid grid-cols-2 gap-1.5"
                  >
                    {[
                      { value: 'unit', label: 'กรอกราคาต่อหุ้น' },
                      { value: 'total', label: 'กรอกยอดเงินรวม' },
                    ].map((opt) => {
                      const active = priceInputMode === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={active}
                          disabled={submitting}
                          onClick={() => handlePriceInputModeChange(opt.value)}
                          className={`cursor-pointer rounded-md border px-3 py-2 text-xs md:text-sm font-semibold transition-colors ${
                            active
                              ? 'border-[#0284C7] bg-[#0284C7] text-white shadow-xs dark:border-sky-500 dark:bg-sky-500'
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quantity + Unit Price or Total Local */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="tx-qty"
                      className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                    >
                      จำนวนหุ้น (Quantity) <span className="text-[#F43F5E]">*</span>
                    </label>
                    <input
                      id="tx-qty"
                      type="number"
                      step="any"
                      min="0"
                      required
                      disabled={submitting}
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      placeholder={priceInputMode === 'total' ? 'เช่น 0.524318' : 'เช่น 100'}
                      className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  {priceInputMode === 'total' ? (
                    <div>
                      <label
                        htmlFor="tx-total"
                        className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                      >
                        ยอดเงินรวม ({txCurrency}) <span className="text-[#F43F5E]">*</span>
                      </label>
                      <input
                        id="tx-total"
                        type="number"
                        step="any"
                        min="0"
                        required
                        disabled={submitting}
                        value={totalLocal}
                        onChange={(e) => setTotalLocal(e.target.value)}
                        placeholder={txCurrency === 'THB' ? 'เช่น 10000.00' : 'เช่น 100.00'}
                        className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                  ) : (
                    <div>
                      <label
                        htmlFor="tx-price"
                        className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                      >
                        ราคาต่อหุ้น ({txCurrency}) <span className="text-[#F43F5E]">*</span>
                      </label>
                      <input
                        id="tx-price"
                        type="number"
                        step="any"
                        min="0"
                        required
                        disabled={submitting}
                        value={priceLocal}
                        onChange={(e) => setPriceLocal(e.target.value)}
                        placeholder={txCurrency === 'THB' ? 'เช่น 125.50' : 'เช่น 125.5000'}
                        className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                  )}
                </div>

                {/* Fee Local + FX Rate (FX shown only for USD / HKD) */}
                <div
                  className={
                    txCurrency === 'THB'
                      ? 'grid grid-cols-1 gap-4'
                      : 'grid grid-cols-1 gap-4 sm:grid-cols-2'
                  }
                >
                  <div>
                    <label
                      htmlFor="tx-fee"
                      className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                    >
                      ค่าธรรมเนียม ({txCurrency})
                    </label>
                    <input
                      id="tx-fee"
                      type="number"
                      step="any"
                      min="0"
                      disabled={submitting}
                      value={feeLocal}
                      onChange={(e) => setFeeLocal(e.target.value)}
                      placeholder="0"
                      className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  {txCurrency !== 'THB' && (
                    <div>
                      <label
                        htmlFor="tx-fx"
                        className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                      >
                        อัตราแลกเปลี่ยน (FX Rate THB/{txCurrency}){' '}
                        <span className="text-[#F43F5E]">*</span>
                      </label>
                      <input
                        id="tx-fx"
                        type="number"
                        step="any"
                        min="0"
                        required
                        disabled={submitting}
                        value={fxRate}
                        onChange={(e) => setFxRate(e.target.value)}
                        placeholder="กรอกเรตเงินบาทตามโบรกเกอร์"
                        className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                      <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {txCurrency === 'USD' && portfolioSummary?.fx_usd_thb
                          ? `เรตอ้างอิงพอร์ต: 1 USD = ${formatNumber(portfolioSummary.fx_usd_thb, 4)} THB`
                          : txCurrency === 'HKD' && portfolioSummary?.fx_hkd_thb
                            ? `เรตอ้างอิงพอร์ต: 1 HKD = ${formatNumber(portfolioSummary.fx_hkd_thb, 4)} THB`
                            : 'ไม่พบเรต FX อ้างอิงใน portfolio_summary กรุณากรอกเอง'}
                      </p>
                    </div>
                  )}
                </div>

                {/* Editable Net Amount THB + Realized P&L (SELL only) */}
                <div
                  className={
                    txType === 'SELL'
                      ? 'grid grid-cols-1 gap-4 sm:grid-cols-2'
                      : 'grid grid-cols-1 gap-4'
                  }
                >
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label
                        htmlFor="tx-net-thb"
                        className="text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                      >
                        ยอดสุทธิ (Net Amount THB) <span className="text-[#F43F5E]">*</span>
                      </label>
                      {isNetAmountManual && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setIsNetAmountManual(false)}
                          className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#0284C7] hover:underline dark:text-sky-400"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>คำนวณอัตโนมัติ</span>
                        </button>
                      )}
                    </div>
                    <input
                      id="tx-net-thb"
                      type="number"
                      step="any"
                      min="0"
                      required
                      disabled={submitting}
                      value={netAmountThbInput}
                      onChange={(e) => {
                        setIsNetAmountManual(true);
                        setNetAmountThbInput(e.target.value);
                      }}
                      placeholder="คำนวณอัตโนมัติ (ปรับแก้ได้)"
                      className="input-executive w-full px-3 py-2 text-sm font-semibold tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  {txType === 'SELL' && (
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label
                          htmlFor="tx-realized-cg"
                          className="text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                        >
                          Realized P&amp;L (THB)
                        </label>
                        {isRealizedManual && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => setIsRealizedManual(false)}
                            className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#0284C7] hover:underline dark:text-sky-400"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>คำนวณอัตโนมัติ</span>
                          </button>
                        )}
                      </div>
                      <input
                        id="tx-realized-cg"
                        type="number"
                        step="any"
                        disabled={submitting}
                        value={realizedCgThb}
                        onChange={(e) => {
                          setIsRealizedManual(true);
                          setRealizedCgThb(e.target.value);
                        }}
                        placeholder="คำนวณจากต้นทุนเฉลี่ย (ปรับแก้ได้)"
                        className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                      {matchedTxStock?.avg_cost !== null &&
                        matchedTxStock?.avg_cost !== undefined && (
                          <p className="mt-1 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                            อ้างอิงต้นทุนเฉลี่ย: {formatThbAmount(matchedTxStock.avg_cost)} / หุ้น
                          </p>
                        )}
                    </div>
                  )}
                </div>

                {/* Notes */}
                <div>
                  <label
                    htmlFor="tx-notes"
                    className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                  >
                    หมายเหตุ (Notes){' '}
                    <span className="font-normal text-slate-500 dark:text-slate-400">(ไม่บังคับ)</span>
                  </label>
                  <input
                    id="tx-notes"
                    type="text"
                    maxLength={200}
                    disabled={submitting}
                    value={txNotes}
                    onChange={(e) => setTxNotes(e.target.value)}
                    placeholder="เช่น ซื้อสะสมตามแผน / ขายทำกำไรบางส่วน"
                    className="input-executive w-full px-3 py-2 text-sm md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                {/* Real-time Transaction Summary Box */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700/80 dark:bg-slate-800/80">
                  <p className="text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300">
                    สรุปยอดประมาณการ ({txType === 'BUY' ? 'ซื้อหุ้น' : 'ขายหุ้น'})
                  </p>
                  <div className="mt-2.5 space-y-1.5 text-xs md:text-sm tabular-nums">
                    {priceInputMode === 'total' && (
                      <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-2 dark:border-slate-700">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          ราคาต่อหุ้นที่คำนวณได้ ({txCurrency})
                        </span>
                        <span className="font-display text-base md:text-lg font-bold text-[#0284C7] dark:text-sky-400">
                          {txPreview.unitPrice !== null
                            ? formatCalculatedUnitPrice(txPreview.unitPrice, txCurrency)
                            : '-'}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-slate-600 dark:text-slate-400">
                        มูลค่าก่อนค่าธรรมเนียม ({txCurrency})
                      </span>
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {txPreview.grossLocal !== null
                          ? formatPrice(txPreview.grossLocal, txCurrency)
                          : '-'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-slate-600 dark:text-slate-400">
                        ค่าธรรมเนียม ({txCurrency})
                      </span>
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {formatPrice(txPreview.feeLocal, txCurrency)}
                      </span>
                    </div>
                    {(txCurrency !== 'THB' || priceInputMode === 'total') && (
                      <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-2 dark:border-slate-700">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          ยอดรวมสกุลท้องถิ่น ({txCurrency})
                        </span>
                        <span className="font-display text-base md:text-lg font-bold text-slate-900 dark:text-slate-50">
                          {txPreview.netLocal !== null
                            ? formatPrice(txPreview.netLocal, txCurrency)
                            : '-'}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-2 dark:border-slate-700">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        ยอดสุทธิ (Net Amount THB)
                      </span>
                      <span
                        className={`font-display text-base md:text-lg font-bold ${
                          txType === 'BUY'
                            ? 'text-[#0284C7] dark:text-sky-400'
                            : 'text-[#10B981] dark:text-emerald-400'
                        }`}
                      >
                        {effectiveNetAmountThbNum !== null
                          ? formatThbAmount(effectiveNetAmountThbNum)
                          : '-'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* BUY-only: Average Cost Simulator & Simulate-Only Toggle */}
                {txType === 'BUY' && (
                  <div className="space-y-3">
                    {buyAvgCostSimulation && (
                      <div className="rounded-lg border border-[#BAE6FD] bg-[#F0F9FF]/80 p-4 dark:border-sky-500/35 dark:bg-sky-950/25">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs md:text-sm font-semibold text-[#0369A1] dark:text-sky-300">
                            <Calculator className="h-4 w-4 shrink-0" />
                            <span>จำลองต้นทุนเฉลี่ยหลังซื้อ</span>
                          </div>
                          <span className="rounded-full border border-[#BAE6FD] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#0369A1] tabular-nums dark:border-sky-500/40 dark:bg-slate-900/70 dark:text-sky-300">
                            {buyAvgCostSimulation.prevQty > 0
                              ? `ถือเดิม ${formatShareQty(buyAvgCostSimulation.prevQty)} หุ้น`
                              : 'ซื้อใหม่ (ยังไม่เคยถือ)'}
                          </span>
                        </div>

                        <div className="mt-3 space-y-2 text-xs md:text-sm tabular-nums">
                          {/* Quantity: Old -> New */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-slate-600 dark:text-slate-400">จำนวนหุ้น</span>
                            <span className="font-semibold text-slate-900 dark:text-slate-50">
                              {formatShareQty(buyAvgCostSimulation.prevQty)} →{' '}
                              <span className="text-[#0284C7] dark:text-sky-400">
                                {formatShareQty(buyAvgCostSimulation.newQty)}
                              </span>{' '}
                              หุ้น
                            </span>
                          </div>

                          {/* Avg Cost in Local Currency */}
                          <div className="border-t border-[#BAE6FD]/60 pt-2 dark:border-sky-500/20">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-slate-600 dark:text-slate-400">
                                ต้นทุนเฉลี่ย ({txCurrency})
                              </span>
                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                <span className="font-semibold text-slate-900 dark:text-slate-50">
                                  {buyAvgCostSimulation.prevQty > 0 &&
                                  buyAvgCostSimulation.prevAvgCostLocal !== null
                                    ? formatPrice(buyAvgCostSimulation.prevAvgCostLocal, txCurrency)
                                    : '-'}{' '}
                                  →{' '}
                                  <span className="font-display text-sm md:text-base font-bold text-slate-900 dark:text-slate-50">
                                    {buyAvgCostSimulation.newAvgCostLocal !== null
                                      ? formatPrice(buyAvgCostSimulation.newAvgCostLocal, txCurrency)
                                      : '-'}
                                  </span>
                                </span>
                                {buyAvgCostSimulation.avgCostLocalDiffPct !== null && (
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                                      buyAvgCostSimulation.avgCostLocalDiffPct < 0
                                        ? 'bg-[#ECFDF5] text-[#047857] dark:bg-emerald-500/15 dark:text-emerald-400'
                                        : buyAvgCostSimulation.avgCostLocalDiffPct > 0
                                          ? 'bg-[#FFF1F2] text-[#BE123C] dark:bg-rose-500/15 dark:text-rose-400'
                                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                    }`}
                                  >
                                    {formatPercent(buyAvgCostSimulation.avgCostLocalDiffPct)}
                                  </span>
                                )}
                              </div>
                            </div>

                            {buyAvgCostSimulation.currentPrice !== null && (
                              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                                <span>เทียบราคาตลาดปัจจุบัน</span>
                                <span>
                                  {formatPrice(buyAvgCostSimulation.currentPrice, txCurrency)}
                                  {buyAvgCostSimulation.vsCurrentPricePct !== null && (
                                    <span
                                      className={`ml-1.5 font-semibold ${
                                        buyAvgCostSimulation.vsCurrentPricePct >= 0
                                          ? 'text-[#10B981] dark:text-emerald-400'
                                          : 'text-[#F43F5E] dark:text-rose-400'
                                      }`}
                                    >
                                      ({formatPercent(buyAvgCostSimulation.vsCurrentPricePct)})
                                    </span>
                                  )}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Avg Cost in THB (shown alongside for USD / HKD) */}
                          {txCurrency !== 'THB' && (
                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#BAE6FD]/60 pt-2 dark:border-sky-500/20">
                              <span className="text-slate-600 dark:text-slate-400">
                                ต้นทุนเฉลี่ย (THB)
                              </span>
                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                <span className="font-semibold text-slate-900 dark:text-slate-50">
                                  {buyAvgCostSimulation.prevQty > 0
                                    ? formatThbAmount(buyAvgCostSimulation.prevAvgCostThb)
                                    : '-'}{' '}
                                  →{' '}
                                  <span className="font-display text-sm md:text-base font-bold text-slate-900 dark:text-slate-50">
                                    {buyAvgCostSimulation.newAvgCostThb !== null
                                      ? formatThbAmount(buyAvgCostSimulation.newAvgCostThb)
                                      : '-'}
                                  </span>
                                </span>
                                {buyAvgCostSimulation.avgCostThbDiffPct !== null && (
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                                      buyAvgCostSimulation.avgCostThbDiffPct < 0
                                        ? 'bg-[#ECFDF5] text-[#047857] dark:bg-emerald-500/15 dark:text-emerald-400'
                                        : buyAvgCostSimulation.avgCostThbDiffPct > 0
                                          ? 'bg-[#FFF1F2] text-[#BE123C] dark:bg-rose-500/15 dark:text-rose-400'
                                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                    }`}
                                  >
                                    {formatPercent(buyAvgCostSimulation.avgCostThbDiffPct)}
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Simulate-Only Toggle Checkbox */}
                    <label className="flex cursor-pointer select-none items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs md:text-sm font-medium text-slate-700 transition-colors hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-slate-600">
                      <input
                        type="checkbox"
                        checked={simulateOnly}
                        disabled={submitting}
                        onChange={(e) => setSimulateOnly(e.target.checked)}
                        className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-[#0284C7] dark:border-slate-600 dark:accent-sky-500"
                      />
                      <span>จำลองคำนวณอย่างเดียว (ยังไม่บันทึกลงฐานข้อมูล)</span>
                    </label>
                  </div>
                )}
              </>
            ) : (
              <>
                {/* Dividend Date + Currency Selector */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="div-date"
                      className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                    >
                      วันที่รับปันผล (Date) <span className="text-[#F43F5E]">*</span>
                    </label>
                    <input
                      id="div-date"
                      type="date"
                      required
                      disabled={submitting}
                      value={divDate}
                      onChange={(e) => setDivDate(e.target.value)}
                      className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <span className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300">
                      สกุลเงินปันผล <span className="text-[#F43F5E]">*</span>
                    </span>
                    <div
                      role="group"
                      aria-label="เลือกสกุลเงินปันผล"
                      className="grid grid-cols-3 gap-1.5"
                    >
                      {DIVIDEND_CURRENCIES.map((cur) => {
                        const active = dividendCurrency === cur;
                        return (
                          <button
                            key={cur}
                            type="button"
                            aria-pressed={active}
                            disabled={submitting}
                            onClick={() => applyDividendCurrencyDefaults(cur)}
                            className={`cursor-pointer rounded-md border px-3 py-2 text-xs md:text-sm font-bold tabular-nums transition-colors ${
                              active
                                ? 'border-[#0284C7] bg-[#0284C7] text-white shadow-xs dark:border-sky-500 dark:bg-sky-500'
                                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600'
                            }`}
                          >
                            {cur}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Dividend Symbol */}
                <div>
                  <label
                    htmlFor="div-symbol"
                    className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                  >
                    ชื่อหุ้น (Symbol) <span className="text-[#F43F5E]">*</span>
                  </label>
                  <SymbolCombobox
                    id="div-symbol"
                    value={divSymbol}
                    onChange={setDivSymbol}
                    onSelectStock={handleSelectDivStock}
                    stocks={stocks}
                    disabled={submitting}
                  />
                  {divSymbol.trim() !== '' && !matchedDivStock && (
                    <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300">
                      <p className="font-semibold">
                        ไม่พบหุ้น &quot;{divSymbol.trim().toUpperCase()}&quot; ใน Watchlist
                      </p>
                      <label className="mt-1.5 flex cursor-pointer items-center gap-2 font-semibold">
                        <input
                          type="checkbox"
                          checked={autoCreateDivTicker}
                          disabled={submitting}
                          onChange={(e) => setAutoCreateDivTicker(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-amber-400 accent-amber-600"
                        />
                        <span>
                          สร้างแถวตั้งต้นใน watchlist_tickers อัตโนมัติ (ตลาด{' '}
                          {inferMarketFromCurrency(dividendCurrency)} / {dividendCurrency})
                        </span>
                      </label>
                    </div>
                  )}
                </div>

                {/* Gross Amount + FX Rate (FX shown only for USD / HKD) */}
                <div
                  className={
                    dividendCurrency === 'THB'
                      ? 'grid grid-cols-1 gap-4'
                      : 'grid grid-cols-1 gap-4 sm:grid-cols-2'
                  }
                >
                  <div>
                    <label
                      htmlFor="div-gross"
                      className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                    >
                      {dividendCurrency === 'THB'
                        ? 'ปันผลรับรวม (บาท)'
                        : `ปันผลรับรวม (${dividendCurrency})`}{' '}
                      <span className="text-[#F43F5E]">*</span>
                    </label>
                    <input
                      id="div-gross"
                      type="number"
                      step="any"
                      min="0"
                      required
                      disabled={submitting}
                      value={divGrossAmount}
                      onChange={(e) => setDivGrossAmount(e.target.value)}
                      placeholder={dividendCurrency === 'THB' ? 'เช่น 5000' : 'เช่น 12.50'}
                      className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  {dividendCurrency !== 'THB' && (
                    <div>
                      <label
                        htmlFor="div-fx"
                        className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                      >
                        อัตราแลกเปลี่ยน (FX Rate THB) <span className="text-[#F43F5E]">*</span>
                      </label>
                      <input
                        id="div-fx"
                        type="number"
                        step="any"
                        min="0"
                        required
                        disabled={submitting}
                        value={divFxRate}
                        onChange={(e) => setDivFxRate(e.target.value)}
                        placeholder="กรอกเรตเงินบาทตามสลิป"
                        className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                      <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {dividendCurrency === 'USD' && portfolioSummary?.fx_usd_thb
                          ? `เรตอ้างอิงพอร์ต: 1 USD = ${formatNumber(portfolioSummary.fx_usd_thb, 4)} THB`
                          : dividendCurrency === 'HKD' && portfolioSummary?.fx_hkd_thb
                            ? `เรตอ้างอิงพอร์ต: 1 HKD = ${formatNumber(portfolioSummary.fx_hkd_thb, 4)} THB`
                            : 'ไม่พบเรต FX อ้างอิงใน portfolio_summary กรุณากรอกเอง'}
                      </p>
                    </div>
                  )}
                </div>

                {/* Withholding Tax (%) */}
                <div>
                  <label
                    htmlFor="div-wht"
                    className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                  >
                    ภาษีหัก ณ ที่จ่าย (%)
                  </label>
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {WHT_PRESETS.map((preset) => {
                      const active = String(whtPct).trim() === preset.value;
                      return (
                        <button
                          key={preset.value}
                          type="button"
                          disabled={submitting}
                          onClick={() => setWhtPct(preset.value)}
                          className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors ${
                            active
                              ? 'border-[#0284C7] bg-[#0284C7] text-white dark:border-sky-500 dark:bg-sky-500'
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    id="div-wht"
                    type="number"
                    step="any"
                    min="0"
                    max="100"
                    required
                    disabled={submitting}
                    value={whtPct}
                    onChange={(e) => setWhtPct(e.target.value)}
                    className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                {/* Corporate Tax Rate (%) */}
                <div>
                  <label
                    htmlFor="div-corp-tax"
                    className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                  >
                    ฐานภาษีบริษัท (%) สำหรับคำนวณเครดิตภาษีปันผล
                  </label>
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {CORP_TAX_PRESETS.map((preset) => {
                      const active = String(corpTaxPct).trim() === preset.value;
                      return (
                        <button
                          key={preset.value}
                          type="button"
                          disabled={submitting}
                          onClick={() => setCorpTaxPct(preset.value)}
                          className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors ${
                            active
                              ? 'border-[#0284C7] bg-[#0284C7] text-white dark:border-sky-500 dark:bg-sky-500'
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    id="div-corp-tax"
                    type="number"
                    step="any"
                    min="0"
                    max="99"
                    required
                    disabled={submitting}
                    value={corpTaxPct}
                    onChange={(e) => setCorpTaxPct(e.target.value)}
                    className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                {/* Editable Calculated Dividend Amounts (THB) */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <label
                        htmlFor="div-wht-thb"
                        className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        ภาษีหัก ณ ที่จ่าย (฿)
                      </label>
                      {isWhtManual && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setIsWhtManual(false)}
                          title="คำนวณอัตโนมัติ"
                          className="cursor-pointer text-[#0284C7] hover:underline dark:text-sky-400"
                        >
                          <RotateCcw className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <input
                      id="div-wht-thb"
                      type="number"
                      step="any"
                      min="0"
                      disabled={submitting}
                      value={whtThbInput}
                      onChange={(e) => {
                        setIsWhtManual(true);
                        setWhtThbInput(e.target.value);
                      }}
                      placeholder="0.00"
                      className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <label
                        htmlFor="div-net-thb"
                        className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        รับสุทธิ (Net ฿)
                      </label>
                      {isNetDivManual && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setIsNetDivManual(false)}
                          title="คำนวณอัตโนมัติ"
                          className="cursor-pointer text-[#0284C7] hover:underline dark:text-sky-400"
                        >
                          <RotateCcw className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <input
                      id="div-net-thb"
                      type="number"
                      step="any"
                      min="0"
                      disabled={submitting}
                      value={netDivThbInput}
                      onChange={(e) => {
                        setIsNetDivManual(true);
                        setNetDivThbInput(e.target.value);
                      }}
                      placeholder="0.00"
                      className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <label
                        htmlFor="div-credit-thb"
                        className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        เครดิตภาษี (฿)
                      </label>
                      {isTaxCreditManual && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setIsTaxCreditManual(false)}
                          title="คำนวณอัตโนมัติ"
                          className="cursor-pointer text-[#0284C7] hover:underline dark:text-sky-400"
                        >
                          <RotateCcw className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <input
                      id="div-credit-thb"
                      type="number"
                      step="any"
                      min="0"
                      disabled={submitting}
                      value={taxCreditThbInput}
                      onChange={(e) => {
                        setIsTaxCreditManual(true);
                        setTaxCreditThbInput(e.target.value);
                      }}
                      placeholder="0.00"
                      className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>

                {/* Receive Bank Account (Thai Stocks Only -> Sync to My Ledger) */}
                {isThaiDividend && (
                  <div>
                    <label
                      htmlFor="div-receive-bank"
                      className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                    >
                      บัญชีรับเงินปันผล (ซิงก์เข้า My Ledger)
                    </label>
                    <select
                      id="div-receive-bank"
                      disabled={submitting}
                      value={divReceiveBank}
                      onChange={(e) => setDivReceiveBank(e.target.value)}
                      className="input-executive w-full px-3 py-2 text-sm md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      <option value="">ไม่ระบุ (ยังไม่ซิงก์เข้า My Ledger)</option>
                      {DIVIDEND_LEDGER_BANKS.map((bank) => (
                        <option key={bank} value={bank}>
                          {bank}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {DIVIDEND_BANK_HELP_TEXT}
                    </p>
                  </div>
                )}

                {/* Dividend Notes */}
                <div>
                  <label
                    htmlFor="div-notes"
                    className="mb-1.5 block text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300"
                  >
                    หมายเหตุ (Notes){' '}
                    <span className="font-normal text-slate-500 dark:text-slate-400">(ไม่บังคับ)</span>
                  </label>
                  <input
                    id="div-notes"
                    type="text"
                    maxLength={200}
                    disabled={submitting}
                    value={divNotes}
                    onChange={(e) => setDivNotes(e.target.value)}
                    placeholder="เช่น ปันผลงวดครึ่งปีหลัง / BOI"
                    className="input-executive w-full px-3 py-2 text-sm md:text-base dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                {/* Real-time Dividend Summary Box */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700/80 dark:bg-slate-800/80">
                  <p className="text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-300">
                    สรุปประมาณการเงินปันผลและเครดิตภาษี
                  </p>
                  <div className="mt-2.5 space-y-1.5 text-xs md:text-sm tabular-nums">
                    {dividendCurrency !== 'THB' && (
                      <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-2 dark:border-slate-700">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          ปันผลรับรวม (บาท)
                        </span>
                        <span className="font-display text-base md:text-lg font-bold text-slate-900 dark:text-slate-50">
                          {divPreview.grossThb !== null
                            ? formatThbAmount(divPreview.grossThb)
                            : '-'}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-slate-600 dark:text-slate-400">
                        ภาษีหัก ณ ที่จ่าย (บาท) ({whtPct || 0}%)
                      </span>
                      <span className="font-semibold text-[#F43F5E] dark:text-rose-400">
                        {parseInputNumber(whtThbInput) !== null
                          ? `-${formatThbAmount(parseInputNumber(whtThbInput))}`
                          : '-'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        เงินสดรับสุทธิ (บาท)
                      </span>
                      <span className="font-display text-base md:text-lg font-bold text-[#10B981] dark:text-emerald-400">
                        {parseInputNumber(netDivThbInput) !== null
                          ? formatThbAmount(parseInputNumber(netDivThbInput))
                          : '-'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-2 dark:border-slate-700">
                      <span className="text-slate-600 dark:text-slate-400">
                        เครดิตภาษีที่จะได้คืน (บาท)
                      </span>
                      <span className="font-display text-base md:text-lg font-bold text-[#0284C7] dark:text-sky-400">
                        {parseInputNumber(taxCreditThbInput) !== null
                          ? `+${formatThbAmount(parseInputNumber(taxCreditThbInput))}`
                          : '-'}
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Sticky Footer Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-4 py-3.5 sm:px-6">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="btn-pill-outline text-xs md:text-sm"
            >
              ปิดหน้าต่าง
            </button>
            <button
              type="submit"
              disabled={submitting || isBuySimulateOnly}
              className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs md:text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] ${
                isBuySimulateOnly
                  ? 'cursor-not-allowed border border-[var(--color-attention)]/40 bg-[var(--color-attention)]/15 text-[#9A6700] dark:text-[#F7B928]'
                  : 'cursor-pointer bg-[var(--brand-primary)] text-white hover:bg-[var(--brand-primary-deep)] disabled:cursor-not-allowed disabled:opacity-70'
              }`}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>กำลังบันทึกและคำนวณพอร์ตใหม่...</span>
                </>
              ) : isBuySimulateOnly ? (
                <>
                  <Calculator className="h-4 w-4" />
                  <span>โหมดจำลอง (ยังไม่บันทึกลงฐานข้อมูล)</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>
                    {mode === 'transaction'
                      ? 'บันทึก Transaction'
                      : 'บันทึกเงินปันผล'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
