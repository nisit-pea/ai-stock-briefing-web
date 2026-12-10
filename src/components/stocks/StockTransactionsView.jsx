import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownUp,
  CheckCircle2,
  Inbox,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { formatDateTH, formatNumber, toFiniteNumber } from '../../lib/formatters';
import { formatSignedThbAmount, formatThbAmount } from '../../utils/portfolioCalculations';
import {
  extractYearFromDate,
  recalculateStockPortfolio,
} from '../../utils/stockPortfolioApi';

const PAGE_SIZE = 1000;
const MAX_PAGES = 10;

function formatQty(value) {
  const num = toFiniteNumber(value);
  if (num === null) return '-';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 6,
  }).format(num);
}

function formatLocalNum(value) {
  const num = toFiniteNumber(value);
  if (num === null) return '-';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(num);
}

function parseOptionalNum(raw, { allowNegative = false } = {}) {
  if (raw === null || raw === undefined) return { valid: true, value: null };
  const trimmed = String(raw).trim().replace(/,/g, '');
  if (trimmed === '') return { valid: true, value: null };
  const num = Number(trimmed);
  if (!Number.isFinite(num) || (!allowNegative && num < 0)) {
    return { valid: false, value: null };
  }
  return { valid: true, value: num };
}

function normalizeRow(row) {
  const txDate = String(row?.tx_date ?? '').slice(0, 10);
  const yearNum = Number(row?.tx_year);
  const resolvedYear =
    Number.isFinite(yearNum) && yearNum >= 1900 ? yearNum : extractYearFromDate(txDate);
  return {
    id: row?.id,
    tx_date: txDate,
    symbol: String(row?.symbol ?? '').trim().toUpperCase(),
    tx_type: String(row?.tx_type ?? 'BUY').trim().toUpperCase() === 'SELL' ? 'SELL' : 'BUY',
    quantity: toFiniteNumber(row?.quantity) ?? 0,
    price_local: toFiniteNumber(row?.price_local) ?? 0,
    fee_local: toFiniteNumber(row?.fee_local) ?? 0,
    fx_rate_thb: toFiniteNumber(row?.fx_rate_thb) ?? 1,
    net_amount_thb: toFiniteNumber(row?.net_amount_thb) ?? 0,
    realized_pnl_thb: toFiniteNumber(row?.realized_pnl_thb) ?? 0,
    tx_year: resolvedYear,
    note: String(row?.note ?? '').trim(),
    source: row?.source ?? 'WEB',
  };
}

export function StockTransactionsView({
  stocks = [],
  refreshSignal = 0,
  onOpenAddTransaction,
  onPortfolioMutated,
}) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);

  // Filters
  const [selectedYear, setSelectedYear] = useState('ALL');
  const [selectedSymbol, setSelectedSymbol] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [selectedType, setSelectedType] = useState('ALL'); // 'ALL' | 'BUY' | 'SELL'

  // Edit & Delete modal states
  const [editingRow, setEditingRow] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState(null);

  const stockBySymbol = useMemo(() => {
    const map = new Map();
    for (const s of Array.isArray(stocks) ? stocks : []) {
      const sym = String(s?.symbol ?? '').trim().toUpperCase();
      if (sym) map.set(sym, s);
    }
    return map;
  }, [stocks]);

  const fetchTransactions = useCallback(async () => {
    if (!supabase) {
      setErrorMsg('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const allRows = [];
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const from = page * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;
        const { data, error } = await supabase
          .from('stock_transactions')
          .select(
            'id, tx_date, symbol, tx_type, quantity, price_local, fee_local, fx_rate_thb, net_amount_thb, realized_pnl_thb, tx_year, note, source'
          )
          .order('tx_date', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to);

        if (error) throw error;
        const batch = Array.isArray(data) ? data : [];
        allRows.push(...batch);
        if (batch.length < PAGE_SIZE) break;
      }

      setRows(allRows.map(normalizeRow));
    } catch (err) {
      setErrorMsg(err?.message ?? 'ไม่สามารถโหลดรายการซื้อ-ขายหุ้นได้');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions, refreshSignal]);

  useEffect(() => {
    if (!toastMsg) return undefined;
    const timer = setTimeout(() => setToastMsg(null), 4500);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  useEffect(() => {
    if (!editingRow && !deleteTarget) return undefined;
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape' || actionLoading) return;
      if (deleteTarget) {
        setDeleteTarget(null);
        setActionError(null);
      } else if (editingRow) {
        setEditingRow(null);
        setEditForm(null);
        setActionError(null);
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [editingRow, deleteTarget, actionLoading]);

  const availableYears = useMemo(() => {
    const yearSet = new Set();
    for (const r of rows) {
      if (r.tx_year) yearSet.add(r.tx_year);
    }
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [rows]);

  const availableSymbols = useMemo(() => {
    const symSet = new Set();
    for (const r of rows) {
      if (r.symbol) symSet.add(r.symbol);
    }
    return Array.from(symSet).sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const allWatchlistSymbols = useMemo(() => {
    const symSet = new Set(availableSymbols);
    for (const sym of stockBySymbol.keys()) {
      symSet.add(sym);
    }
    return Array.from(symSet).sort((a, b) => a.localeCompare(b));
  }, [availableSymbols, stockBySymbol]);

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return rows.filter((r) => {
      if (selectedYear !== 'ALL' && String(r.tx_year) !== String(selectedYear)) return false;
      if (selectedSymbol !== 'ALL' && r.symbol !== selectedSymbol) return false;
      if (selectedType !== 'ALL' && r.tx_type !== selectedType) return false;
      if (q) {
        const symMatch = r.symbol.toLowerCase().includes(q);
        const noteMatch = r.note.toLowerCase().includes(q);
        if (!symMatch && !noteMatch) return false;
      }
      return true;
    });
  }, [rows, selectedYear, selectedSymbol, selectedType, searchText]);

  const summary = useMemo(() => {
    let buyCount = 0;
    let sellCount = 0;
    let totalBuyThb = 0;
    let totalSellThb = 0;
    let totalRealizedPnlThb = 0;

    for (const r of filteredRows) {
      if (r.tx_type === 'BUY') {
        buyCount += 1;
        totalBuyThb += r.net_amount_thb;
      } else {
        sellCount += 1;
        totalSellThb += r.net_amount_thb;
        totalRealizedPnlThb += r.realized_pnl_thb;
      }
    }

    return {
      totalCount: filteredRows.length,
      buyCount,
      sellCount,
      totalBuyThb,
      totalSellThb,
      totalRealizedPnlThb,
    };
  }, [filteredRows]);

  const hasActiveFilters =
    selectedYear !== 'ALL' ||
    selectedSymbol !== 'ALL' ||
    selectedType !== 'ALL' ||
    searchText.trim() !== '';

  const openEditModal = (item) => {
    setActionError(null);
    setEditingRow(item);
    setEditForm({
      tx_date: item.tx_date || '',
      symbol: item.symbol || '',
      tx_type: item.tx_type || 'BUY',
      quantity: String(item.quantity ?? ''),
      price_local: String(item.price_local ?? ''),
      fee_local: String(item.fee_local ?? 0),
      fx_rate_thb: String(item.fx_rate_thb ?? 1),
      net_amount_thb: String(item.net_amount_thb ?? ''),
      isNetManual: true,
      realized_pnl_thb: String(item.realized_pnl_thb ?? 0),
      isRealizedManual: true,
      note: item.note || '',
    });
  };

  const updateEditField = (patch) => {
    setEditForm((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      const qty = parseOptionalNum(next.quantity);
      const price = parseOptionalNum(next.price_local);
      const fee = parseOptionalNum(next.fee_local);
      const fx = parseOptionalNum(next.fx_rate_thb);

      if (
        !next.isNetManual &&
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
        const netLocal = next.tx_type === 'SELL' ? grossLocal - feeVal : grossLocal + feeVal;
        next.net_amount_thb = String(Number((netLocal * fxVal).toFixed(2)));
      }

      if (next.tx_type === 'BUY') {
        next.realized_pnl_thb = '0';
        next.isRealizedManual = false;
      } else if (!next.isRealizedManual) {
        const netNum = parseOptionalNum(next.net_amount_thb);
        const symStock = stockBySymbol.get(String(next.symbol ?? '').trim().toUpperCase());
        const avgCost = toFiniteNumber(symStock?.avg_cost);
        if (
          netNum.valid &&
          netNum.value !== null &&
          qty.valid &&
          qty.value !== null &&
          qty.value > 0 &&
          avgCost !== null &&
          avgCost >= 0
        ) {
          next.realized_pnl_thb = String(Number((netNum.value - qty.value * avgCost).toFixed(2)));
        }
      }

      return next;
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingRow || !editForm || actionLoading) return;
    setActionError(null);

    if (!supabase) {
      setActionError('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      return;
    }

    const trimmedSymbol = String(editForm.symbol ?? '').trim().toUpperCase();
    if (!editForm.tx_date) {
      setActionError('กรุณาระบุวันที่ทำรายการ');
      return;
    }
    if (!trimmedSymbol) {
      setActionError('กรุณาระบุชื่อหุ้น (Symbol)');
      return;
    }

    const qty = parseOptionalNum(editForm.quantity);
    const price = parseOptionalNum(editForm.price_local);
    const fee = parseOptionalNum(editForm.fee_local);
    const fx = parseOptionalNum(editForm.fx_rate_thb);
    const netThb = parseOptionalNum(editForm.net_amount_thb);
    const realized = parseOptionalNum(editForm.realized_pnl_thb, { allowNegative: true });

    if (!qty.valid || qty.value === null || qty.value <= 0) {
      setActionError('กรุณากรอกจำนวนหุ้นให้มากกว่า 0');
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
    if (!fx.valid || (fx.value !== null && fx.value <= 0)) {
      setActionError('กรุณากรอก FX Rate ให้มากกว่า 0');
      return;
    }
    if (!netThb.valid) {
      setActionError('กรุณากรอกยอดสุทธิ (THB) ให้ถูกต้อง');
      return;
    }
    if (!realized.valid) {
      setActionError('กรุณากรอก Realized P&L (THB) เป็นตัวเลขที่ถูกต้อง');
      return;
    }

    const txType = editForm.tx_type === 'SELL' ? 'SELL' : 'BUY';
    const fxVal = fx.value ?? 1;
    const feeVal = fee.value ?? 0;
    const computedNet =
      txType === 'SELL'
        ? (qty.value * price.value - feeVal) * fxVal
        : (qty.value * price.value + feeVal) * fxVal;
    const finalNetThb =
      netThb.value !== null ? Number(netThb.value.toFixed(2)) : Number(computedNet.toFixed(2));
    const finalRealized =
      txType === 'SELL' ? Number((realized.value ?? 0).toFixed(2)) : 0;

    setActionLoading(true);
    try {
      const { error: updateErr } = await supabase
        .from('stock_transactions')
        .update({
          tx_date: editForm.tx_date,
          symbol: trimmedSymbol,
          tx_type: txType,
          quantity: qty.value,
          price_local: price.value,
          fee_local: feeVal,
          fx_rate_thb: fxVal,
          net_amount_thb: finalNetThb,
          realized_pnl_thb: finalRealized,
          tx_year: extractYearFromDate(editForm.tx_date),
          note: String(editForm.note ?? '').trim() || null,
          source: editingRow.source || 'WEB',
        })
        .eq('id', editingRow.id);

      if (updateErr) throw updateErr;

      await recalculateStockPortfolio();

      const msg = `แก้ไขรายการ ${txType} ${trimmedSymbol} และคำนวณพอร์ตใหม่เรียบร้อยแล้ว`;
      setEditingRow(null);
      setEditForm(null);
      setToastMsg(msg);
      await fetchTransactions();
      onPortfolioMutated?.(msg);
    } catch (err) {
      setActionError(err?.message ?? 'ไม่สามารถแก้ไขรายการซื้อ-ขายได้');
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

    setActionLoading(true);
    try {
      const { error: delErr } = await supabase
        .from('stock_transactions')
        .delete()
        .eq('id', deleteTarget.id);

      if (delErr) throw delErr;

      await recalculateStockPortfolio();

      const msg = `ลบรายการ ${deleteTarget.tx_type} ${deleteTarget.symbol} และคำนวณพอร์ตใหม่เรียบร้อยแล้ว`;
      setDeleteTarget(null);
      setToastMsg(msg);
      await fetchTransactions();
      onPortfolioMutated?.(msg);
    } catch (err) {
      setActionError(err?.message ?? 'ไม่สามารถลบรายการได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setActionLoading(false);
    }
  };

  const realizedColorClass =
    summary.totalRealizedPnlThb > 0
      ? 'text-[#10B981] dark:text-emerald-400'
      : summary.totalRealizedPnlThb < 0
        ? 'text-[#F43F5E] dark:text-rose-400'
        : 'text-slate-900 dark:text-slate-50';

  return (
    <div className="space-y-6">
      {/* Header + Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ArrowDownUp className="h-5 w-5 text-[#0284C7] dark:text-sky-400" />
            <h2 className="font-display text-xl md:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              ประวัติซื้อ-ขายหุ้น (Transactions)
            </h2>
          </div>
          <p className="mt-0.5 text-xs md:text-sm text-slate-600 dark:text-slate-400">
            จัดการรายการซื้อ-ขายตรงจากตาราง stock_transactions และคำนวณต้นทุนพอร์ตอัตโนมัติ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={fetchTransactions}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs md:text-sm font-semibold text-slate-800 shadow-xs transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-700"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#0284C7] dark:text-sky-400 ${loading ? 'animate-spin' : ''}`}
            />
            <span>รีเฟรช</span>
          </button>

          {onOpenAddTransaction && (
            <button
              type="button"
              onClick={onOpenAddTransaction}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#0284C7] px-3.5 py-2 text-xs md:text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 dark:bg-sky-500 dark:hover:bg-sky-400 dark:focus:ring-offset-[#090D16]"
            >
              <Plus className="h-4 w-4" />
              <span>เพิ่มรายการซื้อ/ขาย</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Toast / Error */}
      {toastMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-xs md:text-sm font-semibold text-[#047857] dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {toastMsg}
          </span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="cursor-pointer rounded p-0.5 hover:bg-emerald-200/50 dark:hover:bg-emerald-500/20"
            aria-label="ปิดการแจ้งเตือน"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs md:text-sm text-[#BE123C] dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {errorMsg}
          </span>
          <button
            type="button"
            onClick={fetchTransactions}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#FECDD3] bg-white px-3 py-1 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2] dark:border-rose-500/40 dark:bg-slate-800 dark:text-rose-300"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>ลองใหม่</span>
          </button>
        </div>
      )}

      {/* 4 Summary KPI Cards */}
      <section
        aria-label="สรุปยอดรายการซื้อ-ขายตามตัวกรอง"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
              จำนวนรายการทั้งหมด
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#BAE6FD] bg-[#E0F2FE] text-[#0284C7] dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-400">
              <ArrowDownUp className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-50">
            {formatNumber(summary.totalCount, 0)}{' '}
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">รายการ</span>
          </p>
          <div className="mt-2 flex items-center gap-3 text-xs tabular-nums">
            <span className="font-semibold text-[#047857] dark:text-emerald-400">
              BUY {formatNumber(summary.buyCount, 0)}
            </span>
            <span className="text-slate-300 dark:text-slate-600">|</span>
            <span className="font-semibold text-[#BE123C] dark:text-rose-400">
              SELL {formatNumber(summary.sellCount, 0)}
            </span>
          </div>
        </div>

        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
              ยอดซื้อสะสม (THB)
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-400">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-50">
            {formatThbAmount(summary.totalBuyThb)}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            จากรายการซื้อ {formatNumber(summary.buyCount, 0)} รายการ
          </p>
        </div>

        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
              ยอดขายสะสม (THB)
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-400">
              <TrendingDown className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-50">
            {formatThbAmount(summary.totalSellThb)}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            จากรายการขาย {formatNumber(summary.sellCount, 0)} รายการ
          </p>
        </div>

        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
              กำไร/ขาดทุนขายสะสม (Realized)
            </span>
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                summary.totalRealizedPnlThb >= 0
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-400'
                  : 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-400'
              }`}
            >
              {summary.totalRealizedPnlThb >= 0 ? (
                <TrendingUp className="h-4 w-4" />
              ) : (
                <TrendingDown className="h-4 w-4" />
              )}
            </span>
          </div>
          <p
            className={`mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight tabular-nums ${realizedColorClass}`}
          >
            {formatSignedThbAmount(summary.totalRealizedPnlThb)}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            รวม Realized P&amp;L ตามตัวกรองที่เลือก
          </p>
        </div>
      </section>

      {/* Filter Bar */}
      <section className="card-executive flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Year Select */}
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="tx-filter-year"
              className="text-xs font-semibold text-slate-600 dark:text-slate-400"
            >
              ปี:
            </label>
            <select
              id="tx-filter-year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="input-executive px-2.5 py-1.5 text-xs md:text-sm font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="ALL">ทุกปี ({rows.length})</option>
              {availableYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  ปี {yr}
                </option>
              ))}
            </select>
          </div>

          {/* Symbol Dropdown */}
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="tx-filter-symbol"
              className="text-xs font-semibold text-slate-600 dark:text-slate-400"
            >
              หุ้น:
            </label>
            <select
              id="tx-filter-symbol"
              value={selectedSymbol}
              onChange={(e) => setSelectedSymbol(e.target.value)}
              className="input-executive px-2.5 py-1.5 text-xs md:text-sm font-semibold dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="ALL">ทุกหุ้น ({availableSymbols.length})</option>
              {availableSymbols.map((sym) => (
                <option key={sym} value={sym}>
                  {sym}
                </option>
              ))}
            </select>
          </div>

          {/* Type Filter Pills */}
          <div
            role="group"
            aria-label="กรองตามประเภทซื้อหรือขาย"
            className="inline-flex rounded border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800/80"
          >
            {[
              { id: 'ALL', label: 'ทั้งหมด' },
              { id: 'BUY', label: 'BUY' },
              { id: 'SELL', label: 'SELL' },
            ].map((opt) => {
              const active = selectedType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedType(opt.id)}
                  className={`cursor-pointer rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? opt.id === 'BUY'
                        ? 'bg-[#10B981] text-white dark:bg-emerald-500'
                        : opt.id === 'SELL'
                          ? 'bg-[#F43F5E] text-white dark:bg-rose-500'
                          : 'bg-[#0284C7] text-white dark:bg-sky-500'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Search + Clear */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 sm:w-56 sm:flex-initial">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="ค้นหา Symbol หรือหมายเหตุ..."
              aria-label="ค้นหาชื่อหุ้นหรือหมายเหตุ"
              className="input-executive w-full py-1.5 pl-8 pr-8 text-xs md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-400"
            />
            {searchText && (
              <button
                type="button"
                onClick={() => setSearchText('')}
                aria-label="ล้างคำค้นหา"
                className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSelectedYear('ALL');
                setSelectedSymbol('ALL');
                setSelectedType('ALL');
                setSearchText('');
              }}
              className="cursor-pointer rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white"
            >
              ล้างตัวกรอง
            </button>
          )}
        </div>
      </section>

      {/* Transactions Table Card */}
      <section className="card-executive overflow-hidden">
        {loading ? (
          <div className="flex h-64 flex-col items-center justify-center gap-2.5 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#0284C7] dark:text-sky-400" />
            <p className="text-xs md:text-sm font-medium text-slate-600 dark:text-slate-400">
              กำลังโหลดประวัติซื้อ-ขายจาก Supabase...
            </p>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="flex h-60 flex-col items-center justify-center px-6 text-center">
            <Inbox className="mb-2 h-7 w-7 text-slate-400 dark:text-slate-500" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              ไม่พบรายการซื้อ-ขายหุ้นตามเงื่อนไขที่เลือก
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="block space-y-3 p-4 md:hidden">
              {filteredRows.map((item) => {
                const isSell = item.tx_type === 'SELL';
                const pnlTone =
                  item.realized_pnl_thb > 0
                    ? 'text-[#10B981] dark:text-emerald-400'
                    : item.realized_pnl_thb < 0
                      ? 'text-[#F43F5E] dark:text-rose-400'
                      : 'text-slate-400 dark:text-slate-500';
                return (
                  <article
                    key={item.id}
                    className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-700/80 dark:bg-slate-800/70"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-bold text-slate-900 dark:text-slate-50">
                          {item.symbol}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            isSell
                              ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C] dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400'
                              : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400'
                          }`}
                        >
                          {item.tx_type}
                        </span>
                      </div>
                      <span className="text-slate-500 tabular-nums dark:text-slate-400">
                        {item.tx_date ? formatDateTH(item.tx_date) : '-'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 border-t border-slate-200/80 pt-2 tabular-nums dark:border-slate-700/80">
                      <div>
                        <span className="block text-slate-500 dark:text-slate-400">จำนวน × ราคา</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-50">
                          {formatQty(item.quantity)} × {formatLocalNum(item.price_local)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-slate-500 dark:text-slate-400">ยอดสุทธิ (THB)</span>
                        <span className="font-bold text-slate-900 dark:text-slate-50">
                          {formatThbAmount(item.net_amount_thb)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-slate-500 dark:text-slate-400">ค่าธรรมเนียม / FX</span>
                        <span className="text-slate-700 dark:text-slate-300">
                          {formatLocalNum(item.fee_local)} / {formatLocalNum(item.fx_rate_thb)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-slate-500 dark:text-slate-400">Realized P&amp;L</span>
                        <span className={`font-semibold ${pnlTone}`}>
                          {item.realized_pnl_thb !== 0
                            ? formatSignedThbAmount(item.realized_pnl_thb)
                            : '-'}
                        </span>
                      </div>
                    </div>

                    {item.note && (
                      <p className="border-t border-slate-200/80 pt-2 text-slate-600 dark:border-slate-700/80 dark:text-slate-300">
                        หมายเหตุ: {item.note}
                      </p>
                    )}

                    <div className="flex items-center justify-end gap-2 border-t border-slate-200/80 pt-2 dark:border-slate-700/80">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-[#0284C7] hover:text-[#0284C7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-400 dark:hover:text-sky-300"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>แก้ไข</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActionError(null);
                          setDeleteTarget(item);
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

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[1060px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-[0.03em] text-slate-600 dark:border-slate-800 dark:bg-slate-800/90 dark:text-slate-300">
                    <th className="px-4 py-3">วันที่</th>
                    <th className="px-3 py-3">หุ้น</th>
                    <th className="px-3 py-3">ประเภท</th>
                    <th className="px-3 py-3 text-right">จำนวน</th>
                    <th className="px-3 py-3 text-right">ราคาต่อหุ้น (Local)</th>
                    <th className="px-3 py-3 text-right">ค่าธรรมเนียม</th>
                    <th className="px-3 py-3 text-right">FX Rate</th>
                    <th className="px-3 py-3 text-right">ยอดสุทธิ (THB)</th>
                    <th className="px-3 py-3 text-right">Realized P&amp;L (THB)</th>
                    <th className="px-3 py-3">หมายเหตุ</th>
                    <th className="px-4 py-3 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs lg:text-sm dark:divide-slate-800">
                  {filteredRows.map((item) => {
                    const isSell = item.tx_type === 'SELL';
                    const pnlTone =
                      item.realized_pnl_thb > 0
                        ? 'text-[#10B981] dark:text-emerald-400'
                        : item.realized_pnl_thb < 0
                          ? 'text-[#F43F5E] dark:text-rose-400'
                          : 'text-slate-400 dark:text-slate-500';

                    return (
                      <tr
                        key={item.id}
                        className="bg-white transition-colors hover:bg-slate-50 dark:bg-[#111827] dark:hover:bg-slate-800/60"
                      >
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600 tabular-nums dark:text-slate-300">
                          {item.tx_date ? formatDateTH(item.tx_date) : '-'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-display font-bold text-slate-900 dark:text-slate-50">
                          {item.symbol}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              isSell
                                ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C] dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400'
                                : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400'
                            }`}
                          >
                            {item.tx_type}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-medium text-slate-900 tabular-nums dark:text-slate-100">
                          {formatQty(item.quantity)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right text-slate-700 tabular-nums dark:text-slate-200">
                          {formatLocalNum(item.price_local)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right text-slate-600 tabular-nums dark:text-slate-300">
                          {formatLocalNum(item.fee_local)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right text-slate-600 tabular-nums dark:text-slate-300">
                          {formatLocalNum(item.fx_rate_thb)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-bold text-slate-900 tabular-nums dark:text-slate-50">
                          {formatThbAmount(item.net_amount_thb)}
                        </td>
                        <td
                          className={`whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums ${pnlTone}`}
                        >
                          {item.realized_pnl_thb !== 0
                            ? formatSignedThbAmount(item.realized_pnl_thb)
                            : '-'}
                        </td>
                        <td
                          title={item.note || undefined}
                          className="max-w-[180px] truncate px-3 py-3 text-xs text-slate-600 dark:text-slate-400"
                        >
                          {item.note || '-'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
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
                                setDeleteTarget(item);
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
        )}
      </section>

      {/* Edit Transaction Modal */}
      {editingRow && editForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="stock-tx-edit-title"
          onClick={() => {
            if (!actionLoading) {
              setEditingRow(null);
              setEditForm(null);
              setActionError(null);
            }
          }}
          className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-[#111827] dark:text-slate-50"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <div>
                <h3
                  id="stock-tx-edit-title"
                  className="font-display text-sm md:text-base font-bold text-slate-900 dark:text-slate-50"
                >
                  แก้ไขรายการซื้อ-ขาย ({editingRow.symbol})
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  ปีรายการ (tx_year): {extractYearFromDate(editForm.tx_date)}
                </p>
              </div>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => {
                  setEditingRow(null);
                  setEditForm(null);
                  setActionError(null);
                }}
                aria-label="ปิดหน้าต่าง"
                className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="flex flex-1 flex-col overflow-hidden">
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
                      วันที่ทำรายการ
                    </label>
                    <input
                      type="date"
                      required
                      disabled={actionLoading}
                      value={editForm.tx_date}
                      onChange={(e) => updateEditField({ tx_date: e.target.value })}
                      className="input-executive w-full px-2.5 py-2 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                      Symbol
                    </label>
                    <input
                      type="text"
                      list="stock-tx-edit-symbols"
                      required
                      disabled={actionLoading}
                      value={editForm.symbol}
                      onChange={(e) =>
                        updateEditField({ symbol: e.target.value.toUpperCase() })
                      }
                      className="input-executive w-full px-2.5 py-2 text-xs font-semibold uppercase dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                    <datalist id="stock-tx-edit-symbols">
                      {allWatchlistSymbols.map((sym) => (
                        <option key={sym} value={sym} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                      ประเภท
                    </label>
                    <select
                      disabled={actionLoading}
                      value={editForm.tx_type}
                      onChange={(e) =>
                        updateEditField({
                          tx_type: e.target.value,
                          isNetManual: false,
                        })
                      }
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
                      value={editForm.quantity}
                      onChange={(e) =>
                        updateEditField({ quantity: e.target.value, isNetManual: false })
                      }
                      className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                      ราคาต่อหุ้น (Local)
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      required
                      disabled={actionLoading}
                      value={editForm.price_local}
                      onChange={(e) =>
                        updateEditField({ price_local: e.target.value, isNetManual: false })
                      }
                      className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                      ค่าธรรมเนียม (Local)
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      disabled={actionLoading}
                      value={editForm.fee_local}
                      onChange={(e) =>
                        updateEditField({ fee_local: e.target.value, isNetManual: false })
                      }
                      className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                      FX Rate (THB)
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      disabled={actionLoading}
                      value={editForm.fx_rate_thb}
                      onChange={(e) =>
                        updateEditField({ fx_rate_thb: e.target.value, isNetManual: false })
                      }
                      className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <label className="font-semibold text-slate-700 dark:text-slate-200">
                        ยอดสุทธิ (Net Amount THB)
                      </label>
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => updateEditField({ isNetManual: false })}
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
                      value={editForm.net_amount_thb}
                      onChange={(e) =>
                        setEditForm((p) => ({
                          ...p,
                          isNetManual: true,
                          net_amount_thb: e.target.value,
                        }))
                      }
                      className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <label className="font-semibold text-slate-700 dark:text-slate-200">
                        Realized P&amp;L (THB)
                      </label>
                      {editForm.tx_type === 'SELL' && (
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => updateEditField({ isRealizedManual: false })}
                          className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#0284C7] hover:underline dark:text-sky-400"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>จากต้นทุนเฉลี่ย</span>
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      disabled={actionLoading || editForm.tx_type === 'BUY'}
                      value={editForm.realized_pnl_thb}
                      onChange={(e) =>
                        setEditForm((p) => ({
                          ...p,
                          isRealizedManual: true,
                          realized_pnl_thb: e.target.value,
                        }))
                      }
                      className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
                    value={editForm.note}
                    onChange={(e) => setEditForm((p) => ({ ...p, note: e.target.value }))}
                    placeholder="หมายเหตุเพิ่มเติม (ถ้ามี)"
                    className="input-executive w-full px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/70">
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => {
                    setEditingRow(null);
                    setEditForm(null);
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

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="stock-tx-delete-title"
          onClick={() => {
            if (!actionLoading) {
              setDeleteTarget(null);
              setActionError(null);
            }
          }}
          className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-xl border border-[#FECDD3] bg-white p-5 shadow-2xl dark:border-rose-500/40 dark:bg-[#0F172A]"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#FECDD3] bg-[#FFF1F2] text-[#E11D48] dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-400">
                <AlertTriangle className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <h3
                  id="stock-tx-delete-title"
                  className="font-display text-sm md:text-base font-bold text-slate-900 dark:text-slate-50"
                >
                  ยืนยันการลบรายการซื้อ-ขาย
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  ต้องการลบรายการ{' '}
                  <strong className="font-semibold text-slate-900 dark:text-slate-100">
                    {deleteTarget.tx_type} {deleteTarget.symbol}
                  </strong>{' '}
                  วันที่{' '}
                  <strong className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {deleteTarget.tx_date ? formatDateTH(deleteTarget.tx_date) : '-'}
                  </strong>{' '}
                  ยอด {formatThbAmount(deleteTarget.net_amount_thb)} ใช่หรือไม่?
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
  );
}
