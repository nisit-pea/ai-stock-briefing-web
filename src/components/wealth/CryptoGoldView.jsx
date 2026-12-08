import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Coins,
  Loader2,
  Percent,
  Plus,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { useOtherAssets } from '../../hooks/useOtherAssets';
import { formatDateTH, formatPercent, toFiniteNumber } from '../../lib/formatters';
import { formatSignedThbAmount, formatThbAmount } from '../../utils/portfolioCalculations';
import { OtherAssetTxModal } from './OtherAssetTxModal';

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
        'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-400',
    };
  }
  if (cls === 'CRYPTO') {
    return {
      label: 'Crypto',
      className:
        'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/35 dark:bg-violet-500/15 dark:text-violet-300',
    };
  }
  return {
    label: cls || 'อื่นๆ',
    className:
      'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  };
}

function getTxTypeBadge(txType) {
  const type = String(txType ?? '').trim().toUpperCase();
  if (type === 'BUY' || type === 'SWITCH_IN') {
    return {
      label: type,
      className:
        'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400',
    };
  }
  return {
    label: type || 'SELL',
    className:
      'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C] dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400',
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
        'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300',
    };
  }
  if (lower.includes('binance')) {
    return {
      label,
      className:
        'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300',
    };
  }
  return {
    label,
    className:
      'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  };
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
    deleteTransaction,
  } = useOtherAssets(CRYPTO_GOLD_CLASSES);

  const [assetFilter, setAssetFilter] = useState('ALL'); // 'ALL' | 'GOLD_TH' | 'CRYPTO'
  const [showTxModal, setShowTxModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteTx, setConfirmDeleteTx] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const [actionError, setActionError] = useState(null);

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

  const handleAddTransaction = async (payload) => {
    setSubmitting(true);
    setActionError(null);
    try {
      await addTransaction(payload);
      setToastMsg(`บันทึกรายการ ${payload.tx_type} ${payload.symbol} เรียบร้อยแล้ว`);
    } finally {
      setSubmitting(false);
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
      ? 'text-[#10B981] dark:text-emerald-400'
      : filteredSummary.totalPnlThb < 0
        ? 'text-[#F43F5E] dark:text-rose-400'
        : 'text-slate-900 dark:text-slate-50';

  const roiColorClass =
    filteredSummary.totalRoiPct > 0
      ? 'text-[#10B981] dark:text-emerald-400'
      : filteredSummary.totalRoiPct < 0
        ? 'text-[#F43F5E] dark:text-rose-400'
        : 'text-slate-900 dark:text-slate-50';

  return (
    <div className="space-y-6">
      {/* Header + Filters + Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Coins className="h-5 w-5 text-amber-500 dark:text-amber-400" />
            <h2 className="font-display text-xl md:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Crypto &amp; ทองคำแท่ง
            </h2>
          </div>
          <p className="mt-0.5 text-xs md:text-sm text-slate-600 dark:text-slate-400">
            ติดตามพอร์ตทองคำแท่งไทย (GOLD_TH) และคริปโตเคอร์เรนซี (CRYPTO) พร้อมประวัติซื้อ-ขาย
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Asset Type Filter */}
          <div
            role="group"
            aria-label="กรองประเภทสินทรัพย์"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800/80"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = assetFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAssetFilter(opt.id)}
                  className={`cursor-pointer rounded-md px-3 py-1.5 text-xs md:text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-[#0284C7] text-white shadow-xs dark:bg-sky-500'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Refresh */}
          <button
            type="button"
            onClick={refetch}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs md:text-sm font-semibold text-slate-800 shadow-xs transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-700"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#0284C7] dark:text-sky-400 ${loading ? 'animate-spin' : ''}`}
            />
            <span>รีเฟรชข้อมูล</span>
          </button>

          {/* Add Transaction */}
          <button
            type="button"
            onClick={() => setShowTxModal(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#0284C7] px-3.5 py-2 text-xs md:text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 dark:bg-sky-500 dark:hover:bg-sky-400 dark:focus:ring-offset-[#090D16]"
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

      {/* Error Banner */}
      {(error || actionError) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs md:text-sm text-[#BE123C] dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionError || error}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              refetch();
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#FECDD3] bg-white px-3 py-1 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2] dark:border-rose-500/50 dark:bg-slate-800 dark:text-rose-300"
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
            <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
              มูลค่าปัจจุบันรวม (THB)
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#BAE6FD] bg-[#E0F2FE] text-[#0284C7] dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-400">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-50">
            {formatThbAmount(filteredSummary.totalValueThb)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            ถือครองอยู่ {filteredHoldings.length} สินทรัพย์
          </p>
        </div>

        {/* Card 2: Total Cost */}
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
            {formatThbAmount(filteredSummary.totalCostThb)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            ต้นทุนสุทธิรวมค่าธรรมเนียม/ค่าบล็อก
          </p>
        </div>

        {/* Card 3: Unrealized P&L */}
        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
              กำไร/ขาดทุนสุทธิ (THB)
            </span>
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                filteredSummary.totalPnlThb >= 0
                  ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400'
                  : 'border-[#FECDD3] bg-[#FFF1F2] text-[#F43F5E] dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400'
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
            className={`mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight tabular-nums ${pnlColorClass}`}
          >
            {formatSignedThbAmount(filteredSummary.totalPnlThb)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            คำนวณจากราคาล่าสุดในระบบ
          </p>
        </div>

        {/* Card 4: ROI % */}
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
            className={`mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight tabular-nums ${roiColorClass}`}
          >
            {formatPercent(filteredSummary.totalRoiPct)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            ผลตอบแทนตามตัวกรองที่เลือก
          </p>
        </div>
      </section>

      {/* Table 1: Current Holdings */}
      <section className="card-executive overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h3 className="font-display text-base md:text-lg font-bold text-slate-900 dark:text-slate-50">
              พอร์ตถือครองปัจจุบัน
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              แสดงเฉพาะสินทรัพย์ที่มีจำนวนถือครองคงเหลือมากกว่า 0
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
            {filteredHoldings.length} รายการ
          </span>
        </div>

        {loading && filteredHoldings.length === 0 ? (
          <div className="flex items-center justify-center gap-2 px-5 py-10 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-[#0284C7] dark:text-sky-400" />
            <span>กำลังโหลดข้อมูลพอร์ตถือครอง...</span>
          </div>
        ) : filteredHoldings.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs md:text-sm text-slate-500 dark:text-slate-400">
            ยังไม่มีสินทรัพย์ที่ถือครองในหมวดนี้ กดปุ่ม &quot;+ บันทึกซื้อ-ขาย&quot; เพื่อเพิ่มรายการแรก
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left text-xs md:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400">
                  <th className="px-5 py-3">สินทรัพย์</th>
                  <th className="px-4 py-3 text-right">จำนวนถือครอง</th>
                  <th className="px-4 py-3 text-right">ต้นทุนเฉลี่ย (THB)</th>
                  <th className="px-4 py-3 text-right">ราคาล่าสุด (THB)</th>
                  <th className="px-4 py-3 text-right">เงินต้นรวม</th>
                  <th className="px-4 py-3 text-right">มูลค่าปัจจุบัน</th>
                  <th className="px-5 py-3 text-right">กำไร/ขาดทุน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredHoldings.map((item) => {
                  const classBadge = getAssetClassBadge(item.asset_class);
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
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${classBadge.className}`}
                          >
                            {classBadge.label}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                          {item.asset_name}
                          {item.market_source ? ` • ${item.market_source}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-slate-900 tabular-nums dark:text-slate-50">
                        <div>{formatAssetQuantity(item.netQuantity, item.asset_class)}</div>
                        <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                          {item.unit}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-medium text-slate-700 tabular-nums dark:text-slate-300">
                        {formatThbAmount(item.avgCostThb)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        <div className="font-semibold text-slate-900 dark:text-slate-50">
                          {item.latestPriceThb !== null
                            ? formatThbAmount(item.latestPriceThb)
                            : '—'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.latestPriceDate ? formatDateTH(item.latestPriceDate) : 'ยังไม่มีราคา'}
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

      {/* Table 2: Transaction History */}
      <section className="card-executive overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h3 className="font-display text-base md:text-lg font-bold text-slate-900 dark:text-slate-50">
              ประวัติรายการซื้อ-ขาย (Transactions)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              เรียงจากรายการล่าสุดลงมา
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
            {filteredTransactions.length} รายการ
          </span>
        </div>

        {loading && filteredTransactions.length === 0 ? (
          <div className="flex items-center justify-center gap-2 px-5 py-10 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-[#0284C7] dark:text-sky-400" />
            <span>กำลังโหลดประวัติรายการ...</span>
          </div>
        ) : filteredTransactions.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs md:text-sm text-slate-500 dark:text-slate-400">
            ยังไม่มีประวัติรายการซื้อ-ขายในหมวดนี้
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-xs md:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400">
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
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredTransactions.map((tx) => {
                  const typeBadge = getTxTypeBadge(tx.tx_type);
                  const exchangeBadge = getExchangeBadge(tx.exchange);
                  const assetMeta = assetNameBySymbol.get(tx.symbol);
                  const isUsdtTx =
                    String(tx?.tx_currency ?? '').trim().toUpperCase() === 'USDT';
                  const fxRateLabel = isUsdtTx ? formatFxRate(tx.fx_rate_thb) : null;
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
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${typeBadge.className}`}
                        >
                          {typeBadge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-display font-bold text-slate-900 dark:text-slate-50">
                            {tx.symbol}
                          </span>
                          {exchangeBadge && (
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${exchangeBadge.className}`}
                            >
                              {exchangeBadge.label}
                            </span>
                          )}
                        </div>
                        {assetMeta?.asset_name && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {assetMeta.asset_name}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-900 tabular-nums dark:text-slate-100">
                        {formatAssetQuantity(tx.quantity, tx.asset_class)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-700 tabular-nums dark:text-slate-300">
                        {isUsdtTx ? (
                          <>
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {formatUsdtAmount(tx.price_per_unit)}
                            </div>
                            {fxRateLabel && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                เรท {fxRateLabel} THB/USDT
                              </div>
                            )}
                          </>
                        ) : (
                          formatThbAmount(tx.price_per_unit)
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600 tabular-nums dark:text-slate-400">
                        {formatThbAmount(tx.fee)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums dark:text-slate-50">
                        {formatThbAmount(tx.total_amount_thb)}
                      </td>
                      <td className="max-w-[200px] truncate px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                        {tx.note || '—'}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTx(tx)}
                          aria-label={`ลบรายการ ${tx.symbol}`}
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 transition-colors hover:border-[#FECDD3] hover:bg-[#FFF1F2] hover:text-[#BE123C] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>ลบ</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add Transaction Modal */}
      <OtherAssetTxModal
        isOpen={showTxModal}
        onClose={() => setShowTxModal(false)}
        assets={assets}
        defaultUsdtRate={defaultUsdtRate}
        onSubmit={handleAddTransaction}
        submitting={submitting}
      />

      {/* Delete Confirmation Modal */}
      {confirmDeleteTx && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-other-tx-title"
          onClick={() => {
            if (!deleting) setConfirmDeleteTx(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-[#111827] dark:text-slate-50"
          >
            <h3
              id="confirm-delete-other-tx-title"
              className="font-display text-base font-bold text-slate-900 dark:text-slate-50"
            >
              ยืนยันการลบรายการซื้อ-ขาย
            </h3>
            <p className="mt-2 text-xs md:text-sm text-slate-600 dark:text-slate-400">
              คุณต้องการลบรายการ{' '}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {confirmDeleteTx.tx_type} {confirmDeleteTx.symbol}
              </span>{' '}
              จำนวน{' '}
              <span className="font-semibold tabular-nums">
                {formatAssetQuantity(confirmDeleteTx.quantity, confirmDeleteTx.asset_class)}
              </span>{' '}
              ยอดรวม{' '}
              <span className="font-semibold tabular-nums">
                {formatThbAmount(confirmDeleteTx.total_amount_thb)}
              </span>{' '}
              วันที่ {formatDateTH(confirmDeleteTx.tx_date)} ใช่หรือไม่?
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteTx(null)}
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
