import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Coins,
  Loader2,
  Pencil,
  Percent,
  Plus,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useOtherAssets } from '../../hooks/useOtherAssets';
import { useOtherCash } from '../../hooks/useOtherCash';
import { formatDateTH, formatDateTimeTH, formatNumber, formatPercent, toFiniteNumber } from '../../lib/formatters';
import { formatSignedThbAmount, formatThbAmount } from '../../utils/portfolioCalculations';
import { OtherAssetTxModal } from './OtherAssetTxModal';
import { OtherCashModal } from './OtherCashModal';
import { ExportMenu } from './ExportMenu';
import { buildCryptoGoldTabReport } from '../../utils/buildFullWealthReport';

const CRYPTO_GOLD_CLASSES = ['GOLD_TH', 'CRYPTO'];

const FILTER_OPTIONS = [
  { id: 'ALL', label: 'ทั้งหมด' },
  { id: 'GOLD_TH', label: 'ทองคำแท่ง' },
  { id: 'CRYPTO', label: 'Crypto' },
];

function formatAssetQuantity(value, assetClass) {
  const num = toFiniteNumber(value);
  if (num === null) return '—';
  const cls = String(assetClass ?? '').trim().toUpperCase();
  const maxDecimals = cls === 'CRYPTO' ? 8 : 4;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(num);
}

function getAssetClassBadge(assetClass) {
  const cls = String(assetClass ?? '').trim().toUpperCase();
  if (cls === 'GOLD_TH') {
    return {
      label: 'ทองคำแท่ง',
      className:
        'border-[color-mix(in_srgb,var(--color-warning)_40%,transparent)] bg-[color-mix(in_srgb,var(--color-warning)_14%,transparent)] text-[var(--color-attention)] dark:text-[var(--color-warning)]',
    };
  }
  if (cls === 'CRYPTO') {
    return {
      label: 'Crypto',
      className:
        'border-[color-mix(in_srgb,var(--brand-primary)_32%,transparent)] bg-[var(--brand-tint)] text-[var(--brand-primary)]',
    };
  }
  return {
    label: cls || 'อื่นๆ',
    className:
      'border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-secondary)]',
  };
}

function getTxTypeBadge(txType) {
  const type = String(txType ?? '').trim().toUpperCase();
  if (type === 'BUY' || type === 'SWITCH_IN') {
    return {
      label: type,
      className:
        'border-[color-mix(in_srgb,var(--color-success)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-success)_12%,transparent)] text-[var(--color-success)]',
    };
  }
  return {
    label: type || 'SELL',
    className:
      'border-[color-mix(in_srgb,var(--color-critical)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-critical)_12%,transparent)] text-[var(--color-critical)]',
  };
}

function getExchangeBadge(exchange) {
  const label = String(exchange ?? '').trim();
  if (!label) return null;
  const lower = label.toLowerCase();
  if (lower.includes('bitkub')) {
    return {
      label,
      className:
        'border-[color-mix(in_srgb,var(--color-success)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-success)_12%,transparent)] text-[var(--color-success)]',
    };
  }
  if (lower.includes('binance')) {
    return {
      label,
      className:
        'border-[color-mix(in_srgb,var(--color-warning)_40%,transparent)] bg-[color-mix(in_srgb,var(--color-warning)_14%,transparent)] text-[var(--color-attention)] dark:text-[var(--color-warning)]',
    };
  }
  if (lower.includes('gold wallet')) {
    return {
      label,
      className:
        'border-[color-mix(in_srgb,var(--brand-primary)_32%,transparent)] bg-[var(--brand-tint)] text-[var(--brand-primary)]',
    };
  }
  return {
    label,
    className:
      'border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-secondary)]',
  };
}

function getGoldDisplayUnit(symbol, fallbackUnit = '') {
  const sym = String(symbol ?? '').trim().toUpperCase();
  if (sym === 'GOLD_BAR_965') return { full: 'บาททอง (BG)', short: 'BG' };
  if (sym === 'GOLD_9999_OZ') return { full: 'ออนซ์ (OZ)', short: 'OZ' };
  return { full: fallbackUnit || '', short: fallbackUnit || '' };
}

function formatUsdPriceAmount(value) {
  const num = toFiniteNumber(value);
  if (num === null) return '—';
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(num);
  return `$${formatted} USD`;
}

function formatUsdtAmount(value) {
  const num = toFiniteNumber(value);
  if (num === null) return '—';
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  }).format(num);
  return `${formatted} USDT`;
}

function formatFxRate(value) {
  const num = toFiniteNumber(value);
  if (num === null || num <= 0) return null;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(num);
}

export function CryptoGoldView() {
  const {
    assets,
    holdings,
    transactions,
    loading,
    error,
    refetch,
    addTransaction,
    updateTransaction,
    deleteTransaction,
  } = useOtherAssets(CRYPTO_GOLD_CLASSES);

  const {
    accounts: cashAccounts,
    totalCashThb,
    cryptoCashThb,
    goldCashThb,
    loading: loadingCash,
    error: cashError,
    refetch: refetchCash,
    addCashAccount,
    updateCashAccount,
    deleteCashAccount,
  } = useOtherCash();

  const [assetFilter, setAssetFilter] = useState('ALL'); // 'ALL' | 'GOLD_TH' | 'CRYPTO'
  const [showTxModal, setShowTxModal] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [showCashModal, setShowCashModal] = useState(false);
  const [editingCash, setEditingCash] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittingCash, setSubmittingCash] = useState(false);
  const [confirmDeleteTx, setConfirmDeleteTx] = useState(null);
  const [confirmDeleteCash, setConfirmDeleteCash] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [fxUsdThb, setFxUsdThb] = useState(null);

  const fetchFxUsdThb = useCallback(async () => {
    if (!supabase) return;
    try {
      const { data, error: fxError } = await supabase
        .from('portfolio_summary')
        .select('fx_usd_thb')
        .eq('id', 'main')
        .maybeSingle();
      if (!fxError) {
        const parsed = toFiniteNumber(data?.fx_usd_thb);
        if (parsed !== null && parsed > 0) {
          setFxUsdThb(parsed);
        }
      }
    } catch {
      // Non-fatal fallback: modal will use default FX rate
    }
  }, []);

  useEffect(() => {
    fetchFxUsdThb();
  }, [fetchFxUsdThb]);

  const assetNameBySymbol = useMemo(() => {
    const map = new Map();
    for (const a of assets) {
      map.set(a.symbol, a);
    }
    return map;
  }, [assets]);

  const defaultUsdtRate = useMemo(() => {
    const usdtHolding = holdings.find(
      (h) => String(h?.symbol ?? '').trim().toUpperCase() === 'USDT'
    );
    const liveUsdtPrice = toFiniteNumber(usdtHolding?.latestPriceThb);
    if (liveUsdtPrice !== null && liveUsdtPrice > 0) {
      return liveUsdtPrice;
    }
    const recentUsdtTx = transactions.find(
      (tx) =>
        String(tx?.tx_currency ?? '').trim().toUpperCase() === 'USDT' &&
        (toFiniteNumber(tx?.fx_rate_thb) ?? 0) > 0
    );
    return toFiniteNumber(recentUsdtTx?.fx_rate_thb) ?? null;
  }, [holdings, transactions]);

  const filteredHoldings = useMemo(() => {
    return holdings.filter((h) => {
      if (h.netQuantity <= 0) return false;
      if (assetFilter !== 'ALL' && h.asset_class !== assetFilter) return false;
      return true;
    });
  }, [holdings, assetFilter]);

  const filteredTransactions = useMemo(() => {
    if (assetFilter === 'ALL') return transactions;
    return transactions.filter((tx) => tx.asset_class === assetFilter);
  }, [transactions, assetFilter]);

  const filteredSummary = useMemo(() => {
    let totalValueThb = 0;
    let totalCostThb = 0;
    let totalPnlThb = 0;

    for (const h of filteredHoldings) {
      totalValueThb += h.marketValueThb;
      totalCostThb += h.netCostThb;
      totalPnlThb += h.unrealizedPnlThb;
    }

    const totalRoiPct = totalCostThb > 0 ? (totalPnlThb / totalCostThb) * 100 : 0;

    return {
      totalValueThb,
      totalCostThb,
      totalPnlThb,
      totalRoiPct,
    };
  }, [filteredHoldings]);

  const filteredCashAccounts = useMemo(() => {
    if (assetFilter === 'ALL') return cashAccounts;
    return cashAccounts.filter((acc) => acc.asset_group === assetFilter);
  }, [cashAccounts, assetFilter]);

  const usdCashSummary = useMemo(() => {
    let totalUsd = 0;
    let totalThb = 0;
    for (const acc of filteredCashAccounts) {
      if (String(acc?.currency ?? '').trim().toUpperCase() === 'USD') {
        totalUsd += toFiniteNumber(acc?.balance) ?? 0;
        totalThb += toFiniteNumber(acc?.balance_thb) ?? 0;
      }
    }
    return { totalUsd, totalThb };
  }, [filteredCashAccounts]);

  const handleRefreshAll = () => {
    setActionError(null);
    refetch();
    refetchCash();
    fetchFxUsdThb();
  };

  const handleSaveTransaction = async (payload, editId = null) => {
    setSubmitting(true);
    setActionError(null);
    try {
      if (editId !== null && editId !== undefined) {
        await updateTransaction(editId, payload);
        setToastMsg(`แก้ไขรายการ ${payload.tx_type} ${payload.symbol} เรียบร้อยแล้ว`);
      } else {
        await addTransaction(payload);
        setToastMsg(`บันทึกรายการ ${payload.tx_type} ${payload.symbol} เรียบร้อยแล้ว`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveCashAccount = async (payload, editId = null) => {
    setSubmittingCash(true);
    setActionError(null);
    try {
      if (editId !== null && editId !== undefined) {
        await updateCashAccount(editId, payload);
        setToastMsg(`แก้ไขบัญชีเงินสด "${payload.account_name}" เรียบร้อยแล้ว`);
      } else {
        await addCashAccount(payload);
        setToastMsg(`เพิ่มบัญชีเงินสด "${payload.account_name}" เรียบร้อยแล้ว`);
      }
    } finally {
      setSubmittingCash(false);
    }
  };

  const handleConfirmDeleteCash = async () => {
    if (!confirmDeleteCash?.id) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteCashAccount(confirmDeleteCash.id);
      setToastMsg(`ลบบัญชีเงินสด "${confirmDeleteCash.account_name}" เรียบร้อยแล้ว`);
      setConfirmDeleteCash(null);
    } catch (err) {
      setActionError(err?.message ?? 'ไม่สามารถลบบัญชีเงินสดได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteTx?.id) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteTransaction(confirmDeleteTx.id);
      setToastMsg(
        `ลบรายการ ${confirmDeleteTx.tx_type} ${confirmDeleteTx.symbol} (${formatDateTH(
          confirmDeleteTx.tx_date
        )}) เรียบร้อยแล้ว`
      );
      setConfirmDeleteTx(null);
    } catch (err) {
      setActionError(err?.message ?? 'ไม่สามารถลบรายการได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setDeleting(false);
    }
  };

  const pnlColorClass =
    filteredSummary.totalPnlThb > 0
      ? 'text-[var(--color-success)]'
      : filteredSummary.totalPnlThb < 0
        ? 'text-[var(--color-critical)]'
        : 'text-[var(--text-primary)]';

  const roiColorClass =
    filteredSummary.totalRoiPct > 0
      ? 'text-[var(--color-success)]'
      : filteredSummary.totalRoiPct < 0
        ? 'text-[var(--color-critical)]'
        : 'text-[var(--text-primary)]';

  return (
    <div className="space-y-6">
      {/* Header + Filters + Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              <Coins className="h-4.5 w-4.5" />
            </span>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] md:text-[28px]">
              Crypto &amp; ทองคำแท่ง
            </h2>
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)] md:text-sm">
            ติดตามพอร์ตทองคำแท่งไทย (GOLD_TH) และคริปโตเคอร์เรนซี (CRYPTO) พร้อมประวัติซื้อ-ขาย
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Asset Type Filter (Capsule Pills) */}
          <div
            role="group"
            aria-label="กรองประเภทสินทรัพย์"
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] p-1"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = assetFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAssetFilter(opt.id)}
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors md:text-sm ${
                    active
                      ? 'bg-[var(--btn-ink)] text-[var(--btn-on-ink)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Export / Report */}
          <ExportMenu
            label="Export / Report"
            getReportData={() =>
              buildCryptoGoldTabReport({
                holdings: filteredHoldings,
                transactions: filteredTransactions,
                cashAccounts: filteredCashAccounts,
                totalCashThb:
                  assetFilter === 'CRYPTO'
                    ? cryptoCashThb
                    : assetFilter === 'GOLD_TH'
                      ? goldCashThb
                      : totalCashThb,
                filteredSummary,
              })
            }
          />

          {/* Refresh */}
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={loading || loadingCash}
            className="btn-pill-outline text-xs md:text-sm"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[var(--brand-primary)] ${
                loading || loadingCash ? 'animate-spin' : ''
              }`}
            />
            <span>รีเฟรชข้อมูล</span>
          </button>

          {/* Add Transaction */}
          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setShowTxModal(true);
            }}
            className="btn-pill-ink text-xs md:text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>บันทึกซื้อ-ขาย</span>
          </button>
        </div>
      </div>

      {/* Success Toast */}
      {toastMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--color-success)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-success)_10%,transparent)] px-4 py-3 text-xs text-[var(--color-success)] md:text-sm"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="font-medium">{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            aria-label="ปิดการแจ้งเตือน"
            className="cursor-pointer rounded-full p-1 transition-colors hover:bg-[color-mix(in_srgb,var(--color-success)_16%,transparent)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Error Banner */}
      {(error || cashError || actionError) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--color-critical)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-critical)_10%,transparent)] px-4 py-3 text-xs text-[var(--color-critical)] md:text-sm"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="font-medium">{actionError || error || cashError}</span>
          </div>
          <button
            type="button"
            onClick={handleRefreshAll}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--color-critical)_40%,transparent)] bg-[var(--bg-card)] px-3.5 py-1 text-xs font-semibold text-[var(--color-critical)] transition-colors hover:bg-[color-mix(in_srgb,var(--color-critical)_12%,transparent)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>ลองใหม่</span>
          </button>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <section
        aria-label="สรุปพอร์ต Crypto และทองคำแท่ง"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {/* Card 1: Current Value */}
        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)] md:text-sm">
              มูลค่าปัจจุบันรวม (THB)
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums md:text-3xl">
            {formatThbAmount(filteredSummary.totalValueThb)}
          </p>
          <p className="mt-1.5 text-xs text-[var(--text-muted)] tabular-nums">
            ถือครองอยู่ {filteredHoldings.length} สินทรัพย์
          </p>
        </div>

        {/* Card 2: Total Cost */}
        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)] md:text-sm">
              เงินต้นรวม (THB)
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface-soft)] text-[var(--text-secondary)]">
              <Coins className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums md:text-3xl">
            {formatThbAmount(filteredSummary.totalCostThb)}
          </p>
          <p className="mt-1.5 text-xs text-[var(--text-muted)]">
            ต้นทุนสุทธิรวมค่าธรรมเนียม/ค่าบล็อก
          </p>
        </div>

        {/* Card 3: Unrealized P&L */}
        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)] md:text-sm">
              กำไร/ขาดทุนสุทธิ (THB)
            </span>
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                filteredSummary.totalPnlThb >= 0
                  ? 'bg-[color-mix(in_srgb,var(--color-success)_12%,transparent)] text-[var(--color-success)]'
                  : 'bg-[color-mix(in_srgb,var(--color-critical)_12%,transparent)] text-[var(--color-critical)]'
              }`}
            >
              {filteredSummary.totalPnlThb >= 0 ? (
                <TrendingUp className="h-4 w-4" />
              ) : (
                <TrendingDown className="h-4 w-4" />
              )}
            </span>
          </div>
          <p
            className={`mt-3 font-display text-2xl font-bold tracking-tight tabular-nums md:text-3xl ${pnlColorClass}`}
          >
            {formatSignedThbAmount(filteredSummary.totalPnlThb)}
          </p>
          <p className="mt-1.5 text-xs text-[var(--text-muted)]">
            คำนวณจากราคาล่าสุดในระบบ
          </p>
        </div>

        {/* Card 4: ROI % */}
        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)] md:text-sm">
              ROI รวม (%)
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              <Percent className="h-4 w-4" />
            </span>
          </div>
          <p
            className={`mt-3 font-display text-2xl font-bold tracking-tight tabular-nums md:text-3xl ${roiColorClass}`}
          >
            {formatPercent(filteredSummary.totalRoiPct)}
          </p>
          <p className="mt-1.5 text-xs text-[var(--text-muted)]">
            ผลตอบแทนตามตัวกรองที่เลือก
          </p>
        </div>
      </section>

      {/* Section: Cash Waiting to Invest (Crypto & Gold) */}
      <section className="card-executive overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-bold text-[var(--text-primary)] md:text-lg">
                เงินสดรอลงทุน (Crypto &amp; ทองคำ)
              </h3>
              <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-primary)_30%,transparent)] bg-[var(--brand-tint)] px-3 py-0.5 text-xs font-bold text-[var(--brand-primary)] tabular-nums">
                รวม {formatThbAmount(totalCashThb)}
              </span>
              {usdCashSummary.totalUsd > 0 && (
                <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-3 py-0.5 text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                  USD: ${formatNumber(usdCashSummary.totalUsd, 2)} (≈{' '}
                  {formatThbAmount(usdCashSummary.totalThb)})
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)] tabular-nums">
              Crypto: {formatThbAmount(cryptoCashThb)} • ทองคำไทย: {formatThbAmount(goldCashThb)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingCash(null);
              setShowCashModal(true);
            }}
            className="btn-pill-cobalt text-xs md:text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>เพิ่มบัญชีเงินสด</span>
          </button>
        </div>

        {loadingCash && filteredCashAccounts.length === 0 ? (
          <div className="flex items-center justify-center gap-2 px-5 py-8 text-sm text-[var(--text-muted)]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--brand-primary)]" />
            <span>กำลังโหลดข้อมูลบัญชีเงินสด...</span>
          </div>
        ) : filteredCashAccounts.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-[var(--text-muted)] md:text-sm">
            ยังไม่มีบัญชีเงินสดรอลงทุนในหมวดนี้ กดปุ่ม &quot;+ เพิ่มบัญชีเงินสด&quot; เพื่อเริ่มต้นบันทึก
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs md:text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  <th className="px-5 py-3">ชื่อบัญชี</th>
                  <th className="px-4 py-3">พอร์ต</th>
                  <th className="px-4 py-3 text-right">ยอดคงเหลือ</th>
                  <th className="px-4 py-3 text-right">ยอดเทียบเท่า (THB)</th>
                  <th className="px-4 py-3">หมายเหตุ</th>
                  <th className="px-5 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filteredCashAccounts.map((acc) => {
                  const groupBadge = getAssetClassBadge(acc.asset_group);
                  const accCurrency = String(acc?.currency ?? 'THB').trim().toUpperCase();
                  const isUsdAcc = accCurrency === 'USD';
                  const isUsdtAcc = accCurrency === 'USDT';
                  const fxLabel = isUsdAcc || isUsdtAcc ? formatFxRate(acc.fx_rate_thb) : null;
                  const currencyBadgeClass = isUsdAcc
                    ? 'border-[color-mix(in_srgb,var(--brand-primary)_32%,transparent)] bg-[var(--brand-tint)] text-[var(--brand-primary)]'
                    : isUsdtAcc
                      ? 'border-[color-mix(in_srgb,var(--color-warning)_40%,transparent)] bg-[color-mix(in_srgb,var(--color-warning)_14%,transparent)] text-[var(--color-attention)] dark:text-[var(--color-warning)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-secondary)]';

                  return (
                    <tr
                      key={acc.id}
                      className="transition-colors hover:bg-[var(--bg-surface-soft)]"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-display font-bold text-[var(--text-primary)]">
                            {acc.account_name}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${currencyBadgeClass}`}
                          >
                            {accCurrency}
                          </span>
                        </div>
                        {acc.updated_at && (
                          <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                            อัปเดต {formatDateTimeTH(acc.updated_at)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${groupBadge.className}`}
                        >
                          {groupBadge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {isUsdAcc
                            ? `$${formatNumber(acc.balance, 2)} USD`
                            : isUsdtAcc
                              ? `${formatNumber(acc.balance, 2)} USDT`
                              : formatThbAmount(acc.balance)}
                        </div>
                        {fxLabel && (
                          <div className="text-[11px] text-[var(--text-muted)]">
                            เรท {fxLabel} {isUsdAcc ? 'THB/USD' : 'THB/USDT'}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold text-[var(--brand-primary)] tabular-nums">
                        {formatThbAmount(acc.balance_thb)}
                      </td>
                      <td className="max-w-[200px] truncate px-4 py-3.5 text-xs text-[var(--text-muted)]">
                        {acc.note || '—'}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCash(acc);
                              setShowCashModal(true);
                            }}
                            aria-label={`แก้ไขบัญชี ${acc.account_name}`}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--brand-tint)] hover:text-[var(--brand-primary)]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>แก้ไข</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCash(acc)}
                            aria-label={`ลบบัญชี ${acc.account_name}`}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[color-mix(in_srgb,var(--color-critical)_40%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-critical)_10%,transparent)] hover:text-[var(--color-critical)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>ลบ</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Table 1: Current Holdings */}
      <section className="card-executive overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-4">
          <div>
            <h3 className="font-display text-base font-bold text-[var(--text-primary)] md:text-lg">
              พอร์ตถือครองปัจจุบัน
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              แสดงเฉพาะสินทรัพย์ที่มีจำนวนถือครองคงเหลือมากกว่า 0
            </p>
          </div>
          <span className="rounded-full bg-[var(--bg-surface-soft)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
            {filteredHoldings.length} รายการ
          </span>
        </div>

        {loading && filteredHoldings.length === 0 ? (
          <div className="flex items-center justify-center gap-2 px-5 py-10 text-sm text-[var(--text-muted)]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--brand-primary)]" />
            <span>กำลังโหลดข้อมูลพอร์ตถือครอง...</span>
          </div>
        ) : filteredHoldings.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-[var(--text-muted)] md:text-sm">
            ยังไม่มีสินทรัพย์ที่ถือครองในหมวดนี้ กดปุ่ม &quot;+ บันทึกซื้อ-ขาย&quot; เพื่อเพิ่มรายการแรก
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left text-xs md:text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  <th className="px-5 py-3">สินทรัพย์</th>
                  <th className="px-4 py-3 text-right">จำนวนถือครอง</th>
                  <th className="px-4 py-3 text-right">ต้นทุนเฉลี่ย (THB)</th>
                  <th className="px-4 py-3 text-right">ราคาล่าสุด (THB)</th>
                  <th className="px-4 py-3 text-right">เงินต้นรวม</th>
                  <th className="px-4 py-3 text-right">มูลค่าปัจจุบัน</th>
                  <th className="px-5 py-3 text-right">กำไร/ขาดทุน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filteredHoldings.map((item) => {
                  const classBadge = getAssetClassBadge(item.asset_class);
                  const rowPnlTone =
                    item.unrealizedPnlThb > 0
                      ? 'text-[var(--color-success)]'
                      : item.unrealizedPnlThb < 0
                        ? 'text-[var(--color-critical)]'
                        : 'text-[var(--text-muted)]';

                  return (
                    <tr
                      key={item.symbol}
                      className="transition-colors hover:bg-[var(--bg-surface-soft)]"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display font-bold text-[var(--text-primary)]">
                            {item.symbol}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${classBadge.className}`}
                          >
                            {classBadge.label}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {item.asset_name}
                          {item.market_source ? ` • ${item.market_source}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                        <div>{formatAssetQuantity(item.netQuantity, item.asset_class)}</div>
                        <div className="text-[11px] font-normal text-[var(--text-muted)]">
                          {item.asset_class === 'GOLD_TH'
                            ? getGoldDisplayUnit(item.symbol, item.unit).full
                            : item.unit}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-medium text-[var(--text-secondary)] tabular-nums">
                        {formatThbAmount(item.avgCostThb)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {item.latestPriceThb !== null
                            ? formatThbAmount(item.latestPriceThb)
                            : '—'}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {item.latestPriceDate ? formatDateTH(item.latestPriceDate) : 'ยังไม่มีราคา'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-medium text-[var(--text-secondary)] tabular-nums">
                        {formatThbAmount(item.netCostThb)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                        {formatThbAmount(item.marketValueThb)}
                      </td>
                      <td className={`px-5 py-3.5 text-right tabular-nums ${rowPnlTone}`}>
                        <div className="font-semibold">
                          {formatSignedThbAmount(item.unrealizedPnlThb)}
                        </div>
                        <div className="text-xs font-semibold">
                          ({formatPercent(item.roiPct)})
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Table 2: Transaction History */}
      <section className="card-executive overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-4">
          <div>
            <h3 className="font-display text-base font-bold text-[var(--text-primary)] md:text-lg">
              ประวัติรายการซื้อ-ขาย (Transactions)
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              เรียงจากรายการล่าสุดลงมา
            </p>
          </div>
          <span className="rounded-full bg-[var(--bg-surface-soft)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
            {filteredTransactions.length} รายการ
          </span>
        </div>

        {loading && filteredTransactions.length === 0 ? (
          <div className="flex items-center justify-center gap-2 px-5 py-10 text-sm text-[var(--text-muted)]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--brand-primary)]" />
            <span>กำลังโหลดประวัติรายการ...</span>
          </div>
        ) : filteredTransactions.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-[var(--text-muted)] md:text-sm">
            ยังไม่มีประวัติรายการซื้อ-ขายในหมวดนี้
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-xs md:text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  <th className="px-5 py-3">วันที่</th>
                  <th className="px-4 py-3">ประเภท</th>
                  <th className="px-4 py-3">สินทรัพย์</th>
                  <th className="px-4 py-3 text-right">จำนวน</th>
                  <th className="px-4 py-3 text-right">ราคา/หน่วย</th>
                  <th className="px-4 py-3 text-right">ค่าธรรมเนียม/ค่าบล็อก</th>
                  <th className="px-4 py-3 text-right">ยอดรวม (THB)</th>
                  <th className="px-4 py-3">หมายเหตุ</th>
                  <th className="px-5 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filteredTransactions.map((tx) => {
                  const typeBadge = getTxTypeBadge(tx.tx_type);
                  const exchangeBadge = getExchangeBadge(tx.exchange);
                  const assetMeta = assetNameBySymbol.get(tx.symbol);
                  const txCurrencyNorm = String(tx?.tx_currency ?? 'THB').trim().toUpperCase();
                  const isUsdtTx = txCurrencyNorm === 'USDT';
                  const isUsdTx = txCurrencyNorm === 'USD';
                  const isGoldTx = tx.asset_class === 'GOLD_TH';
                  const goldUnit = isGoldTx
                    ? getGoldDisplayUnit(tx.symbol, assetMeta?.unit)
                    : null;
                  const fxRateLabel = isUsdtTx || isUsdTx ? formatFxRate(tx.fx_rate_thb) : null;
                  return (
                    <tr
                      key={tx.id ?? `${tx.tx_date}-${tx.symbol}-${tx.quantity}`}
                      className="transition-colors hover:bg-[var(--bg-surface-soft)]"
                    >
                      <td className="whitespace-nowrap px-5 py-3 text-[var(--text-secondary)] tabular-nums">
                        {formatDateTH(tx.tx_date)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${typeBadge.className}`}
                        >
                          {typeBadge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-display font-bold text-[var(--text-primary)]">
                            {tx.symbol}
                          </span>
                          {(isGoldTx || isUsdTx || isUsdtTx) && (
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                isUsdTx
                                  ? 'border-[color-mix(in_srgb,var(--brand-primary)_32%,transparent)] bg-[var(--brand-tint)] text-[var(--brand-primary)]'
                                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {txCurrencyNorm}
                            </span>
                          )}
                          {exchangeBadge && (
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${exchangeBadge.className}`}
                            >
                              {exchangeBadge.label}
                            </span>
                          )}
                        </div>
                        {assetMeta?.asset_name && (
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {assetMeta.asset_name}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-[var(--text-primary)] tabular-nums">
                        <span>{formatAssetQuantity(tx.quantity, tx.asset_class)}</span>
                        {goldUnit?.short && (
                          <span className="ml-1 text-[11px] font-semibold text-[var(--text-muted)]">
                            {goldUnit.short}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                        {isUsdTx ? (
                          <>
                            <div className="font-medium text-[var(--text-primary)]">
                              {formatUsdPriceAmount(tx.price_per_unit)}
                            </div>
                            {fxRateLabel && (
                              <div className="text-[11px] text-[var(--text-muted)]">
                                เรท {fxRateLabel} THB/USD
                              </div>
                            )}
                          </>
                        ) : isUsdtTx ? (
                          <>
                            <div className="font-medium text-[var(--text-primary)]">
                              {formatUsdtAmount(tx.price_per_unit)}
                            </div>
                            {fxRateLabel && (
                              <div className="text-[11px] text-[var(--text-muted)]">
                                เรท {fxRateLabel} THB/USDT
                              </div>
                            )}
                          </>
                        ) : (
                          formatThbAmount(tx.price_per_unit)
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-[var(--text-muted)] tabular-nums">
                        {isUsdTx && tx.fee > 0
                          ? formatUsdPriceAmount(tx.fee)
                          : formatThbAmount(tx.fee)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                        {formatThbAmount(tx.total_amount_thb)}
                      </td>
                      <td className="max-w-[200px] truncate px-4 py-3 text-xs text-[var(--text-muted)]">
                        {tx.note || '—'}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTx(tx);
                              setShowTxModal(true);
                            }}
                            aria-label={`แก้ไขรายการ ${tx.symbol}`}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--brand-tint)] hover:text-[var(--brand-primary)]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>แก้ไข</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTx(tx)}
                            aria-label={`ลบรายการ ${tx.symbol}`}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[color-mix(in_srgb,var(--color-critical)_40%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-critical)_10%,transparent)] hover:text-[var(--color-critical)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>ลบ</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add / Edit Transaction Modal */}
      <OtherAssetTxModal
        isOpen={showTxModal}
        onClose={() => {
          setShowTxModal(false);
          setEditingTx(null);
        }}
        assets={assets}
        defaultUsdtRate={defaultUsdtRate}
        defaultUsdThbRate={fxUsdThb}
        initialData={editingTx}
        onSubmit={handleSaveTransaction}
        submitting={submitting}
      />

      {/* Add / Edit Other Cash Account Modal */}
      <OtherCashModal
        isOpen={showCashModal}
        onClose={() => {
          setShowCashModal(false);
          setEditingCash(null);
        }}
        initialData={editingCash}
        defaultUsdtRate={defaultUsdtRate}
        defaultUsdThbRate={fxUsdThb}
        onSubmit={handleSaveCashAccount}
        submitting={submittingCash}
      />

      {/* Delete Cash Account Confirmation Modal */}
      {confirmDeleteCash && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-other-cash-title"
          onClick={() => {
            if (!deleting) setConfirmDeleteCash(null);
          }}
          className="modal-backdrop-global fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal-container-global w-full max-w-md p-6"
          >
            <h3
              id="confirm-delete-other-cash-title"
              className="font-display text-base font-bold text-[var(--text-primary)]"
            >
              ยืนยันการลบบัญชีเงินสด
            </h3>
            <p className="mt-2 text-xs text-[var(--text-secondary)] md:text-sm">
              คุณต้องการลบบัญชีเงินสด{' '}
              <span className="font-semibold text-[var(--text-primary)]">
                {confirmDeleteCash.account_name}
              </span>{' '}
              ยอดเทียบเท่า{' '}
              <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                {formatThbAmount(confirmDeleteCash.balance_thb)}
              </span>{' '}
              ใช่หรือไม่?
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteCash(null)}
                className="btn-pill-outline text-xs md:text-sm"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDeleteCash}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--color-critical)] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60 md:text-sm"
              >
                {deleting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>กำลังลบ...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" />
                    <span>ยืนยันการลบ</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteTx && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-other-tx-title"
          onClick={() => {
            if (!deleting) setConfirmDeleteTx(null);
          }}
          className="modal-backdrop-global fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal-container-global w-full max-w-md p-6"
          >
            <h3
              id="confirm-delete-other-tx-title"
              className="font-display text-base font-bold text-[var(--text-primary)]"
            >
              ยืนยันการลบรายการซื้อ-ขาย
            </h3>
            <p className="mt-2 text-xs text-[var(--text-secondary)] md:text-sm">
              คุณต้องการลบรายการ{' '}
              <span className="font-semibold text-[var(--text-primary)]">
                {confirmDeleteTx.tx_type} {confirmDeleteTx.symbol}
              </span>{' '}
              จำนวน{' '}
              <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                {formatAssetQuantity(confirmDeleteTx.quantity, confirmDeleteTx.asset_class)}
              </span>{' '}
              ยอดรวม{' '}
              <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                {formatThbAmount(confirmDeleteTx.total_amount_thb)}
              </span>{' '}
              วันที่ {formatDateTH(confirmDeleteTx.tx_date)} ใช่หรือไม่?
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteTx(null)}
                className="btn-pill-outline text-xs md:text-sm"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--color-critical)] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60 md:text-sm"
              >
                {deleting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>กำลังลบ...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" />
                    <span>ยืนยันการลบ</span>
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
