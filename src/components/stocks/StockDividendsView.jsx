import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Coins,
  Inbox,
  Loader2,
  Pencil,
  Percent,
  Plus,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { formatDateTH, formatNumber, toFiniteNumber } from '../../lib/formatters';
import { formatThbAmount } from '../../utils/portfolioCalculations';
import {
  extractYearFromDate,
  recalculateStockPortfolio,
} from '../../utils/stockPortfolioApi';
import {
  DIVIDEND_BANK_HELP_TEXT,
  DIVIDEND_LEDGER_BANKS,
  DIVIDEND_LEDGER_MIN_DATE,
  isEligibleForDividendLedgerSync,
  isThaiDividendStock,
  syncDividendsToMyLedger,
} from '../../utils/dividendLedgerSync';

const PAGE_SIZE = 1000;
const MAX_PAGES = 10;

const WHT_PRESETS = [0, 10, 15];
const CORP_TAX_PRESETS = [0, 20, 25, 30];

function parseOptionalNum(raw) {
  if (raw === null || raw === undefined) return { valid: true, value: null };
  const trimmed = String(raw).trim().replace(/,/g, '');
  if (trimmed === '') return { valid: true, value: null };
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) {
    return { valid: false, value: null };
  }
  return { valid: true, value: num };
}

function normalizeDividendRow(row) {
  const paymentDate = String(row?.payment_date ?? '').slice(0, 10);
  const yearNum = Number(row?.tax_year);
  const resolvedYear =
    Number.isFinite(yearNum) && yearNum >= 1900 ? yearNum : extractYearFromDate(paymentDate);

  return {
    id: row?.id,
    payment_date: paymentDate,
    symbol: String(row?.symbol ?? '').trim().toUpperCase(),
    gross_dividend_thb: toFiniteNumber(row?.gross_dividend_thb) ?? 0,
    wht_thb: toFiniteNumber(row?.wht_thb) ?? 0,
    net_dividend_thb: toFiniteNumber(row?.net_dividend_thb) ?? 0,
    corp_tax_rate_pct: toFiniteNumber(row?.corp_tax_rate_pct) ?? 0,
    tax_credit_thb: toFiniteNumber(row?.tax_credit_thb) ?? 0,
    tax_year: resolvedYear,
    note: String(row?.note ?? '').trim(),
    source: row?.source ?? 'WEB',
    receive_bank: row?.receive_bank ? String(row.receive_bank).trim() : null,
    my_ledger_tx_id: row?.my_ledger_tx_id ? String(row.my_ledger_tx_id).trim() : null,
    my_ledger_synced_at: row?.my_ledger_synced_at ?? null,
    my_ledger_sync_error: row?.my_ledger_sync_error
      ? String(row.my_ledger_sync_error).trim()
      : null,
  };
}

function DividendLedgerStatusBadge({ item, isThaiStock }) {
  if (!isThaiStock || !item?.payment_date || item.payment_date < DIVIDEND_LEDGER_MIN_DATE) {
    return null;
  }

  if (item.my_ledger_sync_error) {
    return (
      <span
        title={item.my_ledger_sync_error}
        className="inline-flex items-center rounded-full border border-[color-mix(in_srgb,var(--color-critical)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-critical)_12%,transparent)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-critical)]"
      >
        ซิงก์ไม่สำเร็จ
      </span>
    );
  }

  if (item.my_ledger_tx_id) {
    return (
      <span className="inline-flex items-center rounded-full border border-[color-mix(in_srgb,var(--color-success)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-success)_12%,transparent)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-success)]">
        ซิงก์ My Ledger แล้ว
      </span>
    );
  }

  if (item.receive_bank) {
    return (
      <span className="inline-flex items-center rounded-full border border-[color-mix(in_srgb,var(--color-warning)_40%,transparent)] bg-[color-mix(in_srgb,var(--color-warning)_14%,transparent)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-attention)] dark:text-[var(--color-warning)]">
        รอซิงก์
      </span>
    );
  }

  return null;
}

export function StockDividendsView({
  stocks = [],
  refreshSignal = 0,
  onOpenAddDividend,
  onPortfolioMutated,
}) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncingLedger, setSyncingLedger] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);
  const [warningToastMsg, setWarningToastMsg] = useState(null);

  // Filters
  const [selectedYear, setSelectedYear] = useState('ALL');
  const [selectedSymbol, setSelectedSymbol] = useState('ALL');
  const [searchText, setSearchText] = useState('');

  // Edit & Delete modals
  const [editingRow, setEditingRow] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState(null);

  const fetchDividends = useCallback(async () => {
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
          .from('stock_dividends')
          .select(
            'id, payment_date, symbol, gross_dividend_thb, wht_thb, net_dividend_thb, corp_tax_rate_pct, tax_credit_thb, tax_year, note, source, receive_bank, my_ledger_tx_id, my_ledger_synced_at, my_ledger_sync_error'
          )
          .order('payment_date', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to);

        if (error) throw error;
        const batch = Array.isArray(data) ? data : [];
        allRows.push(...batch);
        if (batch.length < PAGE_SIZE) break;
      }

      setRows(allRows.map(normalizeDividendRow));
    } catch (err) {
      setErrorMsg(err?.message ?? 'ไม่สามารถโหลดรายการเงินปันผลได้');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDividends();
  }, [fetchDividends, refreshSignal]);

  useEffect(() => {
    if (!toastMsg) return undefined;
    const timer = setTimeout(() => setToastMsg(null), 6000);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  useEffect(() => {
    if (!warningToastMsg) return undefined;
    const timer = setTimeout(() => setWarningToastMsg(null), 8000);
    return () => clearTimeout(timer);
  }, [warningToastMsg]);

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
      if (r.tax_year) yearSet.add(r.tax_year);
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

  const stockBySymbolMap = useMemo(() => {
    const map = new Map();
    for (const s of Array.isArray(stocks) ? stocks : []) {
      const sym = String(s?.symbol ?? '').trim().toUpperCase();
      if (sym) map.set(sym, s);
    }
    return map;
  }, [stocks]);

  const isRowThaiStock = useCallback(
    (symbol, fallbackBank = null) => {
      const sym = String(symbol ?? '').trim().toUpperCase();
      const matched = sym ? stockBySymbolMap.get(sym) ?? null : null;
      if (matched) return isThaiDividendStock(matched);
      return Boolean(fallbackBank);
    },
    [stockBySymbolMap]
  );

  const allWatchlistSymbols = useMemo(() => {
    const symSet = new Set(availableSymbols);
    for (const s of Array.isArray(stocks) ? stocks : []) {
      const sym = String(s?.symbol ?? '').trim().toUpperCase();
      if (sym) symSet.add(sym);
    }
    return Array.from(symSet).sort((a, b) => a.localeCompare(b));
  }, [availableSymbols, stocks]);

  const eligibleSyncRows = useMemo(
    () => rows.filter((r) => isEligibleForDividendLedgerSync(r, stockBySymbolMap)),
    [rows, stockBySymbolMap]
  );

  const handleBatchSyncDividendsToLedger = async () => {
    if (syncingLedger) return;
    setErrorMsg(null);
    setToastMsg(null);
    setWarningToastMsg(null);

    if (eligibleSyncRows.length === 0) {
      setToastMsg(
        'ไม่พบรายการปันผลหุ้นไทยปี 2026+ ที่เลือกบัญชีรับเงิน (กสิกรไทย / ไทยพานิชย์ สาขาพะเยา) สำหรับซิงก์'
      );
      return;
    }

    setSyncingLedger(true);
    try {
      const res = await syncDividendsToMyLedger(eligibleSyncRows);
      await fetchDividends();

      const { inserted, updated, skipped, failed } = res.summary;
      const summaryText = `ซิงก์ปันผลเข้า My Ledger เสร็จสิ้น: เพิ่มใหม่ ${inserted}, อัปเดต ${updated}, ข้ามรายการเดิม ${skipped}, ไม่สำเร็จ ${failed}`;
      if (failed > 0 || !res.ok) {
        setWarningToastMsg(
          res.error ? `${summaryText} (${res.error})` : summaryText
        );
      } else {
        setToastMsg(summaryText);
      }
    } catch (err) {
      setErrorMsg(err?.message ?? 'ไม่สามารถซิงก์ปันผลเข้า My Ledger ได้');
    } finally {
      setSyncingLedger(false);
    }
  };

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return rows.filter((r) => {
      if (selectedYear !== 'ALL' && String(r.tax_year) !== String(selectedYear)) return false;
      if (selectedSymbol !== 'ALL' && r.symbol !== selectedSymbol) return false;
      if (q) {
        const symMatch = r.symbol.toLowerCase().includes(q);
        const noteMatch = r.note.toLowerCase().includes(q);
        if (!symMatch && !noteMatch) return false;
      }
      return true;
    });
  }, [rows, selectedYear, selectedSymbol, searchText]);

  const summary = useMemo(() => {
    let grossThb = 0;
    let whtThb = 0;
    let netThb = 0;
    let taxCreditThb = 0;

    for (const r of filteredRows) {
      grossThb += r.gross_dividend_thb;
      whtThb += r.wht_thb;
      netThb += r.net_dividend_thb;
      taxCreditThb += r.tax_credit_thb;
    }

    return {
      count: filteredRows.length,
      grossThb,
      whtThb,
      netThb,
      taxCreditThb,
    };
  }, [filteredRows]);

  const hasActiveFilters =
    selectedYear !== 'ALL' || selectedSymbol !== 'ALL' || searchText.trim() !== '';

  const openEditModal = (item) => {
    setActionError(null);
    setEditingRow(item);
    setEditForm({
      payment_date: item.payment_date || '',
      symbol: item.symbol || '',
      gross_dividend_thb: String(item.gross_dividend_thb ?? ''),
      wht_thb: String(item.wht_thb ?? 0),
      net_dividend_thb: String(item.net_dividend_thb ?? ''),
      isNetManual: true,
      corp_tax_rate_pct: String(item.corp_tax_rate_pct ?? 0),
      tax_credit_thb: String(item.tax_credit_thb ?? 0),
      isCreditManual: true,
      receive_bank: item.receive_bank || '',
      note: item.note || '',
    });
  };

  const isEditFormThaiStock = useMemo(() => {
    if (!editForm?.symbol) return false;
    return isRowThaiStock(editForm.symbol, editForm.receive_bank);
  }, [editForm?.symbol, editForm?.receive_bank, isRowThaiStock]);

  const updateEditField = (patch) => {
    setEditForm((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      const gross = parseOptionalNum(next.gross_dividend_thb);
      const wht = parseOptionalNum(next.wht_thb);
      const corpPct = parseOptionalNum(next.corp_tax_rate_pct);

      if (gross.valid && gross.value !== null) {
        if (!next.isNetManual && wht.valid) {
          const whtVal = wht.value ?? 0;
          next.net_dividend_thb = String(Number(Math.max(0, gross.value - whtVal).toFixed(2)));
        }
        if (!next.isCreditManual && corpPct.valid) {
          const corpVal = corpPct.value ?? 0;
          const credit =
            corpVal > 0 && corpVal < 100
              ? Number(((gross.value * corpVal) / (100 - corpVal)).toFixed(2))
              : 0;
          next.tax_credit_thb = String(credit);
        }
      }
      return next;
    });
  };

  const applyWhtPercentPreset = (pct) => {
    setEditForm((prev) => {
      if (!prev) return prev;
      const gross = parseOptionalNum(prev.gross_dividend_thb);
      if (!gross.valid || gross.value === null) return prev;
      const whtVal = Number((gross.value * (pct / 100)).toFixed(2));
      const netVal = Number(Math.max(0, gross.value - whtVal).toFixed(2));
      return {
        ...prev,
        wht_thb: String(whtVal),
        net_dividend_thb: String(netVal),
        isNetManual: false,
      };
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
    if (!editForm.payment_date) {
      setActionError('กรุณาระบุวันที่รับเงินปันผล');
      return;
    }
    if (!trimmedSymbol) {
      setActionError('กรุณาระบุชื่อหุ้น (Symbol)');
      return;
    }

    const gross = parseOptionalNum(editForm.gross_dividend_thb);
    const wht = parseOptionalNum(editForm.wht_thb);
    const net = parseOptionalNum(editForm.net_dividend_thb);
    const corpPct = parseOptionalNum(editForm.corp_tax_rate_pct);
    const credit = parseOptionalNum(editForm.tax_credit_thb);

    if (!gross.valid || gross.value === null || gross.value <= 0) {
      setActionError('กรุณากรอกปันผลรับก่อนหักภาษี (THB) ให้มากกว่า 0');
      return;
    }
    if (!wht.valid) {
      setActionError('กรุณากรอกภาษีหัก ณ ที่จ่าย (THB) ให้ถูกต้อง');
      return;
    }
    if (!net.valid) {
      setActionError('กรุณากรอกเงินสดรับสุทธิ (THB) ให้ถูกต้อง');
      return;
    }
    if (!corpPct.valid || (corpPct.value !== null && corpPct.value >= 100)) {
      setActionError('ฐานภาษีบริษัท (%) ต้องอยู่ระหว่าง 0 - 99.99');
      return;
    }
    if (!credit.valid) {
      setActionError('กรุณากรอกเครดิตภาษี (THB) ให้ถูกต้อง');
      return;
    }

    const finalWht = Number((wht.value ?? 0).toFixed(2));
    const finalNet =
      net.value !== null
        ? Number(net.value.toFixed(2))
        : Number(Math.max(0, gross.value - finalWht).toFixed(2));
    const finalCorpPct = corpPct.value ?? 0;
    const finalCredit =
      credit.value !== null
        ? Number(credit.value.toFixed(2))
        : finalCorpPct > 0
          ? Number(((gross.value * finalCorpPct) / (100 - finalCorpPct)).toFixed(2))
          : 0;

    const resolvedReceiveBank =
      isEditFormThaiStock && DIVIDEND_LEDGER_BANKS.includes(editForm.receive_bank)
        ? editForm.receive_bank
        : null;

    setActionLoading(true);
    try {
      const { data: savedRow, error: updateErr } = await supabase
        .from('stock_dividends')
        .update({
          payment_date: editForm.payment_date,
          symbol: trimmedSymbol,
          gross_dividend_thb: Number(gross.value.toFixed(2)),
          wht_thb: finalWht,
          net_dividend_thb: finalNet,
          corp_tax_rate_pct: finalCorpPct,
          tax_credit_thb: finalCredit,
          tax_year: extractYearFromDate(editForm.payment_date),
          receive_bank: resolvedReceiveBank,
          note: String(editForm.note ?? '').trim() || null,
          source: editingRow.source || 'WEB',
        })
        .eq('id', editingRow.id)
        .select('id, payment_date, symbol, net_dividend_thb, note, receive_bank, my_ledger_tx_id')
        .single();

      if (updateErr) throw updateErr;

      await recalculateStockPortfolio();

      let msg = `แก้ไขรายการเงินปันผล ${trimmedSymbol} และคำนวณพอร์ตใหม่เรียบร้อยแล้ว`;
      let warnMsg = null;

      const shouldAutoSync =
        isEditFormThaiStock &&
        Boolean(resolvedReceiveBank) &&
        editForm.payment_date >= DIVIDEND_LEDGER_MIN_DATE &&
        finalNet > 0 &&
        Boolean(savedRow?.id);

      if (shouldAutoSync) {
        const syncRes = await syncDividendsToMyLedger([savedRow]);
        if (syncRes.ok) {
          msg = `แก้ไขรายการเงินปันผล ${trimmedSymbol} และซิงก์เข้า My Ledger (${resolvedReceiveBank}) เรียบร้อยแล้ว`;
        } else {
          warnMsg = `บันทึกการแก้ไข ${trimmedSymbol} ใน Portfolio แล้ว แต่ซิงก์เข้า My Ledger ไม่สำเร็จ (${syncRes.error ?? 'เชื่อมต่อไม่ได้'}) — สามารถกดปุ่ม "ซิงก์ปันผลหุ้นไทยเข้า My Ledger" ซ้ำได้ภายหลัง`;
        }
      }

      setEditingRow(null);
      setEditForm(null);
      setToastMsg(msg);
      if (warnMsg) setWarningToastMsg(warnMsg);
      await fetchDividends();
      onPortfolioMutated?.(msg);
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

    setActionLoading(true);
    try {
      const { error: delErr } = await supabase
        .from('stock_dividends')
        .delete()
        .eq('id', deleteTarget.id);

      if (delErr) throw delErr;

      await recalculateStockPortfolio();

      const msg = `ลบรายการเงินปันผล ${deleteTarget.symbol} และคำนวณพอร์ตใหม่เรียบร้อยแล้ว`;
      setDeleteTarget(null);
      setToastMsg(msg);
      await fetchDividends();
      onPortfolioMutated?.(msg);
    } catch (err) {
      setActionError(err?.message ?? 'ไม่สามารถลบรายการเงินปันผลได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setActionLoading(false);
    }
  };

  const scopeLabel = selectedYear === 'ALL' ? 'สะสมทุกปีภาษี' : `ประจำปีภาษี ${selectedYear}`;

  return (
    <div className="space-y-6">
      {/* Header + Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Coins className="h-5 w-5 text-[var(--color-success)]" />
            <h2 className="font-display text-xl md:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              เงินปันผล &amp; เครดิตภาษี (Dividend &amp; Tax Credit)
            </h2>
          </div>
          <p className="mt-0.5 text-xs md:text-sm text-[var(--text-muted)]">
            สรุปเงินปันผลรายปี ภาษีหัก ณ ที่จ่าย และเครดิตภาษีเงินปันผลจากตาราง stock_dividends
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncingLedger || loading}
            onClick={handleBatchSyncDividendsToLedger}
            className="btn-pill-outline text-xs md:text-sm"
          >
            {syncingLedger ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--brand-primary)]" />
                <span>กำลังซิงก์เข้า My Ledger...</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
                <span>ซิงก์ปันผลหุ้นไทยเข้า My Ledger</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={fetchDividends}
            className="btn-pill-outline text-xs md:text-sm"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[var(--brand-primary)] ${loading ? 'animate-spin' : ''}`}
            />
            <span>รีเฟรช</span>
          </button>

          {onOpenAddDividend && (
            <button
              type="button"
              onClick={onOpenAddDividend}
              className="btn-pill-ink text-xs md:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>เพิ่มรายการปันผล</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Toast / Warning / Error */}
      {toastMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-success)]/30 bg-[var(--color-success)]/12 px-4 py-3 text-xs md:text-sm font-semibold text-[var(--color-success)]"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {toastMsg}
          </span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="cursor-pointer rounded-full p-1 hover:bg-[var(--color-success)]/15"
            aria-label="ปิดการแจ้งเตือน"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {warningToastMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--color-warning)_40%,transparent)] bg-[color-mix(in_srgb,var(--color-warning)_12%,transparent)] px-4 py-3 text-xs md:text-sm font-semibold text-[var(--color-attention)] dark:text-[var(--color-warning)]"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {warningToastMsg}
          </span>
          <button
            type="button"
            onClick={() => setWarningToastMsg(null)}
            className="cursor-pointer rounded-full p-1 hover:bg-[color-mix(in_srgb,var(--color-warning)_18%,transparent)]"
            aria-label="ปิดการแจ้งเตือน"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-critical)]/30 bg-[var(--color-critical)]/10 px-4 py-3 text-xs md:text-sm text-[var(--color-critical)]"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {errorMsg}
          </span>
          <button
            type="button"
            onClick={fetchDividends}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--color-critical)]/35 bg-[var(--bg-card)] px-3.5 py-1 text-xs font-semibold text-[var(--color-critical)] hover:bg-[var(--color-critical)]/10"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>ลองใหม่</span>
          </button>
        </div>
      )}

      {/* 4 Summary KPI Cards */}
      <section
        aria-label="สรุปเงินปันผลและเครดิตภาษี"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs md:text-sm font-semibold text-[var(--text-muted)]">
              ปันผลรับก่อนหักภาษี (Gross)
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--brand-primary)]">
              <Coins className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
            {formatThbAmount(summary.grossThb)}
          </p>
          <p className="mt-2 text-xs text-[var(--text-muted)] tabular-nums">
            {scopeLabel} ({formatNumber(summary.count, 0)} รายการ)
          </p>
        </div>

        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs md:text-sm font-semibold text-[var(--text-muted)]">
              ภาษีหัก ณ ที่จ่าย (WHT)
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--color-critical)]/30 bg-[var(--color-critical)]/12 text-[var(--color-critical)]">
              <Percent className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-[var(--color-critical)] tabular-nums">
            {formatThbAmount(summary.whtThb)}
          </p>
          <p className="mt-2 text-xs text-[var(--text-muted)] tabular-nums">
            {summary.grossThb > 0
              ? `อัตราเฉลี่ย ${formatNumber((summary.whtThb / summary.grossThb) * 100, 2)}%`
              : 'ยังไม่มีข้อมูลภาษีหัก ณ ที่จ่าย'}
          </p>
        </div>

        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs md:text-sm font-semibold text-[var(--text-muted)]">
              เงินสดรับสุทธิ (Net Cash)
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--color-success)]/30 bg-[var(--color-success)]/12 text-[var(--color-success)]">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-[var(--color-success)] tabular-nums">
            {formatThbAmount(summary.netThb)}
          </p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            ยอดปันผลสุทธิที่เข้าบัญชี ({scopeLabel})
          </p>
        </div>

        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs md:text-sm font-semibold text-[var(--text-muted)]">
              เครดิตภาษีเงินปันผลรวม
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--brand-primary)]/30 bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              <ReceiptText className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-[var(--brand-primary)] tabular-nums">
            {formatThbAmount(summary.taxCreditThb)}
          </p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            เครดิตภาษีปันผลสำหรับยื่น ภ.ง.ด. ({scopeLabel})
          </p>
        </div>
      </section>

      {/* Filter Bar */}
      <section className="card-executive flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Tax Year Select */}
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="div-filter-year"
              className="text-xs font-semibold text-[var(--text-muted)]"
            >
              ปีภาษี:
            </label>
            <select
              id="div-filter-year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="input-executive px-3 py-1.5 text-xs md:text-sm font-semibold tabular-nums"
            >
              <option value="ALL">ทุกปีภาษี ({rows.length})</option>
              {availableYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  ปีภาษี {yr}
                </option>
              ))}
            </select>
          </div>

          {/* Symbol Dropdown */}
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="div-filter-symbol"
              className="text-xs font-semibold text-[var(--text-muted)]"
            >
              หุ้น:
            </label>
            <select
              id="div-filter-symbol"
              value={selectedSymbol}
              onChange={(e) => setSelectedSymbol(e.target.value)}
              className="input-executive px-3 py-1.5 text-xs md:text-sm font-semibold"
            >
              <option value="ALL">ทุกหุ้น ({availableSymbols.length})</option>
              {availableSymbols.map((sym) => (
                <option key={sym} value={sym}>
                  {sym}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Capsule Search + Clear */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 sm:w-56 sm:flex-initial">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="ค้นหา Symbol หรือหมายเหตุ..."
              aria-label="ค้นหาชื่อหุ้นหรือหมายเหตุปันผล"
              className="w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] py-1.5 pl-9 pr-8 text-xs md:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-ring)]"
            />
            {searchText && (
              <button
                type="button"
                onClick={() => setSearchText('')}
                aria-label="ล้างคำค้นหา"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-full p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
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
                setSearchText('');
              }}
              className="cursor-pointer rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-soft)] hover:text-[var(--text-primary)]"
            >
              ล้างตัวกรอง
            </button>
          )}
        </div>
      </section>

      {/* Dividends Table Card */}
      <section className="card-executive overflow-hidden">
        {loading ? (
          <div className="flex h-64 flex-col items-center justify-center gap-2.5 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--brand-primary)]" />
            <p className="text-xs md:text-sm font-medium text-[var(--text-muted)]">
              กำลังโหลดประวัติเงินปันผลจาก Supabase...
            </p>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="flex h-60 flex-col items-center justify-center px-6 text-center">
            <Inbox className="mb-2 h-7 w-7 text-[var(--text-muted)]" />
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              ไม่พบรายการเงินปันผลตามเงื่อนไขที่เลือก
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="block space-y-3 p-4 md:hidden">
              {filteredRows.map((item) => {
                const thaiStock = isRowThaiStock(item.symbol, item.receive_bank);
                return (
                  <article
                    key={item.id}
                    className="space-y-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-display text-sm font-bold text-[var(--text-primary)]">
                          {item.symbol}
                        </span>
                        <DividendLedgerStatusBadge item={item} isThaiStock={thaiStock} />
                      </div>
                      <span className="text-[var(--text-muted)] tabular-nums">
                        {item.payment_date ? formatDateTH(item.payment_date) : '-'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-hairline)] pt-2 tabular-nums">
                      <div>
                        <span className="block text-[var(--text-muted)]">ปันผลรับ (THB)</span>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {formatThbAmount(item.gross_dividend_thb)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-[var(--text-muted)]">เงินสดรับสุทธิ</span>
                        <span className="font-bold text-[var(--color-success)]">
                          {formatThbAmount(item.net_dividend_thb)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[var(--text-muted)]">หัก ณ ที่จ่าย</span>
                        <span className="text-[var(--color-critical)]">
                          {formatThbAmount(item.wht_thb)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-[var(--text-muted)]">
                          เครดิตภาษี ({formatNumber(item.corp_tax_rate_pct, 0)}%)
                        </span>
                        <span className="font-semibold text-[var(--brand-primary)]">
                          {formatThbAmount(item.tax_credit_thb)}
                        </span>
                      </div>
                    </div>

                    {item.receive_bank && (
                      <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[var(--border-hairline)] pt-2 text-[var(--text-secondary)]">
                        <span className="text-[var(--text-muted)]">บัญชีรับเงิน:</span>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {item.receive_bank}
                        </span>
                      </div>
                    )}

                    {item.note && (
                      <p className="border-t border-[var(--border-hairline)] pt-2 text-[var(--text-secondary)]">
                        หมายเหตุ: {item.note}
                      </p>
                    )}

                    <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)]"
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
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--color-critical)]/30 bg-[var(--color-critical)]/10 px-3 py-1 text-xs font-semibold text-[var(--color-critical)] hover:bg-[var(--color-critical)] hover:text-white"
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
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-xs font-semibold uppercase tracking-[0.03em] text-[var(--text-muted)]">
                    <th className="px-4 py-3">วันที่รับ</th>
                    <th className="px-3 py-3">หุ้น</th>
                    <th className="px-3 py-3 text-right">ปันผลรับ (THB)</th>
                    <th className="px-3 py-3 text-right">หัก ณ ที่จ่าย (THB)</th>
                    <th className="px-3 py-3 text-right">เงินสดรับสุทธิ (THB)</th>
                    <th className="px-3 py-3 text-right">ฐานภาษี (%)</th>
                    <th className="px-3 py-3 text-right">เครดิตภาษี (THB)</th>
                    <th className="px-3 py-3">บัญชีรับเงิน / My Ledger</th>
                    <th className="px-3 py-3">หมายเหตุ</th>
                    <th className="px-4 py-3 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)] text-xs lg:text-sm">
                  {filteredRows.map((item) => {
                    const thaiStock = isRowThaiStock(item.symbol, item.receive_bank);
                    return (
                      <tr
                        key={item.id}
                        className="bg-[var(--bg-card)] transition-colors hover:bg-[var(--bg-surface-soft)]"
                      >
                        <td className="whitespace-nowrap px-4 py-3 text-[var(--text-secondary)] tabular-nums">
                          {item.payment_date ? formatDateTH(item.payment_date) : '-'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-display font-bold text-[var(--text-primary)]">
                          {item.symbol}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-medium text-[var(--text-primary)] tabular-nums">
                          {formatThbAmount(item.gross_dividend_thb)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right text-[var(--color-critical)] tabular-nums">
                          {formatThbAmount(item.wht_thb)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-bold text-[var(--color-success)] tabular-nums">
                          {formatThbAmount(item.net_dividend_thb)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                          {item.corp_tax_rate_pct > 0
                            ? `${formatNumber(item.corp_tax_rate_pct, 0)}%`
                            : '0%'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-[var(--brand-primary)] tabular-nums">
                          {formatThbAmount(item.tax_credit_thb)}
                        </td>
                        <td className="px-3 py-3 text-xs">
                          <div className="flex flex-col items-start gap-1">
                            <span className="font-medium text-[var(--text-primary)]">
                              {item.receive_bank || '—'}
                            </span>
                            <DividendLedgerStatusBadge item={item} isThaiStock={thaiStock} />
                          </div>
                        </td>
                        <td
                          title={item.note || undefined}
                          className="max-w-[180px] truncate px-3 py-3 text-xs text-[var(--text-muted)]"
                        >
                          {item.note || '-'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              title="แก้ไขรายการปันผล"
                              aria-label={`แก้ไขรายการปันผล ${item.symbol}`}
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--brand-tint)] hover:text-[var(--brand-primary)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActionError(null);
                                setDeleteTarget(item);
                              }}
                              title="ลบรายการปันผล"
                              aria-label={`ลบรายการปันผล ${item.symbol}`}
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--color-critical)]/30 bg-[var(--color-critical)]/10 text-[var(--color-critical)] transition-colors hover:bg-[var(--color-critical)] hover:text-white"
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

      {/* Edit Dividend Modal */}
      {editingRow && editForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="stock-div-edit-title"
          onClick={() => {
            if (!actionLoading) {
              setEditingRow(null);
              setEditForm(null);
              setActionError(null);
            }
          }}
          className="modal-backdrop-global fixed inset-0 z-[65] flex items-center justify-center p-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal-container-global flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-4">
              <div>
                <h3
                  id="stock-div-edit-title"
                  className="font-display text-sm md:text-base font-bold text-[var(--text-primary)]"
                >
                  แก้ไขรายการเงินปันผล ({editingRow.symbol})
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  ปีภาษี (tax_year): {extractYearFromDate(editForm.payment_date)}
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
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface-soft)] hover:text-[var(--text-primary)] disabled:opacity-50"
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

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                      วันที่รับปันผล
                    </label>
                    <input
                      type="date"
                      required
                      disabled={actionLoading}
                      value={editForm.payment_date}
                      onChange={(e) => updateEditField({ payment_date: e.target.value })}
                      className="input-executive w-full px-2.5 py-2 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                      Symbol
                    </label>
                    <input
                      type="text"
                      list="stock-div-edit-symbols"
                      required
                      disabled={actionLoading}
                      value={editForm.symbol}
                      onChange={(e) =>
                        updateEditField({ symbol: e.target.value.toUpperCase() })
                      }
                      className="input-executive w-full px-2.5 py-2 text-xs font-semibold uppercase dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                    <datalist id="stock-div-edit-symbols">
                      {allWatchlistSymbols.map((sym) => (
                        <option key={sym} value={sym} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                    ปันผลรับก่อนหักภาษี (Gross Dividend THB)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    required
                    disabled={actionLoading}
                    value={editForm.gross_dividend_thb}
                    onChange={(e) =>
                      updateEditField({
                        gross_dividend_thb: e.target.value,
                        isNetManual: false,
                        isCreditManual: false,
                      })
                    }
                    className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <label className="font-semibold text-slate-700 dark:text-slate-200">
                        ภาษีหัก ณ ที่จ่าย (THB)
                      </label>
                      <div className="flex items-center gap-1">
                        {WHT_PRESETS.map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            disabled={actionLoading}
                            onClick={() => applyWhtPercentPreset(pct)}
                            className="cursor-pointer rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:border-[#0284C7] hover:text-[#0284C7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      disabled={actionLoading}
                      value={editForm.wht_thb}
                      onChange={(e) =>
                        updateEditField({ wht_thb: e.target.value, isNetManual: false })
                      }
                      className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <label className="font-semibold text-slate-700 dark:text-slate-200">
                        เงินสดรับสุทธิ (Net THB)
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
                      value={editForm.net_dividend_thb}
                      onChange={(e) =>
                        setEditForm((p) => ({
                          ...p,
                          isNetManual: true,
                          net_dividend_thb: e.target.value,
                        }))
                      }
                      className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <label className="font-semibold text-slate-700 dark:text-slate-200">
                        ฐานภาษีบริษัท (%)
                      </label>
                      <div className="flex items-center gap-1">
                        {CORP_TAX_PRESETS.map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            disabled={actionLoading}
                            onClick={() =>
                              updateEditField({
                                corp_tax_rate_pct: String(pct),
                                isCreditManual: false,
                              })
                            }
                            className="cursor-pointer rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:border-[#0284C7] hover:text-[#0284C7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      max="99"
                      disabled={actionLoading}
                      value={editForm.corp_tax_rate_pct}
                      onChange={(e) =>
                        updateEditField({
                          corp_tax_rate_pct: e.target.value,
                          isCreditManual: false,
                        })
                      }
                      className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <label className="font-semibold text-slate-700 dark:text-slate-200">
                        เครดิตภาษี (THB)
                      </label>
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => updateEditField({ isCreditManual: false })}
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
                      disabled={actionLoading}
                      value={editForm.tax_credit_thb}
                      onChange={(e) =>
                        setEditForm((p) => ({
                          ...p,
                          isCreditManual: true,
                          tax_credit_thb: e.target.value,
                        }))
                      }
                      className="input-executive w-full px-2.5 py-2 text-right text-xs font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>

                {isEditFormThaiStock && (
                  <div>
                    <label
                      htmlFor="stock-div-edit-receive-bank"
                      className="mb-1 block font-semibold text-slate-700 dark:text-slate-200"
                    >
                      บัญชีรับเงินปันผล (ซิงก์เข้า My Ledger)
                    </label>
                    <select
                      id="stock-div-edit-receive-bank"
                      disabled={actionLoading}
                      value={editForm.receive_bank}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, receive_bank: e.target.value }))
                      }
                      className="input-executive w-full px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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

              <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-5 py-3.5">
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => {
                    setEditingRow(null);
                    setEditForm(null);
                    setActionError(null);
                  }}
                  className="btn-pill-outline text-xs"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="btn-pill-cobalt text-xs"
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
          aria-labelledby="stock-div-delete-title"
          onClick={() => {
            if (!actionLoading) {
              setDeleteTarget(null);
              setActionError(null);
            }
          }}
          className="modal-backdrop-global fixed inset-0 z-[65] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal-container-global w-full max-w-sm border-[var(--color-critical)]/40 p-5"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--color-critical)]/30 bg-[var(--color-critical)]/12 text-[var(--color-critical)]">
                <AlertTriangle className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <h3
                  id="stock-div-delete-title"
                  className="font-display text-sm md:text-base font-bold text-[var(--text-primary)]"
                >
                  ยืนยันการลบรายการเงินปันผล
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  ต้องการลบรายการปันผลหุ้น{' '}
                  <strong className="font-semibold text-[var(--text-primary)]">
                    {deleteTarget.symbol}
                  </strong>{' '}
                  วันที่{' '}
                  <strong className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {deleteTarget.payment_date ? formatDateTH(deleteTarget.payment_date) : '-'}
                  </strong>{' '}
                  ยอดรับสุทธิ {formatThbAmount(deleteTarget.net_dividend_thb)} ใช่หรือไม่?
                </p>
              </div>
            </div>

            {actionError && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-2xl border border-[var(--color-critical)]/30 bg-[var(--color-critical)]/10 px-3 py-2 text-xs text-[var(--color-critical)]"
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
                className="btn-pill-outline text-xs"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleConfirmDelete}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--color-critical)] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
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
