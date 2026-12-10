import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownUp,
  CheckCircle2,
  Coins,
  History,
  Inbox,
  Loader2,
  Pencil,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatDateTH, formatNumber, toFiniteNumber } from '../lib/formatters';
import {
  extractYearFromDate,
  recalculateStockPortfolio,
} from '../utils/stockPortfolioApi';

function normalizeDateInput(raw) {
  if (!raw) return '';
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return str;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatThb(value) {
  const num = toFiniteNumber(value);
  if (num === null) return '-';
  const sign = num < 0 ? '-' : '';
  return `${sign}฿${formatNumber(Math.abs(num), 2)}`;
}

function formatSignedThb(value) {
  const num = toFiniteNumber(value);
  if (num === null) return '-';
  const sign = num > 0 ? '+' : num < 0 ? '-' : '';
  return `${sign}฿${formatNumber(Math.abs(num), 2)}`;
}

function formatQty(value) {
  const num = toFiniteNumber(value);
  if (num === null) return '-';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 6,
  }).format(num);
}

function formatPriceNum(value) {
  const num = toFiniteNumber(value);
  if (num === null) return '-';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(num);
}

function parseOptionalNumber(raw, { allowNegative = false } = {}) {
  if (raw === null || raw === undefined) return { valid: true, value: null };
  const trimmed = String(raw).trim().replace(/,/g, '');
  if (trimmed === '') return { valid: true, value: null };
  const num = Number(trimmed);
  if (!Number.isFinite(num) || (!allowNegative && num < 0)) {
    return { valid: false, value: null };
  }
  return { valid: true, value: num };
}

function normalizeTransactionRow(item, idx) {
  return {
    id: item?.id ?? null,
    _key: `tx-${item?.id ?? idx}-${item?.symbol ?? ''}-${item?.tx_date ?? ''}`,
    date: normalizeDateInput(item?.tx_date),
    symbol: String(item?.symbol ?? '').trim().toUpperCase(),
    type: String(item?.tx_type ?? 'BUY').trim().toUpperCase() === 'SELL' ? 'SELL' : 'BUY',
    quantity: toFiniteNumber(item?.quantity),
    price: toFiniteNumber(item?.price_local),
    fee: toFiniteNumber(item?.fee_local),
    fx_rate: toFiniteNumber(item?.fx_rate_thb),
    total_thb: toFiniteNumber(item?.net_amount_thb),
    realized_cg: toFiniteNumber(item?.realized_pnl_thb),
    notes: String(item?.note ?? '').trim(),
    source: item?.source ?? 'WEB',
  };
}

function normalizeDividendRow(item, idx) {
  const grossThb = toFiniteNumber(item?.gross_dividend_thb);
  const whtThb = toFiniteNumber(item?.wht_thb);
  const derivedWhtPct =
    grossThb !== null && grossThb > 0 && whtThb !== null
      ? Math.round((whtThb / grossThb) * 10000) / 100
      : 0;

  return {
    id: item?.id ?? null,
    _key: `div-${item?.id ?? idx}-${item?.symbol ?? ''}-${item?.payment_date ?? ''}`,
    date: normalizeDateInput(item?.payment_date),
    symbol: String(item?.symbol ?? '').trim().toUpperCase(),
    gross_thb: grossThb,
    wht_thb: whtThb,
    wht_percent: derivedWhtPct,
    net_thb: toFiniteNumber(item?.net_dividend_thb),
    corp_tax_percent: toFiniteNumber(item?.corp_tax_rate_pct),
    tax_credit_thb: toFiniteNumber(item?.tax_credit_thb),
    note: String(item?.note ?? '').trim(),
    source: item?.source ?? 'WEB',
  };
}

export function HistoryModal({
  isOpen,
  session = null,
  onClose,
  onDataChanged,
}) {
  const [activeTab, setActiveTab] = useState('transactions'); // 'transactions' | 'dividends'
  const [searchSymbol, setSearchSymbol] = useState('');
  const [transactions, setTransactions] = useState([]);
  const [dividends, setDividends] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [noticeMsg, setNoticeMsg] = useState(null);

  // Edit & Delete sub-dialog states
  const [editingTx, setEditingTx] = useState(null);
  const [txForm, setTxForm] = useState(null);
  const [editingDiv, setEditingDiv] = useState(null);
  const [divForm, setDivForm] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null); // { kind: 'transaction' | 'dividend', item }
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState(null);

  const fetchHistory = useCallback(async () => {
    if (!supabase) {
      setErrorMsg('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [txRes, divRes] = await Promise.all([
        supabase
          .from('stock_transactions')
          .select(
            'id, tx_date, symbol, tx_type, quantity, price_local, fee_local, fx_rate_thb, net_amount_thb, realized_pnl_thb, tx_year, note, source'
          )
          .order('tx_date', { ascending: false })
          .order('id', { ascending: false })
          .limit(200),
        supabase
          .from('stock_dividends')
          .select(
            'id, payment_date, symbol, gross_dividend_thb, wht_thb, net_dividend_thb, corp_tax_rate_pct, tax_credit_thb, tax_year, note, source'
          )
          .order('payment_date', { ascending: false })
          .order('id', { ascending: false })
          .limit(200),
      ]);

      if (txRes.error) throw txRes.error;
      if (divRes.error) throw divRes.error;

      const rawTx = Array.isArray(txRes.data) ? txRes.data : [];
      const rawDiv = Array.isArray(divRes.data) ? divRes.data : [];

      setTransactions(rawTx.map(normalizeTransactionRow));
      setDividends(rawDiv.map(normalizeDividendRow));
    } catch (err) {
      setErrorMsg(err?.message ?? 'ไม่สามารถโหลดประวัติรายการจาก Supabase ได้ในขณะนี้');
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch history whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setNoticeMsg(null);
    setActionError(null);
    setEditingTx(null);
    setTxForm(null);
    setEditingDiv(null);
    setDivForm(null);
    setDeleteTarget(null);
    fetchHistory();
  }, [isOpen, fetchHistory]);

  // Auto-hide inline notice after 4 seconds
  useEffect(() => {
    if (!noticeMsg) return undefined;
    const timer = setTimeout(() => setNoticeMsg(null), 4000);
    return () => clearTimeout(timer);
  }, [noticeMsg]);

  // Escape key & scroll lock
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape' || actionLoading) return;
      if (deleteTarget) {
        setDeleteTarget(null);
        setActionError(null);
      } else if (editingTx) {
        setEditingTx(null);
        setTxForm(null);
        setActionError(null);
      } else if (editingDiv) {
        setEditingDiv(null);
        setDivForm(null);
        setActionError(null);
      } else {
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
  }, [isOpen, actionLoading, deleteTarget, editingTx, editingDiv, onClose]);

  const filteredTransactions = useMemo(() => {
    const q = searchSymbol.trim().toLowerCase();
    if (!q) return transactions;
    return transactions.filter((item) =>
      String(item?.symbol ?? '').toLowerCase().includes(q)
    );
  }, [transactions, searchSymbol]);

  const filteredDividends = useMemo(() => {
    const q = searchSymbol.trim().toLowerCase();
    if (!q) return dividends;
    return dividends.filter((item) =>
      String(item?.symbol ?? '').toLowerCase().includes(q)
    );
  }, [dividends, searchSymbol]);

  const txPreviewTotalThb = useMemo(() => {
    if (!txForm) return null;
    const qty = parseOptionalNumber(txForm.quantity);
    const price = parseOptionalNumber(txForm.price);
    const fee = parseOptionalNumber(txForm.fee);
    const fx = parseOptionalNumber(txForm.fx_rate);
    if (!qty.valid || !price.valid || !fee.valid || !fx.valid) return null;
    if (qty.value === null || price.value === null) return null;
    const fxVal = fx.value !== null && fx.value > 0 ? fx.value : 1;
    const feeVal = fee.value ?? 0;
    const grossLocal = qty.value * price.value;
    const netLocal = txForm.type === 'SELL' ? grossLocal - feeVal : grossLocal + feeVal;
    return netLocal * fxVal;
  }, [txForm]);

  const divPreview = useMemo(() => {
    if (!divForm) return { whtThb: null, netThb: null, taxCreditThb: null };
    const gross = parseOptionalNumber(divForm.gross_thb);
    const whtPct = parseOptionalNumber(divForm.wht_percent);
    const corpPct = parseOptionalNumber(divForm.corp_tax_percent);
    if (!gross.valid || gross.value === null || !whtPct.valid || !corpPct.valid) {
      return { whtThb: null, netThb: null, taxCreditThb: null };
    }
    const whtVal = gross.value * ((whtPct.value ?? 0) / 100);
    const netVal = gross.value - whtVal;
    const corpVal = corpPct.value ?? 0;
    const creditVal =
      corpVal > 0 && corpVal < 100 ? (gross.value * corpVal) / (100 - corpVal) : 0;
    return { whtThb: whtVal, netThb: netVal, taxCreditThb: creditVal };
  }, [divForm]);

  if (!isOpen) return null;

  const openEditTransaction = (item) => {
    setActionError(null);
    setEditingTx(item);
    setTxForm({
      date: item.date || '',
      symbol: item.symbol || '',
      type: item.type || 'BUY',
      quantity: item.quantity !== null ? String(item.quantity) : '',
      price: item.price !== null ? String(item.price) : '',
      fee: item.fee !== null ? String(item.fee) : '0',
      fx_rate: item.fx_rate !== null ? String(item.fx_rate) : '1',
      net_amount_thb: item.total_thb !== null ? String(item.total_thb) : '',
      isNetManual: true,
      realized_cg: item.realized_cg !== null ? String(item.realized_cg) : '0',
      notes: item.notes || '',
    });
  };

  const openEditDividend = (item) => {
    setActionError(null);
    setEditingDiv(item);
    setDivForm({
      date: item.date || '',
      symbol: item.symbol || '',
      gross_thb: item.gross_thb !== null ? String(item.gross_thb) : '',
      wht_percent: item.wht_percent !== null ? String(item.wht_percent) : '0',
      wht_thb: item.wht_thb !== null ? String(item.wht_thb) : '0',
      isWhtManual: true,
      net_thb: item.net_thb !== null ? String(item.net_thb) : '',
      isNetManual: true,
      corp_tax_percent:
        item.corp_tax_percent !== null ? String(item.corp_tax_percent) : '0',
      tax_credit_thb: item.tax_credit_thb !== null ? String(item.tax_credit_thb) : '0',
      isCreditManual: true,
      note: item.note || '',
    });
  };

  const updateTxFormField = (patch) => {
    setTxForm((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      if (!next.isNetManual) {
        const qty = parseOptionalNumber(next.quantity);
        const price = parseOptionalNumber(next.price);
        const fee = parseOptionalNumber(next.fee);
        const fx = parseOptionalNumber(next.fx_rate);
        if (
          qty.valid &&
          qty.value !== null &&
          price.valid &&
          price.value !== null &&
          fee.valid &&
          fx.valid
        ) {
          const fxVal = fx.value !== null && fx.value > 0 ? fx.value : 1;
          const feeVal = fee.value ?? 0;
          const grossLocal = qty.value * price.value;
          const netLocal = next.type === 'SELL' ? grossLocal - feeVal : grossLocal + feeVal;
          next.net_amount_thb = String(Number((netLocal * fxVal).toFixed(2)));
        }
      }
      if (patch.type === 'BUY') {
        next.realized_cg = '0';
      }
      return next;
    });
  };

  const updateDivFormField = (patch) => {
    setDivForm((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      const gross = parseOptionalNumber(next.gross_thb);
      const whtPct = parseOptionalNumber(next.wht_percent);
      const corpPct = parseOptionalNumber(next.corp_tax_percent);

      if (gross.valid && gross.value !== null) {
        if (!next.isWhtManual && whtPct.valid) {
          const whtVal = Number((gross.value * ((whtPct.value ?? 0) / 100)).toFixed(2));
          next.wht_thb = String(whtVal);
        }
        const currentWht = parseOptionalNumber(next.wht_thb);
        if (!next.isNetManual && currentWht.valid && currentWht.value !== null) {
          next.net_thb = String(Number((gross.value - currentWht.value).toFixed(2)));
        }
        if (!next.isCreditManual && corpPct.valid) {
          const corpVal = corpPct.value ?? 0;
          const creditVal =
            corpVal > 0 && corpVal < 100
              ? Number(((gross.value * corpVal) / (100 - corpVal)).toFixed(2))
              : 0;
          next.tax_credit_thb = String(creditVal);
        }
      }
      return next;
    });
  };

  const handleSaveTransaction = async (e) => {
    e.preventDefault();
    if (!editingTx || !txForm || actionLoading) return;
    setActionError(null);

    if (!supabase) {
      setActionError('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      return;
    }

    const trimmedSymbol = String(txForm.symbol ?? '').trim().toUpperCase();
    if (!txForm.date) {
      setActionError('กรุณาระบุวันที่ทำรายการ');
      return;
    }
    if (!trimmedSymbol) {
      setActionError('กรุณาระบุชื่อหุ้น (Symbol)');
      return;
    }

    const qty = parseOptionalNumber(txForm.quantity);
    const price = parseOptionalNumber(txForm.price);
    const fee = parseOptionalNumber(txForm.fee);
    const fxRate = parseOptionalNumber(txForm.fx_rate);
    const netAmount = parseOptionalNumber(txForm.net_amount_thb);
    const realizedCg = parseOptionalNumber(txForm.realized_cg, { allowNegative: true });

    if (!qty.valid || qty.value === null || qty.value <= 0) {
      setActionError('กรุณากรอกจำนวนหุ้นให้ถูกต้อง (> 0)');
      return;
    }
    if (!price.valid || price.value === null) {
      setActionError('กรุณากรอกราคาต่อหุ้นให้ถูกต้อง');
      return;
    }
    if (!fee.valid) {
      setActionError('กรุณากรอกค่าธรรมเนียมให้ถูกต้อง');
      return;
    }
    if (!fxRate.valid || (fxRate.value !== null && fxRate.value <= 0)) {
      setActionError('กรุณากรอกอัตราแลกเปลี่ยน (FX Rate) ให้ถูกต้อง (> 0)');
      return;
    }
    if (!netAmount.valid) {
      setActionError('กรุณากรอกยอดสุทธิ (Net Amount THB) ให้ถูกต้อง');
      return;
    }
    if (!realizedCg.valid) {
      setActionError('กรุณากรอก Realized P&L เป็นตัวเลขที่ถูกต้อง');
      return;
    }

    const txTypeNormalized = txForm.type === 'SELL' ? 'SELL' : 'BUY';
    const fxVal = fxRate.value ?? 1;
    const feeVal = fee.value ?? 0;
    const fallbackNetThb =
      txTypeNormalized === 'SELL'
        ? (qty.value * price.value - feeVal) * fxVal
        : (qty.value * price.value + feeVal) * fxVal;
    const finalNetAmountThb =
      netAmount.value !== null
        ? Number(netAmount.value.toFixed(2))
        : Number(fallbackNetThb.toFixed(2));
    const finalRealizedPnl =
      txTypeNormalized === 'SELL' ? Number((realizedCg.value ?? 0).toFixed(2)) : 0;

    setActionLoading(true);
    try {
      const { error: updateErr } = await supabase
        .from('stock_transactions')
        .update({
          tx_date: txForm.date,
          symbol: trimmedSymbol,
          tx_type: txTypeNormalized,
          quantity: qty.value,
          price_local: price.value,
          fee_local: feeVal,
          fx_rate_thb: fxVal,
          net_amount_thb: finalNetAmountThb,
          realized_pnl_thb: finalRealizedPnl,
          tx_year: extractYearFromDate(txForm.date),
          note: String(txForm.notes ?? '').trim() || null,
          source: editingTx.source || 'WEB',
        })
        .eq('id', editingTx.id);

      if (updateErr) throw updateErr;

      await recalculateStockPortfolio();

      const msg = `แก้ไขรายการซื้อ-ขาย ${trimmedSymbol} และคำนวณพอร์ตใหม่เรียบร้อยแล้ว`;
      setEditingTx(null);
      setTxForm(null);
      setNoticeMsg(msg);
      await fetchHistory();
      onDataChanged?.(msg);
    } catch (err) {
      setActionError(err?.message ?? 'ไม่สามารถแก้ไขรายการซื้อ-ขายได้');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveDividend = async (e) => {
    e.preventDefault();
    if (!editingDiv || !divForm || actionLoading) return;
    setActionError(null);

    if (!supabase) {
      setActionError('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      return;
    }

    const trimmedSymbol = String(divForm.symbol ?? '').trim().toUpperCase();
    if (!divForm.date) {
      setActionError('กรุณาระบุวันที่รับเงินปันผล');
      return;
    }
    if (!trimmedSymbol) {
      setActionError('กรุณาระบุชื่อหุ้น (Symbol)');
      return;
    }

    const gross = parseOptionalNumber(divForm.gross_thb);
    const whtPct = parseOptionalNumber(divForm.wht_percent);
    const whtThb = parseOptionalNumber(divForm.wht_thb);
    const netThb = parseOptionalNumber(divForm.net_thb);
    const corpPct = parseOptionalNumber(divForm.corp_tax_percent);
    const taxCreditThb = parseOptionalNumber(divForm.tax_credit_thb);

    if (!gross.valid || gross.value === null || gross.value <= 0) {
      setActionError('กรุณากรอกยอดปันผลรวม (THB) ให้ถูกต้อง (> 0)');
      return;
    }
    if (!whtPct.valid || (whtPct.value !== null && whtPct.value > 100)) {
      setActionError('กรุณากรอก % ภาษีหัก ณ ที่จ่ายให้ถูกต้อง (0 - 100)');
      return;
    }
    if (!whtThb.valid || !netThb.valid || !taxCreditThb.valid) {
      setActionError('กรุณากรอกยอดภาษี/รับสุทธิ/เครดิตภาษีเป็นตัวเลขที่ถูกต้อง');
      return;
    }
    if (!corpPct.valid || (corpPct.value !== null && corpPct.value >= 100)) {
      setActionError('กรุณากรอก % ภาษีนิติบุคคล (เครดิตภาษี) ให้ถูกต้อง (0 - 99)');
      return;
    }

    const corpVal = corpPct.value ?? 0;
    const finalWht =
      whtThb.value !== null
        ? Number(whtThb.value.toFixed(2))
        : Number((gross.value * ((whtPct.value ?? 0) / 100)).toFixed(2));
    const finalNet =
      netThb.value !== null
        ? Number(netThb.value.toFixed(2))
        : Number((gross.value - finalWht).toFixed(2));
    const finalCredit =
      taxCreditThb.value !== null
        ? Number(taxCreditThb.value.toFixed(2))
        : corpVal > 0
          ? Number(((gross.value * corpVal) / (100 - corpVal)).toFixed(2))
          : 0;

    setActionLoading(true);
    try {
      const { error: updateErr } = await supabase
        .from('stock_dividends')
        .update({
          payment_date: divForm.date,
          symbol: trimmedSymbol,
          gross_dividend_thb: Number(gross.value.toFixed(2)),
          wht_thb: finalWht,
          net_dividend_thb: finalNet,
          corp_tax_rate_pct: corpVal,
          tax_credit_thb: finalCredit,
          tax_year: extractYearFromDate(divForm.date),
          note: String(divForm.note ?? '').trim() || null,
          source: editingDiv.source || 'WEB',
        })
        .eq('id', editingDiv.id);

      if (updateErr) throw updateErr;

      await recalculateStockPortfolio();

      const msg = `แก้ไขรายการเงินปันผล ${trimmedSymbol} และคำนวณพอร์ตใหม่เรียบร้อยแล้ว`;
      setEditingDiv(null);
      setDivForm(null);
      setNoticeMsg(msg);
      await fetchHistory();
      onDataChanged?.(msg);
    } catch (err) {
      setActionError(err?.message ?? 'ไม่สามารถแก้ไขรายการเงินปันผลได้');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || actionLoading) return;
    setActionError(null);

    if (!supabase) {
      setActionError('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      return;
    }

    const { kind, item } = deleteTarget;
    const tableName = kind === 'dividend' ? 'stock_dividends' : 'stock_transactions';

    setActionLoading(true);
    try {
      const { error: delErr } = await supabase.from(tableName).delete().eq('id', item.id);
      if (delErr) throw delErr;

      await recalculateStockPortfolio();

      const label = kind === 'dividend' ? 'รายการเงินปันผล' : 'รายการซื้อ-ขาย';
      const msg = `ลบ${label} ${item.symbol} และคำนวณพอร์ตใหม่เรียบร้อยแล้ว`;
      setDeleteTarget(null);
      setNoticeMsg(msg);
      await fetchHistory();
      onDataChanged?.(msg);
    } catch (err) {
      setActionError(err?.message ?? 'ไม่สามารถลบรายการได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setActionLoading(false);
    }
  };

  const hasSubOverlay = Boolean(editingTx || editingDiv || deleteTarget);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-modal-title"
      onClick={() => {
        if (!actionLoading && !hasSubOverlay) onClose?.();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2.5 backdrop-blur-xs sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-[#111827] dark:text-slate-50"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-4 dark:border-slate-800 dark:bg-[#111827] sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#BAE6FD] bg-[#E0F2FE] text-[#0284C7] dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-400">
              <History className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="history-modal-title"
                className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-lg"
              >
                ประวัติรายการซื้อ-ขาย &amp; เงินปันผล
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ตรวจสอบ แก้ไข หรือลบรายการย้อนหลัง (บันทึกตรง Supabase และคำนวณพอร์ตอัตโนมัติ)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || actionLoading}
              onClick={fetchHistory}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[#0284C7] hover:bg-[#F0F9FF] hover:text-[#0284C7] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-400 dark:hover:text-sky-300"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>รีเฟรช</span>
            </button>
            <button
              type="button"
              disabled={actionLoading}
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="cursor-pointer rounded p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-50"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Sub-Toolbar: Tabs + Search by Symbol */}
        <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div
            role="tablist"
            aria-label="ประเภทประวัติรายการ"
            className="inline-flex self-start rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900/70"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'transactions'}
              onClick={() => setActiveTab('transactions')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs md:text-sm font-semibold transition-colors tabular-nums ${
                activeTab === 'transactions'
                  ? 'bg-[#0284C7] text-white shadow-xs dark:bg-sky-500'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-50'
              }`}
            >
              <ArrowDownUp className="h-3.5 w-3.5" />
              <span>ซื้อ-ขาย (Transactions)</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none ${
                  activeTab === 'transactions'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                }`}
              >
                {filteredTransactions.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'dividends'}
              onClick={() => setActiveTab('dividends')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs md:text-sm font-semibold transition-colors tabular-nums ${
                activeTab === 'dividends'
                  ? 'bg-[#0284C7] text-white shadow-xs dark:bg-sky-500'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-50'
              }`}
            >
              <Coins className="h-3.5 w-3.5" />
              <span>เงินปันผล (Dividends)</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none ${
                  activeTab === 'dividends'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                }`}
              >
                {filteredDividends.length}
              </span>
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchSymbol}
              onChange={(e) => setSearchSymbol(e.target.value)}
              placeholder="กรองตามชื่อหุ้น (Symbol)..."
              aria-label="กรองประวัติตามชื่อหุ้น"
              className="input-executive w-full py-1.5 pl-8 pr-8 text-xs md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-400"
            />
            {searchSymbol && (
              <button
                type="button"
                onClick={() => setSearchSymbol('')}
                aria-label="ล้างคำค้นหา"
                className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Feedback Banners */}
        {(noticeMsg || errorMsg) && (
          <div className="space-y-2 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800 sm:px-6">
            {noticeMsg && (
              <div
                role="status"
                className="flex items-center justify-between gap-2 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2 text-xs font-semibold text-[#047857] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300"
              >
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {noticeMsg}
                </span>
                <button
                  type="button"
                  onClick={() => setNoticeMsg(null)}
                  className="cursor-pointer rounded p-0.5 hover:bg-emerald-200/50 dark:hover:bg-emerald-500/20"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            {errorMsg && (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2 text-xs font-semibold text-[#BE123C] dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
              >
                <span className="inline-flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {errorMsg}
                </span>
                <button
                  type="button"
                  onClick={fetchHistory}
                  className="cursor-pointer rounded border border-[#FECDD3] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#BE123C] hover:bg-[#FFF1F2] dark:border-rose-500/40 dark:bg-slate-800 dark:text-rose-300"
                >
                  ลองใหม่
                </button>
              </div>
            )}
          </div>
        )}

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto bg-white dark:bg-[#111827]">
          {loading ? (
            <div className="flex h-72 flex-col items-center justify-center gap-2.5 px-4 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#0284C7] dark:text-sky-400" />
              <p className="text-xs md:text-sm font-medium text-slate-600 dark:text-slate-400">
                กำลังโหลดประวัติรายการจาก Supabase...
              </p>
            </div>
          ) : activeTab === 'transactions' ? (
            filteredTransactions.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center px-6 text-center">
                <Inbox className="mb-2 h-7 w-7 text-slate-400 dark:text-slate-500" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  ไม่พบประวัติรายการซื้อ-ขาย
                </p>
                {searchSymbol && (
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    ไม่พบรายการที่ตรงกับ &quot;{searchSymbol}&quot;
                  </p>
                )}
              </div>
            ) : (
              <>
                {/* Mobile Transaction Cards */}
                <div className="block space-y-3 p-4 md:hidden">
                  {filteredTransactions.map((item) => {
                    const isSell = item.type === 'SELL';
                    const cgTone =
                      item.realized_cg === null || item.realized_cg === 0
                        ? 'text-slate-400 dark:text-slate-500'
                        : item.realized_cg > 0
                          ? 'text-[#10B981] dark:text-emerald-400'
                          : 'text-[#F43F5E] dark:text-rose-400';

                    return (
                      <article
                        key={item._key}
                        className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-700/80 dark:bg-slate-800/70"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-display text-sm font-bold text-slate-900 dark:text-slate-50">
                              {item.symbol || '-'}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                isSell
                                  ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C] dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400'
                                  : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400'
                              }`}
                            >
                              {item.type}
                            </span>
                          </div>
                          <span className="text-slate-500 tabular-nums dark:text-slate-400">
                            {item.date ? formatDateTH(item.date) : '-'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 border-t border-slate-200/80 pt-2 tabular-nums dark:border-slate-700/80">
                          <div>
                            <span className="block text-slate-500 dark:text-slate-400">
                              จำนวน × ราคา
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-slate-50">
                              {formatQty(item.quantity)} × {formatPriceNum(item.price)}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="block text-slate-500 dark:text-slate-400">
                              ยอดรวม (THB)
                            </span>
                            <span className="font-bold text-slate-900 dark:text-slate-50">
                              {formatThb(item.total_thb)}
                            </span>
                          </div>
                          <div>
                            <span className="block text-slate-500 dark:text-slate-400">
                              ค่าธรรมเนียม / เรต
                            </span>
                            <span className="text-slate-700 dark:text-slate-300">
                              {formatPriceNum(item.fee)} / {formatPriceNum(item.fx_rate)}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="block text-slate-500 dark:text-slate-400">
                              Realized CG
                            </span>
                            <span className={`font-semibold ${cgTone}`}>
                              {item.realized_cg !== null && item.realized_cg !== 0
                                ? formatSignedThb(item.realized_cg)
                                : '-'}
                            </span>
                          </div>
                        </div>

                        {item.notes && (
                          <p className="border-t border-slate-200/80 pt-2 text-slate-600 dark:border-slate-700/80 dark:text-slate-300">
                            หมายเหตุ: {item.notes}
                          </p>
                        )}

                        <div className="flex items-center justify-end gap-2 border-t border-slate-200/80 pt-2 dark:border-slate-700/80">
                          <button
                            type="button"
                            onClick={() => openEditTransaction(item)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-[#0284C7] hover:text-[#0284C7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-400 dark:hover:text-sky-300"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>แก้ไข</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActionError(null);
                              setDeleteTarget({ kind: 'transaction', item });
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#FECDD3] bg-[#FFF1F2] px-2.5 py-1 text-xs font-semibold text-[#BE123C] hover:bg-[#F43F5E] hover:text-white dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400 dark:hover:bg-rose-500 dark:hover:text-white"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>ลบ</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {/* Desktop Transactions Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[1040px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-[0.03em] text-slate-600 dark:border-slate-800 dark:bg-slate-800/90 dark:text-slate-300">
                        <th className="px-4 py-3">วันที่</th>
                        <th className="px-3 py-3">หุ้น</th>
                        <th className="px-3 py-3">ประเภท</th>
                        <th className="px-3 py-3 text-right">จำนวน</th>
                        <th className="px-3 py-3 text-right">ราคา</th>
                        <th className="px-3 py-3 text-right">ค่าธรรมเนียม</th>
                        <th className="px-3 py-3 text-right">เรต (FX)</th>
                        <th className="px-3 py-3 text-right">ยอดรวมบาท</th>
                        <th className="px-3 py-3 text-right">Realized CG</th>
                        <th className="px-3 py-3">หมายเหตุ</th>
                        <th className="px-4 py-3 text-right">จัดการ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs lg:text-sm dark:divide-slate-800">
                      {filteredTransactions.map((item) => {
                        const isSell = item.type === 'SELL';
                        const cgTone =
                          item.realized_cg === null || item.realized_cg === 0
                            ? 'text-slate-400 dark:text-slate-500'
                            : item.realized_cg > 0
                              ? 'text-[#10B981] dark:text-emerald-400'
                              : 'text-[#F43F5E] dark:text-rose-400';

                        return (
                          <tr
                            key={item._key}
                            className="bg-white transition-colors hover:bg-slate-50 dark:bg-[#111827] dark:hover:bg-slate-800/60"
                          >
                            <td className="whitespace-nowrap px-4 py-3 text-slate-600 tabular-nums dark:text-slate-300">
                              {item.date ? formatDateTH(item.date) : '-'}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 font-display font-bold text-slate-900 dark:text-slate-50">
                              {item.symbol || '-'}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3">
                              <span
                                className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                  isSell
                                    ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C] dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400'
                                    : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400'
                                }`}
                              >
                                {item.type}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-right font-medium text-slate-900 tabular-nums dark:text-slate-100">
                              {formatQty(item.quantity)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-right text-slate-700 tabular-nums dark:text-slate-200">
                              {formatPriceNum(item.price)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-right text-slate-600 tabular-nums dark:text-slate-300">
                              {formatPriceNum(item.fee)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-right text-slate-600 tabular-nums dark:text-slate-300">
                              {formatPriceNum(item.fx_rate)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-right font-bold text-slate-900 tabular-nums dark:text-slate-50">
                              {formatThb(item.total_thb)}
                            </td>
                            <td
                              className={`whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums ${cgTone}`}
                            >
                              {item.realized_cg !== null && item.realized_cg !== 0
                                ? formatSignedThb(item.realized_cg)
                                : '-'}
                            </td>
                            <td
                              title={item.notes || undefined}
                              className="max-w-[160px] truncate px-3 py-3 text-xs text-slate-600 dark:text-slate-400"
                            >
                              {item.notes || '-'}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditTransaction(item)}
                                  title="แก้ไขรายการ"
                                  aria-label={`แก้ไขรายการ ${item.symbol}`}
                                  className="inline-flex cursor-pointer items-center justify-center rounded border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:border-[#0284C7] hover:bg-[#F0F9FF] hover:text-[#0284C7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-400 dark:hover:bg-sky-500/20 dark:hover:text-sky-300"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActionError(null);
                                    setDeleteTarget({ kind: 'transaction', item });
                                  }}
                                  title="ลบรายการ"
                                  aria-label={`ลบรายการ ${item.symbol}`}
                                  className="inline-flex cursor-pointer items-center justify-center rounded border border-[#FECDD3] bg-[#FFF1F2] p-1.5 text-[#BE123C] transition-colors hover:border-[#F43F5E] hover:bg-[#F43F5E] hover:text-white dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400 dark:hover:bg-rose-500 dark:hover:text-white"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )
          ) : filteredDividends.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center px-6 text-center">
              <Inbox className="mb-2 h-7 w-7 text-slate-400 dark:text-slate-500" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                ไม่พบประวัติรายการเงินปันผล
              </p>
              {searchSymbol && (
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  ไม่พบรายการที่ตรงกับ &quot;{searchSymbol}&quot;
                </p>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Dividend Cards */}
              <div className="block space-y-3 p-4 md:hidden">
                {filteredDividends.map((item) => (
                  <article
                    key={item._key}
                    className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-700/80 dark:bg-slate-800/70"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-slate-900 dark:text-slate-50">
                        {item.symbol || '-'}
                      </span>
                      <span className="text-slate-500 tabular-nums dark:text-slate-400">
                        {item.date ? formatDateTH(item.date) : '-'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 border-t border-slate-200/80 pt-2 tabular-nums dark:border-slate-700/80">
                      <div>
                        <span className="block text-slate-500 dark:text-slate-400">
                          ปันผลรวม
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-50">
                          {formatThb(item.gross_thb)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-slate-500 dark:text-slate-400">
                          รับสุทธิ
                        </span>
                        <span className="font-bold text-[#10B981] dark:text-emerald-400">
                          {formatThb(item.net_thb)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-slate-500 dark:text-slate-400">
                          ภาษีหัก ณ ที่จ่าย
                        </span>
                        <span className="text-slate-700 dark:text-slate-300">
                          {formatThb(item.wht_thb)}
                          {item.wht_percent !== null
                            ? ` (${formatNumber(item.wht_percent, 2)}%)`
                            : ''}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-slate-500 dark:text-slate-400">
                          เครดิตภาษี
                        </span>
                        <span className="font-semibold text-[#0284C7] dark:text-sky-400">
                          {formatThb(item.tax_credit_thb)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 border-t border-slate-200/80 pt-2 dark:border-slate-700/80">
                      <button
                        type="button"
                        onClick={() => openEditDividend(item)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-[#0284C7] hover:text-[#0284C7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-400 dark:hover:text-sky-300"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>แก้ไข</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActionError(null);
                          setDeleteTarget({ kind: 'dividend', item });
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#FECDD3] bg-[#FFF1F2] px-2.5 py-1 text-xs font-semibold text-[#BE123C] hover:bg-[#F43F5E] hover:text-white dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400 dark:hover:bg-rose-500 dark:hover:text-white"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>ลบ</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {/* Desktop Dividends Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[760px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-[0.03em] text-slate-600 dark:border-slate-800 dark:bg-slate-800/90 dark:text-slate-300">
                      <th className="px-4 py-3">วันที่</th>
                      <th className="px-3 py-3">หุ้น</th>
                      <th className="px-3 py-3 text-right">ปันผลรวม</th>
                      <th className="px-3 py-3 text-right">ภาษีหัก ณ ที่จ่าย</th>
                      <th className="px-3 py-3 text-right">รับสุทธิ</th>
                      <th className="px-3 py-3 text-right">เครดิตภาษี</th>
                      <th className="px-4 py-3 text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs lg:text-sm dark:divide-slate-800">
                    {filteredDividends.map((item) => (
                      <tr
                        key={item._key}
                        className="bg-white transition-colors hover:bg-slate-50 dark:bg-[#111827] dark:hover:bg-slate-800/60"
                      >
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600 tabular-nums dark:text-slate-300">
                          {item.date ? formatDateTH(item.date) : '-'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-display font-bold text-slate-900 dark:text-slate-50">
                          {item.symbol || '-'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-medium text-slate-900 tabular-nums dark:text-slate-100">
                          {formatThb(item.gross_thb)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right text-slate-600 tabular-nums dark:text-slate-300">
                          <span>{formatThb(item.wht_thb)}</span>
                          {item.wht_percent !== null && (
                            <span className="ml-1 text-xs text-slate-400 dark:text-slate-500">
                              ({formatNumber(item.wht_percent, 2)}%)
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-bold text-[#10B981] tabular-nums dark:text-emerald-400">
                          {formatThb(item.net_thb)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-[#0284C7] tabular-nums dark:text-sky-400">
                          {formatThb(item.tax_credit_thb)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditDividend(item)}
                              title="แก้ไขรายการปันผล"
                              aria-label={`แก้ไขรายการปันผล ${item.symbol}`}
                              className="inline-flex cursor-pointer items-center justify-center rounded border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:border-[#0284C7] hover:bg-[#F0F9FF] hover:text-[#0284C7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-400 dark:hover:bg-sky-500/20 dark:hover:text-sky-300"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActionError(null);
                                setDeleteTarget({ kind: 'dividend', item });
                              }}
                              title="ลบรายการปันผล"
                              aria-label={`ลบรายการปันผล ${item.symbol}`}
                              className="inline-flex cursor-pointer items-center justify-center rounded border border-[#FECDD3] bg-[#FFF1F2] p-1.5 text-[#BE123C] transition-colors hover:border-[#F43F5E] hover:bg-[#F43F5E] hover:text-white dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400 dark:hover:bg-rose-500 dark:hover:text-white"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Sub-Modal: Edit Transaction */}
        {editingTx && txForm && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-tx-title"
            className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-[2px]"
          >
            <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0F172A]">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <h3
                  id="edit-tx-title"
                  className="font-display text-sm md:text-base font-bold text-slate-900 dark:text-slate-50"
                >
                  แก้ไขรายการซื้อ-ขาย ({editingTx.symbol})
                </h3>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => {
                    setEditingTx(null);
                    setTxForm(null);
                    setActionError(null);
                  }}
                  aria-label="ปิดฟอร์มแก้ไข"
                  className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveTransaction} className="flex flex-1 flex-col overflow-hidden">
                <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4 text-xs">
                  {actionError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-3 py-2 text-[#BE123C] dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{actionError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                        วันที่
                      </label>
                      <input
                        type="date"
                        required
                        disabled={actionLoading}
                        value={txForm.date}
                        onChange={(e) => setTxForm((p) => ({ ...p, date: e.target.value }))}
                        className="input-executive w-full px-2.5 py-2 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                        Symbol
                      </label>
                      <input
                        type="text"
                        required
                        disabled={actionLoading}
                        value={txForm.symbol}
                        onChange={(e) =>
                          setTxForm((p) => ({ ...p, symbol: e.target.value.toUpperCase() }))
                        }
                        className="input-executive w-full px-2.5 py-2 text-xs font-semibold uppercase dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                        ประเภท
                      </label>
                      <select
                        disabled={actionLoading}
                        value={txForm.type}
                        onChange={(e) => updateTxFormField({ type: e.target.value })}
                        className="input-executive w-full px-2.5 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        <option value="BUY">BUY</option>
                        <option value="SELL">SELL</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                        จำนวนหุ้น (Quantity)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        required
                        disabled={actionLoading}
                        value={txForm.quantity}
                        onChange={(e) => updateTxFormField({ quantity: e.target.value })}
                        className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                        ราคาต่อหุ้น (Price)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        required
                        disabled={actionLoading}
                        value={txForm.price}
                        onChange={(e) => updateTxFormField({ price: e.target.value })}
                        className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                        ค่าธรรมเนียม (Fee)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        disabled={actionLoading}
                        value={txForm.fee}
                        onChange={(e) => updateTxFormField({ fee: e.target.value })}
                        className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                        เรต (FX Rate)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        disabled={actionLoading}
                        value={txForm.fx_rate}
                        onChange={(e) => updateTxFormField({ fx_rate: e.target.value })}
                        className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                        Realized P&amp;L (฿)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        disabled={actionLoading || txForm.type === 'BUY'}
                        value={txForm.realized_cg}
                        onChange={(e) =>
                          setTxForm((p) => ({ ...p, realized_cg: e.target.value }))
                        }
                        className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label className="font-semibold text-slate-700 dark:text-slate-200">
                        ยอดสุทธิ (Net Amount THB)
                      </label>
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => updateTxFormField({ isNetManual: false })}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#0284C7] hover:underline dark:text-sky-400"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>คำนวณอัตโนมัติ</span>
                      </button>
                    </div>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      required
                      disabled={actionLoading}
                      value={txForm.net_amount_thb}
                      onChange={(e) =>
                        setTxForm((p) => ({
                          ...p,
                          isNetManual: true,
                          net_amount_thb: e.target.value,
                        }))
                      }
                      className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                      หมายเหตุ (Notes)
                    </label>
                    <input
                      type="text"
                      disabled={actionLoading}
                      value={txForm.notes}
                      onChange={(e) => setTxForm((p) => ({ ...p, notes: e.target.value }))}
                      placeholder="หมายเหตุเพิ่มเติม (ถ้ามี)"
                      className="input-executive w-full px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-2.5 tabular-nums dark:border-sky-500/35 dark:bg-sky-500/10">
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      ประมาณการยอดรวม (THB)
                    </span>
                    <span className="font-display text-sm font-bold text-slate-900 dark:text-slate-50">
                      {formatThb(txPreviewTotalThb)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/70">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => {
                      setEditingTx(null);
                      setTxForm(null);
                      setActionError(null);
                    }}
                    className="cursor-pointer rounded border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#0284C7] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0369A1] disabled:opacity-60 dark:bg-sky-500 dark:hover:bg-sky-400"
                  >
                    {actionLoading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>กำลังบันทึก...</span>
                      </>
                    ) : (
                      <>
                        <Save className="h-3.5 w-3.5" />
                        <span>บันทึกการแก้ไข</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Sub-Modal: Edit Dividend */}
        {editingDiv && divForm && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-div-title"
            className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-[2px]"
          >
            <div className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0F172A]">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <h3
                  id="edit-div-title"
                  className="font-display text-sm md:text-base font-bold text-slate-900 dark:text-slate-50"
                >
                  แก้ไขรายการเงินปันผล ({editingDiv.symbol})
                </h3>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => {
                    setEditingDiv(null);
                    setDivForm(null);
                    setActionError(null);
                  }}
                  aria-label="ปิดฟอร์มแก้ไข"
                  className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveDividend} className="flex flex-1 flex-col overflow-hidden">
                <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4 text-xs">
                  {actionError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-3 py-2 text-[#BE123C] dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{actionError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                        วันที่
                      </label>
                      <input
                        type="date"
                        required
                        disabled={actionLoading}
                        value={divForm.date}
                        onChange={(e) => setDivForm((p) => ({ ...p, date: e.target.value }))}
                        className="input-executive w-full px-2.5 py-2 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                        Symbol
                      </label>
                      <input
                        type="text"
                        required
                        disabled={actionLoading}
                        value={divForm.symbol}
                        onChange={(e) =>
                          setDivForm((p) => ({ ...p, symbol: e.target.value.toUpperCase() }))
                        }
                        className="input-executive w-full px-2.5 py-2 text-xs font-semibold uppercase dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                      ปันผลรวมก่อนหักภาษี (Gross THB)
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      required
                      disabled={actionLoading}
                      value={divForm.gross_thb}
                      onChange={(e) =>
                        updateDivFormField({
                          gross_thb: e.target.value,
                          isWhtManual: false,
                          isNetManual: false,
                          isCreditManual: false,
                        })
                      }
                      className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                        ภาษีหัก ณ ที่จ่าย (%)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        max="100"
                        disabled={actionLoading}
                        value={divForm.wht_percent}
                        onChange={(e) =>
                          updateDivFormField({
                            wht_percent: e.target.value,
                            isWhtManual: false,
                            isNetManual: false,
                          })
                        }
                        className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                        อัตราภาษีนิติบุคคล (%)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        max="99"
                        disabled={actionLoading}
                        value={divForm.corp_tax_percent}
                        onChange={(e) =>
                          updateDivFormField({
                            corp_tax_percent: e.target.value,
                            isCreditManual: false,
                          })
                        }
                        className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                        ภาษีหัก (฿)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        disabled={actionLoading}
                        value={divForm.wht_thb}
                        onChange={(e) =>
                          updateDivFormField({
                            wht_thb: e.target.value,
                            isWhtManual: true,
                            isNetManual: false,
                          })
                        }
                        className="input-executive w-full px-2 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                        รับสุทธิ (฿)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        disabled={actionLoading}
                        value={divForm.net_thb}
                        onChange={(e) =>
                          setDivForm((p) => ({
                            ...p,
                            net_thb: e.target.value,
                            isNetManual: true,
                          }))
                        }
                        className="input-executive w-full px-2 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                        เครดิตภาษี (฿)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        disabled={actionLoading}
                        value={divForm.tax_credit_thb}
                        onChange={(e) =>
                          setDivForm((p) => ({
                            ...p,
                            tax_credit_thb: e.target.value,
                            isCreditManual: true,
                          }))
                        }
                        className="input-executive w-full px-2 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                      หมายเหตุ (Note)
                    </label>
                    <input
                      type="text"
                      disabled={actionLoading}
                      value={divForm.note ?? ''}
                      onChange={(e) => setDivForm((p) => ({ ...p, note: e.target.value }))}
                      placeholder="หมายเหตุเพิ่มเติม (ถ้ามี)"
                      className="input-executive w-full px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div className="space-y-1.5 rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-2.5 tabular-nums dark:border-sky-500/35 dark:bg-sky-500/10">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-300">ภาษีหัก ณ ที่จ่าย</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {formatThb(parseOptionalNumber(divForm.wht_thb).value ?? divPreview.whtThb)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-300">รับสุทธิ (Net THB)</span>
                      <span className="font-bold text-[#10B981] dark:text-emerald-400">
                        {formatThb(parseOptionalNumber(divForm.net_thb).value ?? divPreview.netThb)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-300">เครดิตภาษี</span>
                      <span className="font-semibold text-[#0284C7] dark:text-sky-400">
                        {formatThb(
                          parseOptionalNumber(divForm.tax_credit_thb).value ??
                            divPreview.taxCreditThb
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/70">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => {
                      setEditingDiv(null);
                      setDivForm(null);
                      setActionError(null);
                    }}
                    className="cursor-pointer rounded border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#0284C7] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0369A1] disabled:opacity-60 dark:bg-sky-500 dark:hover:bg-sky-400"
                  >
                    {actionLoading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>กำลังบันทึก...</span>
                      </>
                    ) : (
                      <>
                        <Save className="h-3.5 w-3.5" />
                        <span>บันทึกการแก้ไข</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Sub-Modal: Delete Confirmation */}
        {deleteTarget && (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-history-confirm-title"
            className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]"
          >
            <div className="w-full max-w-sm rounded-xl border border-[#FECDD3] bg-white p-5 shadow-2xl dark:border-rose-500/40 dark:bg-[#0F172A]">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#FECDD3] bg-[#FFF1F2] text-[#E11D48] dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-400">
                  <AlertTriangle className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <h3
                    id="delete-history-confirm-title"
                    className="font-display text-sm md:text-base font-bold text-slate-900 dark:text-slate-50"
                  >
                    ยืนยันการลบรายการ
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    ต้องการลบ
                    {deleteTarget.kind === 'dividend' ? 'รายการเงินปันผล' : 'รายการซื้อ-ขาย'}{' '}
                    <strong className="font-semibold text-slate-900 dark:text-slate-100">
                      {deleteTarget.item.symbol}
                    </strong>{' '}
                    วันที่{' '}
                    <strong className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {deleteTarget.item.date ? formatDateTH(deleteTarget.item.date) : '-'}
                    </strong>{' '}
                    ใช่หรือไม่?
                  </p>
                </div>
              </div>

              {actionError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-3 py-2 text-xs text-[#BE123C] dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}

              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => {
                    setDeleteTarget(null);
                    setActionError(null);
                  }}
                  className="cursor-pointer rounded border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={handleConfirmDelete}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#E11D48] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#BE123C] disabled:opacity-60 dark:bg-rose-600 dark:hover:bg-rose-500"
                >
                  {actionLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>กำลังลบ...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>ยืนยันลบรายการ</span>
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
