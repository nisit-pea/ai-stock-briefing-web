import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Coins,
  Landmark,
  Loader2,
  Pencil,
  Percent,
  Plus,
  ReceiptText,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useOtherAssets } from '../../hooks/useOtherAssets';
import { usePvdLogs } from '../../hooks/usePvdLogs';
import { useInsurance } from '../../hooks/useInsurance';
import { formatDateTH, formatNumber, formatPercent, toFiniteNumber } from '../../lib/formatters';
import { formatSignedThbAmount, formatThbAmount } from '../../utils/portfolioCalculations';
import { FundTxModal } from './FundTxModal';
import { PvdLogModal } from './PvdLogModal';
import { ExportMenu } from './ExportMenu';
import { buildRetirementTabReport } from '../../utils/buildFullWealthReport';

const RETIREMENT_FUND_CLASSES = ['RMF', 'LTF'];

function getFundClassBadge(assetClass) {
  const cls = String(assetClass ?? '').trim().toUpperCase();
  if (cls === 'RMF') {
    return 'border-[color-mix(in_srgb,var(--brand-primary)_32%,transparent)] bg-[var(--brand-tint)] text-[var(--brand-primary)]';
  }
  if (cls === 'LTF') {
    return 'border-[color-mix(in_srgb,var(--color-success)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-success)_12%,transparent)] text-[var(--color-success)]';
  }
  return 'border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-secondary)]';
}

function getFundTxTypeBadge(txType) {
  const type = String(txType ?? '').trim().toUpperCase();
  if (type === 'BUY') {
    return {
      label: 'BUY',
      className:
        'border-[color-mix(in_srgb,var(--color-success)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-success)_12%,transparent)] text-[var(--color-success)]',
    };
  }
  if (type === 'SELL') {
    return {
      label: 'SELL',
      className:
        'border-[color-mix(in_srgb,var(--color-critical)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-critical)_12%,transparent)] text-[var(--color-critical)]',
    };
  }
  if (type === 'SWITCH_IN') {
    return {
      label: 'SWITCH_IN',
      className:
        'border-[color-mix(in_srgb,var(--brand-primary)_35%,transparent)] bg-[var(--brand-tint)] text-[var(--brand-primary)]',
    };
  }
  return {
    label: type || 'SWITCH_OUT',
    className:
      'border-[color-mix(in_srgb,var(--color-warning)_40%,transparent)] bg-[color-mix(in_srgb,var(--color-warning)_14%,transparent)] text-[var(--color-attention)] dark:text-[var(--color-warning)]',
  };
}

function resolveTxYear(tx) {
  const explicitYear = Number(tx?.tax_year);
  if (Number.isFinite(explicitYear) && explicitYear >= 2000 && explicitYear <= 2100) {
    return explicitYear;
  }
  const dateYear = Number(String(tx?.tx_date ?? '').slice(0, 4));
  return Number.isFinite(dateYear) && dateYear >= 2000 ? dateYear : null;
}

function resolvePaymentYear(pay) {
  const explicitYear = Number(pay?.tax_year);
  if (Number.isFinite(explicitYear) && explicitYear >= 2000 && explicitYear <= 2100) {
    return explicitYear;
  }
  const dateYear = Number(String(pay?.payment_date ?? '').slice(0, 4));
  return Number.isFinite(dateYear) && dateYear >= 2000 ? dateYear : null;
}

export function RetirementFundsView() {
  const {
    assets: fundAssets,
    holdings: fundHoldings,
    transactions: fundTransactions,
    summary: fundSummary,
    loading: loadingFunds,
    error: fundsError,
    refetch: refetchFunds,
    addTransaction: addFundTransaction,
    updateTransaction: updateFundTransaction,
    deleteTransaction: deleteFundTransaction,
  } = useOtherAssets(RETIREMENT_FUND_CLASSES);

  const {
    logs: pvdLogs,
    latestLog: latestPvdLog,
    loading: loadingPvd,
    error: pvdError,
    refetch: refetchPvd,
    upsertPvdLog,
    updatePvdLog,
    deletePvdLog,
  } = usePvdLogs();

  const {
    payments: insurancePayments,
    loading: loadingInsurance,
    refetch: refetchInsurance,
  } = useInsurance();

  const [myLedgerInsuranceRows, setMyLedgerInsuranceRows] = useState([]);
  const [loadingMyLedgerInsurance, setLoadingMyLedgerInsurance] = useState(false);

  const fetchMyLedgerInsurance = useCallback(async () => {
    if (!supabase) {
      setMyLedgerInsuranceRows([]);
      return;
    }

    setLoadingMyLedgerInsurance(true);
    try {
      const { data, error } = await supabase
        .from('external_tax_deductions')
        .select('tax_year, net_amount, item_count, is_enabled')
        .eq('source', 'my-ledger')
        .eq('tax_category', 'insurance')
        .eq('is_enabled', true);

      if (error) throw error;
      setMyLedgerInsuranceRows(Array.isArray(data) ? data : []);
    } catch (err) {
      console.warn('Failed to fetch My Ledger insurance deductions:', err);
      setMyLedgerInsuranceRows([]);
    } finally {
      setLoadingMyLedgerInsurance(false);
    }
  }, []);

  useEffect(() => {
    fetchMyLedgerInsurance();
  }, [fetchMyLedgerInsurance]);

  const currentYear = new Date().getFullYear();
  const [selectedTaxYear, setSelectedTaxYear] = useState(currentYear);
  const [showFundModal, setShowFundModal] = useState(false);
  const [editingFundTx, setEditingFundTx] = useState(null);
  const [showPvdModal, setShowPvdModal] = useState(false);
  const [editingPvdLog, setEditingPvdLog] = useState(null);
  const [submittingFund, setSubmittingFund] = useState(false);
  const [submittingPvd, setSubmittingPvd] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null); // { kind: 'fund' | 'pvd', item }
  const [deleting, setDeleting] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const [actionError, setActionError] = useState(null);

  const fundAssetMap = useMemo(() => {
    const map = new Map();
    for (const a of fundAssets) {
      map.set(a.symbol, a);
    }
    return map;
  }, [fundAssets]);

  const activeFundHoldings = useMemo(
    () => fundHoldings.filter((h) => h.netQuantity > 0),
    [fundHoldings]
  );

  // Tax year selector options: all tax_years from RMF transactions + insurance payments + enabled My Ledger insurance + currentYear
  const availableTaxYears = useMemo(() => {
    const yearSet = new Set([currentYear]);
    for (const tx of fundTransactions) {
      const yr = resolveTxYear(tx);
      if (yr !== null) yearSet.add(yr);
    }
    for (const pay of insurancePayments) {
      const yr = resolvePaymentYear(pay);
      if (yr !== null) yearSet.add(yr);
    }
    for (const row of myLedgerInsuranceRows) {
      if (row?.is_enabled !== true) continue;
      const yr = Number(row?.tax_year);
      const net = toFiniteNumber(row?.net_amount);
      if (Number.isFinite(yr) && yr >= 2000 && yr <= 2100 && net !== null && net > 0) {
        yearSet.add(yr);
      }
    }
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [fundTransactions, insurancePayments, myLedgerInsuranceRows, currentYear]);

  // Annual RMF tax deduction summary: strictly asset_class === 'RMF' && tx_type === 'BUY' && is_tax_deductible === true
  const rmfTaxSummary = useMemo(() => {
    let totalAmountThb = 0;
    let purchaseCount = 0;

    for (const tx of fundTransactions) {
      const yr = resolveTxYear(tx);
      if (
        yr === selectedTaxYear &&
        tx.asset_class === 'RMF' &&
        tx.tx_type === 'BUY' &&
        tx.is_tax_deductible === true
      ) {
        totalAmountThb += tx.total_amount_thb;
        purchaseCount += 1;
      }
    }

    return { totalAmountThb, purchaseCount };
  }, [fundTransactions, selectedTaxYear]);

  // Annual life insurance tax deduction summary: strictly is_tax_deductible === true for selectedTaxYear
  const insuranceTaxSummary = useMemo(() => {
    let totalAmountThb = 0;
    let paymentCount = 0;

    for (const pay of insurancePayments) {
      const yr = resolvePaymentYear(pay);
      if (yr === selectedTaxYear && pay.is_tax_deductible === true) {
        totalAmountThb += pay.amount_thb;
        paymentCount += 1;
      }
    }

    return { totalAmountThb, paymentCount };
  }, [insurancePayments, selectedTaxYear]);

  // Annual life insurance tax deduction synced from My Ledger (only when is_enabled === true)
  const myLedgerInsuranceSummary = useMemo(() => {
    let amountThb = 0;
    let itemCount = 0;

    for (const row of myLedgerInsuranceRows) {
      if (row?.is_enabled !== true) continue;
      const yr = Number(row?.tax_year);
      if (yr === selectedTaxYear) {
        const net = toFiniteNumber(row?.net_amount);
        if (net !== null && net > 0) {
          amountThb += net;
        }
        const count = toFiniteNumber(row?.item_count);
        if (count !== null && count > 0) {
          itemCount += count;
        }
      }
    }

    return { amountThb, itemCount };
  }, [myLedgerInsuranceRows, selectedTaxYear]);

  const combinedInsuranceTaxThb =
    insuranceTaxSummary.totalAmountThb + myLedgerInsuranceSummary.amountThb;

  const totalTaxDeductionThb =
    rmfTaxSummary.totalAmountThb + combinedInsuranceTaxThb;

  // Latest PVD summary metrics
  const pvdLatestMetrics = useMemo(() => {
    if (!latestPvdLog) return null;
    const totalPrincipal = latestPvdLog.employee_contrib + latestPvdLog.employer_contrib;
    const totalBenefit = latestPvdLog.employee_benefit + latestPvdLog.employer_benefit;
    const roiPct = totalPrincipal > 0 ? (totalBenefit / totalPrincipal) * 100 : 0;
    return {
      totalValue: latestPvdLog.total_value,
      totalPrincipal,
      totalBenefit,
      roiPct,
      investmentPlan: latestPvdLog.investment_plan || 'ไม่ระบุแผน',
      recordDate: latestPvdLog.record_date,
    };
  }, [latestPvdLog]);

  const isRefreshing =
    loadingFunds || loadingPvd || loadingInsurance || loadingMyLedgerInsurance;

  const handleRefreshAll = () => {
    setActionError(null);
    refetchFunds();
    refetchPvd();
    refetchInsurance();
    fetchMyLedgerInsurance();
  };

  const handleSaveFundTx = async (payload, editId = null) => {
    setSubmittingFund(true);
    setActionError(null);
    try {
      if (editId !== null && editId !== undefined) {
        await updateFundTransaction(editId, payload);
        setToastMsg(`แก้ไขรายการ ${payload.tx_type} ${payload.symbol} เรียบร้อยแล้ว`);
      } else {
        await addFundTransaction(payload);
        setToastMsg(`บันทึกรายการ ${payload.tx_type} ${payload.symbol} เรียบร้อยแล้ว`);
      }
    } finally {
      setSubmittingFund(false);
    }
  };

  const handleSavePvd = async (payload, editId = null) => {
    setSubmittingPvd(true);
    setActionError(null);
    try {
      if (editId !== null && editId !== undefined) {
        await updatePvdLog(editId, payload);
        setToastMsg(`แก้ไขประวัติ PVD ประจำวันที่ ${formatDateTH(payload.record_date)} เรียบร้อยแล้ว`);
      } else {
        await upsertPvdLog(payload);
        setToastMsg(`อัปเดตยอด PVD ประจำวันที่ ${formatDateTH(payload.record_date)} เรียบร้อยแล้ว`);
      }
    } finally {
      setSubmittingPvd(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete?.item?.id) return;
    setDeleting(true);
    setActionError(null);
    try {
      if (confirmDelete.kind === 'fund') {
        await deleteFundTransaction(confirmDelete.item.id);
        setToastMsg(
          `ลบรายการกองทุน ${confirmDelete.item.tx_type} ${confirmDelete.item.symbol} เรียบร้อยแล้ว`
        );
      } else {
        await deletePvdLog(confirmDelete.item.id);
        setToastMsg(
          `ลบประวัติ PVD วันที่ ${formatDateTH(confirmDelete.item.record_date)} เรียบร้อยแล้ว`
        );
      }
      setConfirmDelete(null);
    } catch (err) {
      setActionError(err?.message ?? 'ไม่สามารถลบรายการได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setDeleting(false);
    }
  };

  const fundPnlTone =
    fundSummary.totalPnlThb > 0
      ? 'text-[var(--color-success)]'
      : fundSummary.totalPnlThb < 0
        ? 'text-[var(--color-critical)]'
        : 'text-[var(--text-primary)]';

  const fundRoiTone =
    fundSummary.totalRoiPct > 0
      ? 'text-[var(--color-success)]'
      : fundSummary.totalRoiPct < 0
        ? 'text-[var(--color-critical)]'
        : 'text-[var(--text-primary)]';

  return (
    <div className="space-y-6">
      {/* Page Header + Action Buttons */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              <Landmark className="h-4.5 w-4.5" />
            </span>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] md:text-[28px]">
              RMF / LTF &amp; PVD
            </h2>
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)] md:text-sm">
            พอร์ตกองทุนลดหย่อนภาษี RMF / LTF, สรุปยอดลดหย่อนรายปี และกองทุนสำรองเลี้ยงชีพ (PVD)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ExportMenu
            label="Export / Report"
            getReportData={() =>
              buildRetirementTabReport({
                holdings: activeFundHoldings,
                transactions: fundTransactions,
                fundSummary,
                pvdLogs,
                latestPvdLog,
                insurancePayments,
              })
            }
          />

          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={isRefreshing}
            className="btn-pill-outline text-xs md:text-sm"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[var(--brand-primary)] ${
                isRefreshing ? 'animate-spin' : ''
              }`}
            />
            <span>รีเฟรชข้อมูล</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingFundTx(null);
              setShowFundModal(true);
            }}
            className="btn-pill-ink text-xs md:text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>บันทึกรายการกองทุน</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingPvdLog(null);
              setShowPvdModal(true);
            }}
            className="btn-pill-cobalt text-xs md:text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>อัปเดตยอด PVD</span>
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

      {/* Error Alert */}
      {(fundsError || pvdError || actionError) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--color-critical)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-critical)_10%,transparent)] px-4 py-3 text-xs text-[var(--color-critical)] md:text-sm"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="font-medium">{actionError || fundsError || pvdError}</span>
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

      {/* Annual Tax Deduction Card (RMF + Life Insurance) */}
      <section
        aria-label="สรุปลดหย่อนภาษีรายปี"
        className="card-executive p-5 md:p-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              <ReceiptText className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-base font-bold text-[var(--text-primary)] md:text-lg">
                  สรุปยอดลดหย่อนภาษีรายปี (RMF + ประกันชีวิต)
                </h3>
                <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-primary)_30%,transparent)] bg-[var(--brand-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-primary)] tabular-nums">
                  RMF {rmfTaxSummary.purchaseCount} ครั้ง
                </span>
                <span className="rounded-full border border-[color-mix(in_srgb,var(--color-success)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-success)_12%,transparent)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-success)] tabular-nums">
                  ประกันชีวิต {insuranceTaxSummary.paymentCount} งวด
                </span>
                {myLedgerInsuranceSummary.amountThb > 0 && (
                  <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-primary)_30%,transparent)] bg-[var(--brand-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-primary)] tabular-nums">
                    My Ledger +{formatThbAmount(myLedgerInsuranceSummary.amountThb)}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                รวมยอดซื้อ RMF (เฉพาะ BUY ที่ลดหย่อนได้) และยอดเบี้ยประกันชีวิตที่ระบุลดหย่อนภาษีในปีนั้น
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:justify-end">
            <label htmlFor="rmf-tax-year-select" className="sr-only">
              เลือกปีภาษี
            </label>
            <select
              id="rmf-tax-year-select"
              value={selectedTaxYear}
              onChange={(e) => setSelectedTaxYear(Number(e.target.value))}
              className="input-executive cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold tabular-nums md:text-sm"
            >
              {availableTaxYears.map((yr) => (
                <option key={yr} value={yr}>
                  ปีภาษี {yr}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Breakdown: RMF + Life Insurance = Total Deduction */}
        <div className="mt-5 grid grid-cols-1 items-center gap-3 border-t border-[var(--border-hairline)] pt-5 md:grid-cols-[1fr_auto_1fr_auto_1.2fr]">
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-4 py-3.5">
            <p className="text-xs font-semibold text-[var(--text-muted)]">
              ยอดซื้อ RMF (ปี {selectedTaxYear})
            </p>
            <p className="mt-1 font-display text-lg font-bold text-[var(--text-primary)] tabular-nums md:text-xl">
              {formatThbAmount(rmfTaxSummary.totalAmountThb)}
            </p>
          </div>

          <div className="hidden text-center font-display text-xl font-bold text-[var(--text-muted)] md:block">
            +
          </div>

          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <p className="text-xs font-semibold text-[var(--text-muted)]">
                ยอดเบี้ยประกันชีวิต (ปี {selectedTaxYear})
              </p>
              {myLedgerInsuranceSummary.amountThb > 0 && (
                <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-primary)_28%,transparent)] bg-[var(--brand-tint)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand-primary)]">
                  รวม My Ledger
                </span>
              )}
            </div>
            <p className="mt-1 font-display text-lg font-bold text-[var(--text-primary)] tabular-nums md:text-xl">
              {formatThbAmount(combinedInsuranceTaxThb)}
            </p>
            {myLedgerInsuranceSummary.amountThb > 0 && (
              <p className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
                {insuranceTaxSummary.totalAmountThb > 0
                  ? `ในแอป ${formatThbAmount(insuranceTaxSummary.totalAmountThb)} + My Ledger ${formatThbAmount(myLedgerInsuranceSummary.amountThb)}`
                  : `ซิงก์จาก My Ledger ${formatThbAmount(myLedgerInsuranceSummary.amountThb)}${
                      myLedgerInsuranceSummary.itemCount > 0
                        ? ` (${myLedgerInsuranceSummary.itemCount} รายการ)`
                        : ''
                    }`}
              </p>
            )}
          </div>

          <div className="hidden text-center font-display text-xl font-bold text-[var(--text-muted)] md:block">
            =
          </div>

          <div className="rounded-2xl border border-[color-mix(in_srgb,var(--brand-primary)_30%,transparent)] bg-[var(--brand-tint)] px-4 py-3.5 text-left md:text-right">
            <p className="text-xs font-semibold text-[var(--brand-primary)]">
              ยอดลดหย่อนภาษีรวมปี {selectedTaxYear}
            </p>
            <p className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--brand-primary)] tabular-nums md:text-3xl">
              {formatThbAmount(totalTaxDeductionThb)}
            </p>
          </div>
        </div>
      </section>

      {/* ==================== SECTION 1: RMF / LTF PORTFOLIO ==================== */}
      <div className="space-y-4">
        <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
          ส่วนที่ 1 — พอร์ตกองทุน RMF / LTF
        </h3>

        {/* 4 KPI Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
              {formatThbAmount(fundSummary.totalValueThb)}
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)] tabular-nums">
              ถือครองอยู่ {activeFundHoldings.length} กองทุน
            </p>
          </div>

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
              {formatThbAmount(fundSummary.totalCostThb)}
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              ต้นทุนสุทธิ RMF + LTF
            </p>
          </div>

          <div className="card-executive flex flex-col justify-between p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-muted)] md:text-sm">
                กำไร/ขาดทุนสุทธิ (THB)
              </span>
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                  fundSummary.totalPnlThb >= 0
                    ? 'bg-[color-mix(in_srgb,var(--color-success)_12%,transparent)] text-[var(--color-success)]'
                    : 'bg-[color-mix(in_srgb,var(--color-critical)_12%,transparent)] text-[var(--color-critical)]'
                }`}
              >
                {fundSummary.totalPnlThb >= 0 ? (
                  <TrendingUp className="h-4 w-4" />
                ) : (
                  <TrendingDown className="h-4 w-4" />
                )}
              </span>
            </div>
            <p
              className={`mt-3 font-display text-2xl font-bold tracking-tight tabular-nums md:text-3xl ${fundPnlTone}`}
            >
              {formatSignedThbAmount(fundSummary.totalPnlThb)}
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              คำนวณจาก NAV ล่าสุดในระบบ
            </p>
          </div>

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
              className={`mt-3 font-display text-2xl font-bold tracking-tight tabular-nums md:text-3xl ${fundRoiTone}`}
            >
              {formatPercent(fundSummary.totalRoiPct)}
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              ผลตอบแทนสะสม RMF / LTF
            </p>
          </div>
        </section>

        {/* Fund Holdings Table */}
        <section className="card-executive overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-4">
            <h4 className="font-display text-base font-bold text-[var(--text-primary)]">
              พอร์ตกองทุนถือครองปัจจุบัน
            </h4>
            <span className="rounded-full bg-[var(--bg-surface-soft)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
              {activeFundHoldings.length} กองทุน
            </span>
          </div>

          {loadingFunds && activeFundHoldings.length === 0 ? (
            <div className="flex items-center justify-center gap-2 px-5 py-10 text-sm text-[var(--text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--brand-primary)]" />
              <span>กำลังโหลดพอร์ตกองทุน...</span>
            </div>
          ) : activeFundHoldings.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-[var(--text-muted)] md:text-sm">
              ยังไม่มีกองทุน RMF / LTF ที่ถือครองอยู่ กดปุ่ม &quot;+ บันทึกรายการกองทุน&quot;
              เพื่อเริ่มต้นบันทึก
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-left text-xs md:text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    <th className="px-5 py-3">กองทุน</th>
                    <th className="px-4 py-3 text-right">จำนวนหน่วย</th>
                    <th className="px-4 py-3 text-right">ต้นทุนเฉลี่ย</th>
                    <th className="px-4 py-3 text-right">NAV ล่าสุด</th>
                    <th className="px-4 py-3 text-right">เงินต้นรวม</th>
                    <th className="px-4 py-3 text-right">มูลค่าปัจจุบัน</th>
                    <th className="px-5 py-3 text-right">กำไร/ขาดทุน</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {activeFundHoldings.map((item) => {
                    const meta = fundAssetMap.get(item.symbol);
                    const amcLabel =
                      meta?.amc_name ?? meta?.amc ?? meta?.fund_house ?? item.market_source ?? null;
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
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getFundClassBadge(
                                item.asset_class
                              )}`}
                            >
                              {item.asset_class}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {item.asset_name}
                            {amcLabel ? ` • ${amcLabel}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                          {formatNumber(item.netQuantity, 4)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-medium text-[var(--text-secondary)] tabular-nums">
                          ฿{formatNumber(item.avgCostThb, 4)}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums">
                          <div className="font-semibold text-[var(--text-primary)]">
                            {item.latestPriceThb !== null
                              ? `฿${formatNumber(item.latestPriceThb, 4)}`
                              : '—'}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {item.latestPriceDate
                              ? formatDateTH(item.latestPriceDate)
                              : 'ยังไม่มี NAV'}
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

        {/* Fund Transaction History Table */}
        <section className="card-executive overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-4">
            <h4 className="font-display text-base font-bold text-[var(--text-primary)]">
              ประวัติรายการซื้อ-ขาย-สับเปลี่ยนกองทุน
            </h4>
            <span className="rounded-full bg-[var(--bg-surface-soft)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
              {fundTransactions.length} รายการ
            </span>
          </div>

          {fundTransactions.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-[var(--text-muted)] md:text-sm">
              ยังไม่มีประวัติรายการกองทุน RMF / LTF
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] border-collapse text-left text-xs md:text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    <th className="px-5 py-3">วันที่</th>
                    <th className="px-4 py-3">ประเภท</th>
                    <th className="px-4 py-3">กองทุน</th>
                    <th className="px-4 py-3 text-right">จำนวนหน่วย</th>
                    <th className="px-4 py-3 text-right">NAV</th>
                    <th className="px-4 py-3 text-right">ยอดรวม (THB)</th>
                    <th className="px-4 py-3">ลดหย่อนภาษี</th>
                    <th className="px-4 py-3">หมายเหตุ</th>
                    <th className="px-5 py-3 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {fundTransactions.map((tx) => {
                    const badge = getFundTxTypeBadge(tx.tx_type);
                    const txYr = resolveTxYear(tx);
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
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-display font-bold text-[var(--text-primary)]">
                            {tx.symbol}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {fundAssetMap.get(tx.symbol)?.asset_name ?? tx.asset_class}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-[var(--text-primary)] tabular-nums">
                          {formatNumber(tx.quantity, 4)}
                        </td>
                        <td className="px-4 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                          ฿{formatNumber(tx.price_per_unit, 4)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                          {formatThbAmount(tx.total_amount_thb)}
                        </td>
                        <td className="px-4 py-3">
                          {tx.is_tax_deductible === true ? (
                            <span className="inline-flex items-center rounded-full border border-[color-mix(in_srgb,var(--brand-primary)_32%,transparent)] bg-[var(--brand-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-primary)] tabular-nums">
                              ลดหย่อน {txYr ?? ''}
                            </span>
                          ) : (
                            <span className="text-[var(--text-muted)]">—</span>
                          )}
                        </td>
                        <td className="max-w-[180px] truncate px-4 py-3 text-xs text-[var(--text-muted)]">
                          {tx.note || '—'}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFundTx(tx);
                                setShowFundModal(true);
                              }}
                              aria-label={`แก้ไขรายการกองทุน ${tx.symbol}`}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--brand-tint)] hover:text-[var(--brand-primary)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>แก้ไข</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ kind: 'fund', item: tx })}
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
      </div>

      {/* ==================== SECTION 2: PROVIDENT FUND (PVD) ==================== */}
      <div className="space-y-4 border-t border-[var(--border-hairline)] pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
            ส่วนที่ 2 — กองทุนสำรองเลี้ยงชีพ (PVD)
          </h3>
          {pvdLatestMetrics && (
            <span className="rounded-full bg-[var(--bg-surface-soft)] px-3 py-1 text-xs font-medium text-[var(--text-muted)] tabular-nums">
              แผนปัจจุบัน: {pvdLatestMetrics.investmentPlan} • อัปเดตล่าสุด{' '}
              {formatDateTH(pvdLatestMetrics.recordDate)}
            </span>
          )}
        </div>

        {/* PVD Latest Summary Cards */}
        {pvdLatestMetrics ? (
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="card-executive flex flex-col justify-between p-5">
              <span className="text-xs font-semibold text-[var(--text-muted)] md:text-sm">
                มูลค่ารวมปัจจุบัน (PVD)
              </span>
              <p className="mt-3 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums md:text-3xl">
                {formatThbAmount(pvdLatestMetrics.totalValue)}
              </p>
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                แผน: {pvdLatestMetrics.investmentPlan} ({formatDateTH(pvdLatestMetrics.recordDate)})
              </p>
            </div>

            <div className="card-executive flex flex-col justify-between p-5">
              <span className="text-xs font-semibold text-[var(--text-muted)] md:text-sm">
                เงินต้นรวม (สะสม + สมทบ)
              </span>
              <p className="mt-3 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums md:text-3xl">
                {formatThbAmount(pvdLatestMetrics.totalPrincipal)}
              </p>
              <p className="mt-1.5 text-xs text-[var(--text-muted)] tabular-nums">
                พนักงาน {formatThbAmount(latestPvdLog.employee_contrib)} • นายจ้าง{' '}
                {formatThbAmount(latestPvdLog.employer_contrib)}
              </p>
            </div>

            <div className="card-executive flex flex-col justify-between p-5">
              <span className="text-xs font-semibold text-[var(--text-muted)] md:text-sm">
                ผลประโยชน์สะสมรวม
              </span>
              <p
                className={`mt-3 font-display text-2xl font-bold tracking-tight tabular-nums md:text-3xl ${
                  pvdLatestMetrics.totalBenefit >= 0
                    ? 'text-[var(--color-success)]'
                    : 'text-[var(--color-critical)]'
                }`}
              >
                {formatSignedThbAmount(pvdLatestMetrics.totalBenefit)}
              </p>
              <p className="mt-1.5 text-xs text-[var(--text-muted)] tabular-nums">
                ผลตอบแทนสะสม {formatPercent(pvdLatestMetrics.roiPct)}
              </p>
            </div>
          </section>
        ) : (
          <div className="card-executive flex flex-wrap items-center justify-between gap-3 px-5 py-6 text-xs text-[var(--text-muted)] md:text-sm">
            <span>ยังไม่มีประวัติการบันทึกยอด PVD ในระบบ</span>
            <button
              type="button"
              onClick={() => setShowPvdModal(true)}
              className="btn-pill-cobalt text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>อัปเดตยอด PVD ครั้งแรก</span>
            </button>
          </div>
        )}

        {/* PVD History Table */}
        <section className="card-executive overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-4">
            <h4 className="font-display text-base font-bold text-[var(--text-primary)]">
              ประวัติการอัปเดต PVD รายเดือน
            </h4>
            <span className="rounded-full bg-[var(--bg-surface-soft)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
              {pvdLogs.length} รายการ
            </span>
          </div>

          {loadingPvd && pvdLogs.length === 0 ? (
            <div className="flex items-center justify-center gap-2 px-5 py-10 text-sm text-[var(--text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--brand-primary)]" />
              <span>กำลังโหลดประวัติ PVD...</span>
            </div>
          ) : pvdLogs.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-[var(--text-muted)] md:text-sm">
              ยังไม่มีรายการในตาราง pvd_logs
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse text-left text-xs md:text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    <th className="px-5 py-3">วันที่</th>
                    <th className="px-4 py-3">แผนการลงทุน</th>
                    <th className="px-4 py-3 text-right">เงินสะสมพนักงาน</th>
                    <th className="px-4 py-3 text-right">เงินสมทบนายจ้าง</th>
                    <th className="px-4 py-3 text-right">ผลประโยชน์สะสม</th>
                    <th className="px-4 py-3 text-right">มูลค่ารวม</th>
                    <th className="px-4 py-3">หมายเหตุ</th>
                    <th className="px-5 py-3 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {pvdLogs.map((log) => {
                    const totalBenefit = log.employee_benefit + log.employer_benefit;
                    return (
                      <tr
                        key={log.id ?? log.record_date}
                        className="transition-colors hover:bg-[var(--bg-surface-soft)]"
                      >
                        <td className="whitespace-nowrap px-5 py-3 font-medium text-[var(--text-primary)] tabular-nums">
                          {formatDateTH(log.record_date)}
                        </td>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">
                          {log.investment_plan || '—'}
                        </td>
                        <td className="px-4 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                          {formatThbAmount(log.employee_contrib)}
                        </td>
                        <td className="px-4 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                          {formatThbAmount(log.employer_contrib)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-semibold tabular-nums ${
                            totalBenefit > 0
                              ? 'text-[var(--color-success)]'
                              : totalBenefit < 0
                                ? 'text-[var(--color-critical)]'
                                : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {formatSignedThbAmount(totalBenefit)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                          {formatThbAmount(log.total_value)}
                        </td>
                        <td className="max-w-[180px] truncate px-4 py-3 text-xs text-[var(--text-muted)]">
                          {log.note || '—'}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPvdLog(log);
                                setShowPvdModal(true);
                              }}
                              aria-label={`แก้ไขประวัติ PVD วันที่ ${log.record_date}`}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--brand-tint)] hover:text-[var(--brand-primary)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>แก้ไข</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ kind: 'pvd', item: log })}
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
      </div>

      {/* Modals */}
      <FundTxModal
        isOpen={showFundModal}
        onClose={() => {
          setShowFundModal(false);
          setEditingFundTx(null);
        }}
        assets={fundAssets}
        initialData={editingFundTx}
        onSubmit={handleSaveFundTx}
        submitting={submittingFund}
      />

      <PvdLogModal
        isOpen={showPvdModal}
        onClose={() => {
          setShowPvdModal(false);
          setEditingPvdLog(null);
        }}
        initialData={editingPvdLog}
        onSubmit={handleSavePvd}
        submitting={submittingPvd}
      />

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-retirement-title"
          onClick={() => {
            if (!deleting) setConfirmDelete(null);
          }}
          className="modal-backdrop-global fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal-container-global w-full max-w-md p-6"
          >
            <h3
              id="confirm-delete-retirement-title"
              className="font-display text-base font-bold text-[var(--text-primary)]"
            >
              {confirmDelete.kind === 'fund'
                ? 'ยืนยันการลบรายการกองทุน'
                : 'ยืนยันการลบประวัติ PVD'}
            </h3>
            <p className="mt-2 text-xs text-[var(--text-secondary)] md:text-sm">
              {confirmDelete.kind === 'fund' ? (
                <>
                  คุณต้องการลบรายการ{' '}
                  <span className="font-semibold text-[var(--text-primary)]">
                    {confirmDelete.item.tx_type} {confirmDelete.item.symbol}
                  </span>{' '}
                  ยอดรวม{' '}
                  <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatThbAmount(confirmDelete.item.total_amount_thb)}
                  </span>{' '}
                  วันที่ {formatDateTH(confirmDelete.item.tx_date)} ใช่หรือไม่?
                </>
              ) : (
                <>
                  คุณต้องการลบประวัติ PVD วันที่{' '}
                  <span className="font-semibold text-[var(--text-primary)]">
                    {formatDateTH(confirmDelete.item.record_date)}
                  </span>{' '}
                  มูลค่ารวม{' '}
                  <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatThbAmount(confirmDelete.item.total_value)}
                  </span>{' '}
                  ใช่หรือไม่?
                </>
              )}
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(null)}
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
