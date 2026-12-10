import { useMemo, useState } from 'react';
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
import { useOtherAssets } from '../../hooks/useOtherAssets';
import { usePvdLogs } from '../../hooks/usePvdLogs';
import { useInsurance } from '../../hooks/useInsurance';
import { formatDateTH, formatNumber, formatPercent } from '../../lib/formatters';
import { formatSignedThbAmount, formatThbAmount } from '../../utils/portfolioCalculations';
import { FundTxModal } from './FundTxModal';
import { PvdLogModal } from './PvdLogModal';
import { ExportMenu } from './ExportMenu';
import { buildRetirementTabReport } from '../../utils/buildFullWealthReport';

const RETIREMENT_FUND_CLASSES = ['RMF', 'LTF'];

function getFundClassBadge(assetClass) {
  const cls = String(assetClass ?? '').trim().toUpperCase();
  if (cls === 'RMF') {
    return 'border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-500/35 dark:bg-teal-500/15 dark:text-teal-300';
  }
  if (cls === 'LTF') {
    return 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300';
  }
  return 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
}

function getFundTxTypeBadge(txType) {
  const type = String(txType ?? '').trim().toUpperCase();
  if (type === 'BUY') {
    return {
      label: 'BUY',
      className:
        'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400',
    };
  }
  if (type === 'SELL') {
    return {
      label: 'SELL',
      className:
        'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C] dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400',
    };
  }
  if (type === 'SWITCH_IN') {
    return {
      label: 'SWITCH_IN',
      className:
        'border-[#BAE6FD] bg-[#E0F2FE] text-[#0369A1] dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300',
    };
  }
  return {
    label: type || 'SWITCH_OUT',
    className:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-400',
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

  // Tax year selector options: all tax_years from RMF transactions + insurance payments + currentYear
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
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [fundTransactions, insurancePayments, currentYear]);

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

  const totalTaxDeductionThb =
    rmfTaxSummary.totalAmountThb + insuranceTaxSummary.totalAmountThb;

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

  const isRefreshing = loadingFunds || loadingPvd || loadingInsurance;

  const handleRefreshAll = () => {
    setActionError(null);
    refetchFunds();
    refetchPvd();
    refetchInsurance();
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
      ? 'text-[#10B981] dark:text-emerald-400'
      : fundSummary.totalPnlThb < 0
        ? 'text-[#F43F5E] dark:text-rose-400'
        : 'text-slate-900 dark:text-slate-50';

  const fundRoiTone =
    fundSummary.totalRoiPct > 0
      ? 'text-[#10B981] dark:text-emerald-400'
      : fundSummary.totalRoiPct < 0
        ? 'text-[#F43F5E] dark:text-rose-400'
        : 'text-slate-900 dark:text-slate-50';

  return (
    <div className="space-y-6">
      {/* Page Header + Action Buttons */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Landmark className="h-5 w-5 text-indigo-500 dark:text-indigo-400" />
            <h2 className="font-display text-xl md:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              RMF / LTF &amp; PVD
            </h2>
          </div>
          <p className="mt-0.5 text-xs md:text-sm text-slate-600 dark:text-slate-400">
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
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs md:text-sm font-semibold text-slate-800 shadow-xs transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-700"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#0284C7] dark:text-sky-400 ${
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
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#0284C7] px-3.5 py-2 text-xs md:text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 dark:bg-sky-500 dark:hover:bg-sky-400 dark:focus:ring-offset-[#090D16]"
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
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs md:text-sm font-semibold text-indigo-700 shadow-xs transition-colors hover:border-indigo-500 hover:bg-indigo-600 hover:text-white dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500 dark:hover:text-white"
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
          className="flex items-center justify-between gap-3 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-xs md:text-sm text-[#047857] dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            aria-label="ปิดการแจ้งเตือน"
            className="cursor-pointer rounded p-0.5 hover:bg-emerald-500/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Error Alert */}
      {(fundsError || pvdError || actionError) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs md:text-sm text-[#BE123C] dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionError || fundsError || pvdError}</span>
          </div>
          <button
            type="button"
            onClick={handleRefreshAll}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#FECDD3] bg-white px-3 py-1 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2] dark:border-rose-500/50 dark:bg-slate-800 dark:text-rose-300"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>ลองใหม่</span>
          </button>
        </div>
      )}

      {/* Annual Tax Deduction Card (RMF + Life Insurance) */}
      <section
        aria-label="สรุปลดหย่อนภาษีรายปี"
        className="card-executive border-l-4 border-l-teal-500 p-5 dark:border-l-teal-400"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-600 dark:border-teal-500/40 dark:bg-teal-500/15 dark:text-teal-400">
              <ReceiptText className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-base md:text-lg font-bold text-slate-900 dark:text-slate-50">
                  สรุปยอดลดหย่อนภาษีรายปี (RMF + ประกันชีวิต)
                </h3>
                <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700 tabular-nums dark:border-teal-500/35 dark:bg-teal-500/15 dark:text-teal-300">
                  RMF {rmfTaxSummary.purchaseCount} ครั้ง
                </span>
                <span className="rounded-full border border-pink-200 bg-pink-50 px-2.5 py-0.5 text-xs font-semibold text-pink-700 tabular-nums dark:border-pink-500/35 dark:bg-pink-500/15 dark:text-pink-300">
                  ประกันชีวิต {insuranceTaxSummary.paymentCount} งวด
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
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
              className="input-executive cursor-pointer px-3 py-1.5 text-xs md:text-sm font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
        <div className="mt-4 grid grid-cols-1 items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-800 md:grid-cols-[1fr_auto_1fr_auto_1.2fr]">
          <div className="rounded-lg border border-slate-200/80 bg-slate-50 px-4 py-3 dark:border-slate-700/80 dark:bg-slate-800/70">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              ยอดซื้อ RMF (ปี {selectedTaxYear})
            </p>
            <p className="mt-1 font-display text-lg md:text-xl font-bold text-slate-900 tabular-nums dark:text-slate-50">
              {formatThbAmount(rmfTaxSummary.totalAmountThb)}
            </p>
          </div>

          <div className="hidden text-center font-display text-xl font-bold text-slate-400 md:block">
            +
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-slate-50 px-4 py-3 dark:border-slate-700/80 dark:bg-slate-800/70">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              ยอดเบี้ยประกันชีวิต (ปี {selectedTaxYear})
            </p>
            <p className="mt-1 font-display text-lg md:text-xl font-bold text-pink-600 tabular-nums dark:text-pink-400">
              {formatThbAmount(insuranceTaxSummary.totalAmountThb)}
            </p>
          </div>

          <div className="hidden text-center font-display text-xl font-bold text-slate-400 md:block">
            =
          </div>

          <div className="rounded-lg border border-teal-200 bg-teal-50/80 px-4 py-3 text-left md:text-right dark:border-teal-500/35 dark:bg-teal-500/10">
            <p className="text-xs font-semibold text-teal-700 dark:text-teal-300">
              ยอดลดหย่อนภาษีรวมปี {selectedTaxYear}
            </p>
            <p className="mt-1 font-display text-2xl md:text-3xl font-bold tracking-tight text-teal-700 tabular-nums dark:text-teal-400">
              {formatThbAmount(totalTaxDeductionThb)}
            </p>
          </div>
        </div>
      </section>

      {/* ==================== SECTION 1: RMF / LTF PORTFOLIO ==================== */}
      <div className="space-y-4">
        <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
          ส่วนที่ 1 — พอร์ตกองทุน RMF / LTF
        </h3>

        {/* 4 KPI Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="card-executive flex flex-col justify-between p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
                มูลค่าปัจจุบันรวม (THB)
              </span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#BAE6FD] bg-[#E0F2FE] text-[#0284C7] dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-400">
                <Wallet className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-50">
              {formatThbAmount(fundSummary.totalValueThb)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              ถือครองอยู่ {activeFundHoldings.length} กองทุน
            </p>
          </div>

          <div className="card-executive flex flex-col justify-between p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
                เงินต้นรวม (THB)
              </span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <Coins className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-50">
              {formatThbAmount(fundSummary.totalCostThb)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              ต้นทุนสุทธิ RMF + LTF
            </p>
          </div>

          <div className="card-executive flex flex-col justify-between p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
                กำไร/ขาดทุนสุทธิ (THB)
              </span>
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                  fundSummary.totalPnlThb >= 0
                    ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400'
                    : 'border-[#FECDD3] bg-[#FFF1F2] text-[#F43F5E] dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400'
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
              className={`mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight tabular-nums ${fundPnlTone}`}
            >
              {formatSignedThbAmount(fundSummary.totalPnlThb)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              คำนวณจาก NAV ล่าสุดในระบบ
            </p>
          </div>

          <div className="card-executive flex flex-col justify-between p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
                ROI รวม (%)
              </span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[#0284C7] dark:border-slate-700 dark:bg-slate-800 dark:text-sky-400">
                <Percent className="h-4 w-4" />
              </span>
            </div>
            <p
              className={`mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight tabular-nums ${fundRoiTone}`}
            >
              {formatPercent(fundSummary.totalRoiPct)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              ผลตอบแทนสะสม RMF / LTF
            </p>
          </div>
        </section>

        {/* Fund Holdings Table */}
        <section className="card-executive overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <h4 className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
              พอร์ตกองทุนถือครองปัจจุบัน
            </h4>
            <span className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
              {activeFundHoldings.length} กองทุน
            </span>
          </div>

          {loadingFunds && activeFundHoldings.length === 0 ? (
            <div className="flex items-center justify-center gap-2 px-5 py-10 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-[#0284C7] dark:text-sky-400" />
              <span>กำลังโหลดพอร์ตกองทุน...</span>
            </div>
          ) : activeFundHoldings.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs md:text-sm text-slate-500 dark:text-slate-400">
              ยังไม่มีกองทุน RMF / LTF ที่ถือครองอยู่ กดปุ่ม &quot;+ บันทึกรายการกองทุน&quot;
              เพื่อเริ่มต้นบันทึก
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-left text-xs md:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400">
                    <th className="px-5 py-3">กองทุน</th>
                    <th className="px-4 py-3 text-right">จำนวนหน่วย</th>
                    <th className="px-4 py-3 text-right">ต้นทุนเฉลี่ย</th>
                    <th className="px-4 py-3 text-right">NAV ล่าสุด</th>
                    <th className="px-4 py-3 text-right">เงินต้นรวม</th>
                    <th className="px-4 py-3 text-right">มูลค่าปัจจุบัน</th>
                    <th className="px-5 py-3 text-right">กำไร/ขาดทุน</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {activeFundHoldings.map((item) => {
                    const meta = fundAssetMap.get(item.symbol);
                    const amcLabel =
                      meta?.amc_name ?? meta?.amc ?? meta?.fund_house ?? item.market_source ?? null;
                    const rowPnlTone =
                      item.unrealizedPnlThb > 0
                        ? 'text-[#10B981] dark:text-emerald-400'
                        : item.unrealizedPnlThb < 0
                          ? 'text-[#F43F5E] dark:text-rose-400'
                          : 'text-slate-600 dark:text-slate-300';

                    return (
                      <tr
                        key={item.symbol}
                        className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display font-bold text-slate-900 dark:text-slate-50">
                              {item.symbol}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getFundClassBadge(
                                item.asset_class
                              )}`}
                            >
                              {item.asset_class}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                            {item.asset_name}
                            {amcLabel ? ` • ${amcLabel}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-slate-900 tabular-nums dark:text-slate-50">
                          {formatNumber(item.netQuantity, 4)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-medium text-slate-700 tabular-nums dark:text-slate-300">
                          ฿{formatNumber(item.avgCostThb, 4)}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums">
                          <div className="font-semibold text-slate-900 dark:text-slate-50">
                            {item.latestPriceThb !== null
                              ? `฿${formatNumber(item.latestPriceThb, 4)}`
                              : '—'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {item.latestPriceDate
                              ? formatDateTH(item.latestPriceDate)
                              : 'ยังไม่มี NAV'}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-medium text-slate-700 tabular-nums dark:text-slate-300">
                          {formatThbAmount(item.netCostThb)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-slate-900 tabular-nums dark:text-slate-50">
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
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <h4 className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
              ประวัติรายการซื้อ-ขาย-สับเปลี่ยนกองทุน
            </h4>
            <span className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
              {fundTransactions.length} รายการ
            </span>
          </div>

          {fundTransactions.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs md:text-sm text-slate-500 dark:text-slate-400">
              ยังไม่มีประวัติรายการกองทุน RMF / LTF
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] border-collapse text-left text-xs md:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400">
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
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {fundTransactions.map((tx) => {
                    const badge = getFundTxTypeBadge(tx.tx_type);
                    const txYr = resolveTxYear(tx);
                    return (
                      <tr
                        key={tx.id ?? `${tx.tx_date}-${tx.symbol}-${tx.quantity}`}
                        className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      >
                        <td className="whitespace-nowrap px-5 py-3 text-slate-700 tabular-nums dark:text-slate-300">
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
                          <div className="font-display font-bold text-slate-900 dark:text-slate-50">
                            {tx.symbol}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {fundAssetMap.get(tx.symbol)?.asset_name ?? tx.asset_class}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-slate-900 tabular-nums dark:text-slate-100">
                          {formatNumber(tx.quantity, 4)}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-700 tabular-nums dark:text-slate-300">
                          ฿{formatNumber(tx.price_per_unit, 4)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums dark:text-slate-50">
                          {formatThbAmount(tx.total_amount_thb)}
                        </td>
                        <td className="px-4 py-3">
                          {tx.is_tax_deductible === true ? (
                            <span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700 tabular-nums dark:border-teal-500/35 dark:bg-teal-500/15 dark:text-teal-300">
                              ลดหย่อน {txYr ?? ''}
                            </span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">—</span>
                          )}
                        </td>
                        <td className="max-w-[180px] truncate px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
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
                              className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 transition-colors hover:border-[#0284C7] hover:bg-[#F0F9FF] hover:text-[#0284C7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-400 dark:hover:bg-sky-500/20 dark:hover:text-sky-300"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>แก้ไข</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ kind: 'fund', item: tx })}
                              className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 transition-colors hover:border-[#FECDD3] hover:bg-[#FFF1F2] hover:text-[#BE123C] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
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
      <div className="space-y-4 border-t border-slate-200 pt-6 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
            ส่วนที่ 2 — กองทุนสำรองเลี้ยงชีพ (PVD)
          </h3>
          {pvdLatestMetrics && (
            <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
              แผนปัจจุบัน: {pvdLatestMetrics.investmentPlan} • อัปเดตล่าสุด{' '}
              {formatDateTH(pvdLatestMetrics.recordDate)}
            </span>
          )}
        </div>

        {/* PVD Latest Summary Cards */}
        {pvdLatestMetrics ? (
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="card-executive flex flex-col justify-between p-5">
              <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
                มูลค่ารวมปัจจุบัน (PVD)
              </span>
              <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-50">
                {formatThbAmount(pvdLatestMetrics.totalValue)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                แผน: {pvdLatestMetrics.investmentPlan} ({formatDateTH(pvdLatestMetrics.recordDate)})
              </p>
            </div>

            <div className="card-executive flex flex-col justify-between p-5">
              <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
                เงินต้นรวม (สะสม + สมทบ)
              </span>
              <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-50">
                {formatThbAmount(pvdLatestMetrics.totalPrincipal)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                พนักงาน {formatThbAmount(latestPvdLog.employee_contrib)} • นายจ้าง{' '}
                {formatThbAmount(latestPvdLog.employer_contrib)}
              </p>
            </div>

            <div className="card-executive flex flex-col justify-between p-5">
              <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
                ผลประโยชน์สะสมรวม
              </span>
              <p
                className={`mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight tabular-nums ${
                  pvdLatestMetrics.totalBenefit >= 0
                    ? 'text-[#10B981] dark:text-emerald-400'
                    : 'text-[#F43F5E] dark:text-rose-400'
                }`}
              >
                {formatSignedThbAmount(pvdLatestMetrics.totalBenefit)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                ผลตอบแทนสะสม {formatPercent(pvdLatestMetrics.roiPct)}
              </p>
            </div>
          </section>
        ) : (
          <div className="card-executive flex flex-wrap items-center justify-between gap-3 px-5 py-6 text-xs md:text-sm text-slate-600 dark:text-slate-400">
            <span>ยังไม่มีประวัติการบันทึกยอด PVD ในระบบ</span>
            <button
              type="button"
              onClick={() => setShowPvdModal(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#0284C7] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0369A1] dark:bg-sky-500 dark:hover:bg-sky-400"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>อัปเดตยอด PVD ครั้งแรก</span>
            </button>
          </div>
        )}

        {/* PVD History Table */}
        <section className="card-executive overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <h4 className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
              ประวัติการอัปเดต PVD รายเดือน
            </h4>
            <span className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
              {pvdLogs.length} รายการ
            </span>
          </div>

          {loadingPvd && pvdLogs.length === 0 ? (
            <div className="flex items-center justify-center gap-2 px-5 py-10 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-[#0284C7] dark:text-sky-400" />
              <span>กำลังโหลดประวัติ PVD...</span>
            </div>
          ) : pvdLogs.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs md:text-sm text-slate-500 dark:text-slate-400">
              ยังไม่มีรายการในตาราง pvd_logs
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse text-left text-xs md:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400">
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
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pvdLogs.map((log) => {
                    const totalBenefit = log.employee_benefit + log.employer_benefit;
                    return (
                      <tr
                        key={log.id ?? log.record_date}
                        className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      >
                        <td className="whitespace-nowrap px-5 py-3 font-medium text-slate-800 tabular-nums dark:text-slate-200">
                          {formatDateTH(log.record_date)}
                        </td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                          {log.investment_plan || '—'}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-700 tabular-nums dark:text-slate-300">
                          {formatThbAmount(log.employee_contrib)}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-700 tabular-nums dark:text-slate-300">
                          {formatThbAmount(log.employer_contrib)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-semibold tabular-nums ${
                            totalBenefit > 0
                              ? 'text-[#10B981] dark:text-emerald-400'
                              : totalBenefit < 0
                                ? 'text-[#F43F5E] dark:text-rose-400'
                                : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {formatSignedThbAmount(totalBenefit)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums dark:text-slate-50">
                          {formatThbAmount(log.total_value)}
                        </td>
                        <td className="max-w-[180px] truncate px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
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
                              className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 transition-colors hover:border-[#0284C7] hover:bg-[#F0F9FF] hover:text-[#0284C7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-400 dark:hover:bg-sky-500/20 dark:hover:text-sky-300"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>แก้ไข</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ kind: 'pvd', item: log })}
                              className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 transition-colors hover:border-[#FECDD3] hover:bg-[#FFF1F2] hover:text-[#BE123C] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-[#111827] dark:text-slate-50"
          >
            <h3
              id="confirm-delete-retirement-title"
              className="font-display text-base font-bold text-slate-900 dark:text-slate-50"
            >
              {confirmDelete.kind === 'fund'
                ? 'ยืนยันการลบรายการกองทุน'
                : 'ยืนยันการลบประวัติ PVD'}
            </h3>
            <p className="mt-2 text-xs md:text-sm text-slate-600 dark:text-slate-400">
              {confirmDelete.kind === 'fund' ? (
                <>
                  คุณต้องการลบรายการ{' '}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {confirmDelete.item.tx_type} {confirmDelete.item.symbol}
                  </span>{' '}
                  ยอดรวม{' '}
                  <span className="font-semibold tabular-nums">
                    {formatThbAmount(confirmDelete.item.total_amount_thb)}
                  </span>{' '}
                  วันที่ {formatDateTH(confirmDelete.item.tx_date)} ใช่หรือไม่?
                </>
              ) : (
                <>
                  คุณต้องการลบประวัติ PVD วันที่{' '}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {formatDateTH(confirmDelete.item.record_date)}
                  </span>{' '}
                  มูลค่ารวม{' '}
                  <span className="font-semibold tabular-nums">
                    {formatThbAmount(confirmDelete.item.total_value)}
                  </span>{' '}
                  ใช่หรือไม่?
                </>
              )}
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(null)}
                className="cursor-pointer rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs md:text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#F43F5E] px-3.5 py-2 text-xs md:text-sm font-semibold text-white hover:bg-[#E11D48] disabled:opacity-60 dark:bg-rose-500 dark:hover:bg-rose-400"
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
