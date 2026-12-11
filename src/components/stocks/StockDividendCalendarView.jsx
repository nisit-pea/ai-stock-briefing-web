import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Coins,
  Loader2,
  Pencil,
  Percent,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  addDaysToIso,
  getTodayBangkokIso,
  useStockDividendCalendar,
} from '../../hooks/useStockDividendCalendar';
import { formatDateTH, formatNumber, toFiniteNumber } from '../../lib/formatters';
import { formatThbAmount, isHoldingPosition } from '../../utils/portfolioCalculations';
import { DividendCalendarModal } from './DividendCalendarModal';

const RANGE_FILTERS = [
  { id: 'NEXT_12M', label: '12 เดือนข้างหน้า' },
  { id: 'ALL', label: 'ทั้งหมด' },
];

const STATUS_FILTERS = [
  { id: 'ALL', label: 'ทุกสถานะ' },
  { id: 'CONFIRMED', label: 'ประกาศแล้ว' },
  { id: 'ESTIMATED', label: 'คาดการณ์' },
  { id: 'PAID', label: 'รับแล้ว' },
];

const CURRENCY_PREFIX = {
  THB: '฿',
  USD: '$',
  HKD: 'HK$',
  JPY: '¥',
  EUR: '€',
  GBP: '£',
};

function formatLocalDps(value, currency) {
  const num = toFiniteNumber(value);
  if (num === null) return '—';
  const cur = String(currency ?? 'THB').trim().toUpperCase();
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(num);
  const prefix = CURRENCY_PREFIX[cur];
  return prefix ? `${prefix}${formatted}` : `${formatted} ${cur}`;
}

function getStatusBadgeMeta(status) {
  const normalized = String(status ?? '').trim().toUpperCase();
  if (normalized === 'CONFIRMED') {
    return {
      label: 'ประกาศแล้ว',
      dotColor: '#10B981',
      className:
        'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400',
    };
  }
  if (normalized === 'PAID') {
    return {
      label: 'รับแล้ว',
      dotColor: '#0284C7',
      className:
        'border-[#BAE6FD] bg-[#E0F2FE] text-[#0369A1] dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300',
    };
  }
  return {
    label: 'คาดการณ์',
    dotColor: '#F59E0B',
    className:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-400',
  };
}

function diffDaysBetweenIso(fromIso, toIso) {
  if (!fromIso || !toIso) return null;
  const a = fromIso.slice(0, 10).split('-').map(Number);
  const b = toIso.slice(0, 10).split('-').map(Number);
  if (a.length !== 3 || b.length !== 3) return null;
  const t1 = Date.UTC(a[0], a[1] - 1, a[2]);
  const t2 = Date.UTC(b[0], b[1] - 1, b[2]);
  if (Number.isNaN(t1) || Number.isNaN(t2)) return null;
  return Math.round((t2 - t1) / 86400000);
}

function buildNext12MonthBuckets(todayIso) {
  const parts = String(todayIso).split('-').map(Number);
  const startYear = parts[0] || new Date().getFullYear();
  const startMonth = (parts[1] || new Date().getMonth() + 1) - 1;

  const shortFmt = new Intl.DateTimeFormat('th-TH', {
    month: 'short',
    year: '2-digit',
  });
  const fullFmt = new Intl.DateTimeFormat('th-TH', {
    month: 'long',
    year: 'numeric',
  });

  const buckets = [];
  for (let i = 0; i < 12; i += 1) {
    const dt = new Date(Date.UTC(startYear, startMonth + i, 1));
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const key = `${y}-${m}`;
    const displayDate = new Date(y, dt.getUTCMonth(), 1);
    buckets.push({
      monthKey: key,
      shortLabel: shortFmt.format(displayDate),
      fullLabel: fullFmt.format(displayDate),
      confirmedThb: 0,
      estimatedThb: 0,
      paidThb: 0,
      totalThb: 0,
      payouts: [],
    });
  }
  return buckets;
}

function formatCompactThbAxis(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '';
  if (num === 0) return '฿0';
  if (Math.abs(num) >= 1_000_000) return `฿${(num / 1_000_000).toFixed(1)}M`;
  if (Math.abs(num) >= 1_000) return `฿${(num / 1_000).toFixed(0)}k`;
  return `฿${Math.round(num)}`;
}

function ForecastChartTooltip({ active, payload }) {
  if (!active || !Array.isArray(payload) || payload.length === 0) return null;
  const bucket = payload[0]?.payload;
  if (!bucket) return null;

  const sortedPayouts = [...(bucket.payouts ?? [])].sort(
    (a, b) => (b.est_net_thb ?? 0) - (a.est_net_thb ?? 0)
  );

  return (
    <div className="min-w-[240px] max-w-[320px] rounded-lg border border-slate-200 bg-white p-3.5 text-xs shadow-lg dark:border-slate-700 dark:bg-[#0F172A]">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2 dark:border-slate-800">
        <span className="font-display text-sm font-bold text-slate-900 dark:text-slate-50">
          {bucket.fullLabel}
        </span>
        <span className="font-display text-sm font-bold text-[#10B981] tabular-nums dark:text-emerald-400">
          {formatThbAmount(bucket.totalThb)}
        </span>
      </div>

      {/* Status breakdown */}
      <div className="mt-2 space-y-1 tabular-nums">
        {bucket.confirmedThb > 0 && (
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#10B981]" />
              ประกาศแล้ว (CONFIRMED)
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {formatThbAmount(bucket.confirmedThb)}
            </span>
          </div>
        )}
        {bucket.estimatedThb > 0 && (
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
              คาดการณ์ (ESTIMATED)
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {formatThbAmount(bucket.estimatedThb)}
            </span>
          </div>
        )}
        {bucket.paidThb > 0 && (
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#0284C7]" />
              รับแล้ว (PAID)
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {formatThbAmount(bucket.paidThb)}
            </span>
          </div>
        )}
      </div>

      {/* Stock Payout List */}
      {sortedPayouts.length > 0 ? (
        <div className="mt-2.5 border-t border-slate-100 pt-2 dark:border-slate-800">
          <div className="mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            หุ้นที่จ่ายในเดือนนี้ ({sortedPayouts.length} รายการ)
          </div>
          <ul className="max-h-40 space-y-1 overflow-y-auto">
            {sortedPayouts.map((item) => {
              const meta = getStatusBadgeMeta(item.status);
              return (
                <li
                  key={item.id ?? `${item.symbol}-${item.ex_date}`}
                  className="flex items-center justify-between gap-2 text-[11px] tabular-nums"
                >
                  <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: meta.dotColor }}
                    />
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {item.symbol}
                    </span>
                    <span className="truncate text-slate-400 dark:text-slate-500">
                      ({formatDateTH(item.pay_date || item.ex_date)})
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold text-slate-900 dark:text-slate-100">
                    {formatThbAmount(item.est_net_thb)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">
          ไม่มีกำหนดจ่ายปันผลในเดือนนี้
        </p>
      )}
    </div>
  );
}

export function StockDividendCalendarView({
  stocks = [],
  portfolioSummary = null,
  isDark = false,
  refreshSignal = 0,
  onCalendarMutated,
}) {
  const {
    rows,
    loading,
    error,
    refetch,
    createCalendarItem,
    updateCalendarItem,
    deleteCalendarItem,
  } = useStockDividendCalendar({ refreshSignal });

  const [rangeFilter, setRangeFilter] = useState('NEXT_12M'); // 'NEXT_12M' | 'ALL'
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'CONFIRMED' | 'ESTIMATED' | 'PAID'
  const [searchQuery, setSearchQuery] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [editingRow, setEditingRow] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [confirmDeleteRow, setConfirmDeleteRow] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [toastMsg, setToastMsg] = useState(null);
  const [actionError, setActionError] = useState(null);

  useEffect(() => {
    if (!toastMsg) return undefined;
    const timer = setTimeout(() => setToastMsg(null), 4500);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  const todayIso = useMemo(() => getTodayBangkokIso(), []);
  const next12mIso = useMemo(() => addDaysToIso(todayIso, 365), [todayIso]);
  const recentXdCutoffIso = useMemo(() => addDaysToIso(todayIso, -30), [todayIso]);

  const stockLookup = useMemo(() => {
    const byId = new Map();
    const bySymbol = new Map();
    for (const s of Array.isArray(stocks) ? stocks : []) {
      if (s?.id) byId.set(s.id, s);
      const sym = String(s?.symbol ?? '').trim().toUpperCase();
      if (sym) bySymbol.set(sym, s);
    }
    return { byId, bySymbol };
  }, [stocks]);

  // Rows within the 12-month upcoming horizon (including recently XD awaiting payment)
  const upcoming12mRows = useMemo(() => {
    return rows.filter((row) => {
      if (row.holding_amount <= 0) return false;
      const exDate = row.ex_date;
      const payDate = row.pay_date || row.ex_date;
      if (!exDate) return false;

      const isUpcomingXd = exDate >= todayIso && exDate <= next12mIso;
      const isAwaitingPayment =
        exDate >= recentXdCutoffIso &&
        exDate < todayIso &&
        payDate >= todayIso &&
        payDate <= next12mIso;

      return isUpcomingXd || isAwaitingPayment;
    });
  }, [rows, todayIso, next12mIso, recentXdCutoffIso]);

  // Total stock portfolio cost basis (THB) for Yield on Cost (YoC)
  const totalStockCostThb = useMemo(() => {
    const summaryCost = toFiniteNumber(portfolioSummary?.total_cost_thb);
    if (summaryCost !== null && summaryCost > 0) {
      return summaryCost;
    }
    let sum = 0;
    for (const s of Array.isArray(stocks) ? stocks : []) {
      if (!isHoldingPosition(s)) continue;
      const qty = toFiniteNumber(s?.holding_amount) ?? 0;
      const avgCost = toFiniteNumber(s?.avg_cost) ?? 0;
      if (qty > 0 && avgCost > 0) {
        sum += qty * avgCost;
      }
    }
    return sum;
  }, [portfolioSummary, stocks]);

  // 3 KPI Summary Metrics (always calculated over the next 12 months)
  const kpiSummary = useMemo(() => {
    let total12mNetThb = 0;
    let confirmedNetThb = 0;
    let estimatedNetThb = 0;
    let paidNetThb = 0;
    const activeMonths = new Set();

    for (const row of upcoming12mRows) {
      const net = row.est_net_thb ?? 0;
      total12mNetThb += net;
      if (row.status === 'CONFIRMED') {
        confirmedNetThb += net;
      } else if (row.status === 'PAID') {
        paidNetThb += net;
      } else {
        estimatedNetThb += net;
      }
      const payMonth = String(row.pay_date || row.ex_date || '').slice(0, 7);
      if (payMonth) activeMonths.add(payMonth);
    }

    const monthlyAvgThb = total12mNetThb / 12;
    const yocPct =
      totalStockCostThb > 0 ? (total12mNetThb / totalStockCostThb) * 100 : null;

    return {
      total12mNetThb,
      confirmedNetThb,
      estimatedNetThb,
      paidNetThb,
      monthlyAvgThb,
      yocPct,
      payoutCount: upcoming12mRows.length,
      activeMonthCount: activeMonths.size,
    };
  }, [upcoming12mRows, totalStockCostThb]);

  // 12-Month Forecast Bar Chart Data (grouped by pay_date month)
  const monthlyChartData = useMemo(() => {
    const buckets = buildNext12MonthBuckets(todayIso);
    const bucketMap = new Map(buckets.map((b) => [b.monthKey, b]));

    for (const row of upcoming12mRows) {
      const targetDate = row.pay_date || row.ex_date;
      if (!targetDate) continue;
      const key = String(targetDate).slice(0, 7);
      const bucket = bucketMap.get(key);
      if (!bucket) continue;

      const net = row.est_net_thb ?? 0;
      if (row.status === 'CONFIRMED') {
        bucket.confirmedThb = Number((bucket.confirmedThb + net).toFixed(2));
      } else if (row.status === 'PAID') {
        bucket.paidThb = Number((bucket.paidThb + net).toFixed(2));
      } else {
        bucket.estimatedThb = Number((bucket.estimatedThb + net).toFixed(2));
      }
      bucket.totalThb = Number(
        (bucket.confirmedThb + bucket.estimatedThb + bucket.paidThb).toFixed(2)
      );
      bucket.payouts.push(row);
    }

    return buckets;
  }, [upcoming12mRows, todayIso]);

  const hasPaidInChart = useMemo(
    () => monthlyChartData.some((b) => b.paidThb > 0),
    [monthlyChartData]
  );

  // Filtered rows for the table
  const filteredTableRows = useMemo(() => {
    const base = rangeFilter === 'NEXT_12M' ? upcoming12mRows : rows;
    const q = searchQuery.trim().toLowerCase();

    return base.filter((row) => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (q) {
        const stockMeta =
          stockLookup.byId.get(row.ticker_id) ?? stockLookup.bySymbol.get(row.symbol);
        const symMatch = row.symbol.toLowerCase().includes(q);
        const nameMatch = String(stockMeta?.company_name ?? '')
          .toLowerCase()
          .includes(q);
        const noteMatch = row.note.toLowerCase().includes(q);
        if (!symMatch && !nameMatch && !noteMatch) return false;
      }
      return true;
    });
  }, [rangeFilter, upcoming12mRows, rows, statusFilter, searchQuery, stockLookup]);

  const handleOpenAddModal = () => {
    setEditingRow(null);
    setActionError(null);
    setShowModal(true);
  };

  const handleOpenEditModal = (row) => {
    setEditingRow(row);
    setActionError(null);
    setShowModal(true);
  };

  const handleSaveModal = async (payload, editId) => {
    setSubmitting(true);
    setActionError(null);
    try {
      if (editId) {
        await updateCalendarItem(editId, payload);
        const msg = `อัปเดตรอบปันผล ${payload.symbol} (XD ${formatDateTH(payload.ex_date)}) เรียบร้อยแล้ว`;
        setToastMsg(msg);
        onCalendarMutated?.();
      } else {
        await createCalendarItem(payload);
        const msg = `เพิ่มรอบปันผล ${payload.symbol} (XD ${formatDateTH(payload.ex_date)}) เรียบร้อยแล้ว`;
        setToastMsg(msg);
        onCalendarMutated?.();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteRow?.id) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteCalendarItem(confirmDeleteRow.id);
      setToastMsg(
        `ลบรอบปันผล ${confirmDeleteRow.symbol} (XD ${formatDateTH(
          confirmDeleteRow.ex_date
        )}) เรียบร้อยแล้ว`
      );
      setConfirmDeleteRow(null);
      onCalendarMutated?.();
    } catch (err) {
      setActionError(err?.message ?? 'ไม่สามารถลบรายการได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setDeleting(false);
    }
  };

  const gridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const axisTickColor = isDark ? '#94A3B8' : '#64748B';

  return (
    <div className="space-y-6">
      {/* Header + Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-amber-500 dark:text-amber-400" />
            <h2 className="font-display text-xl md:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              ปฏิทินปันผลคาดการณ์ (XD &amp; Payment)
            </h2>
          </div>
          <p className="mt-0.5 text-xs md:text-sm text-slate-600 dark:text-slate-400">
            คาดการณ์เงินปันผลล่วงหน้า 12 เดือนของหุ้นที่ถือครองในพอร์ต พร้อมจัดการยืนยันวัน XD และอัตรา WHT
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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

          <button
            type="button"
            onClick={handleOpenAddModal}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#0284C7] px-3.5 py-2 text-xs md:text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 dark:bg-sky-500 dark:hover:bg-sky-400 dark:focus:ring-offset-[#090D16]"
          >
            <Plus className="h-4 w-4" />
            <span>เพิ่มรอบปันผล</span>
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

      {/* 3 Executive KPI Cards */}
      <section
        aria-label="สรุปปันผลคาดการณ์ 12 เดือน"
        className="grid grid-cols-1 gap-4 md:grid-cols-3"
      >
        {/* Card 1: 12-Month Net Dividend Forecast */}
        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
              ปันผลคาดการณ์รวม 12 เดือนข้างหน้า (สุทธิ)
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981] dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400">
              <Coins className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-[#10B981] tabular-nums dark:text-emerald-400">
            {formatThbAmount(kpiSummary.total12mNetThb)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            ประกาศแล้ว {formatThbAmount(kpiSummary.confirmedNetThb)} • คาดการณ์{' '}
            {formatThbAmount(kpiSummary.estimatedNetThb)}
          </p>
        </div>

        {/* Card 2: Monthly Average Dividend */}
        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
              เฉลี่ยรับปันผลต่อเดือน (THB/เดือน)
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#BAE6FD] bg-[#E0F2FE] text-[#0284C7] dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-400">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-50">
            {formatThbAmount(kpiSummary.monthlyAvgThb)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            จ่ายทั้งหมด {kpiSummary.payoutCount} รอบ กระจายใน {kpiSummary.activeMonthCount} เดือน
          </p>
        </div>

        {/* Card 3: Yield on Cost (YoC %) */}
        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs md:text-sm font-semibold text-slate-600 dark:text-slate-400">
              Yield on Cost (YoC %)
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-400">
              <Percent className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-[#0284C7] tabular-nums dark:text-sky-400">
            {kpiSummary.yocPct !== null ? `${formatNumber(kpiSummary.yocPct, 2)}%` : '—'}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            ฐานต้นทุนพอร์ตหุ้นรวม{' '}
            {totalStockCostThb > 0 ? formatThbAmount(totalStockCostThb) : '—'}
          </p>
        </div>
      </section>

      {/* 12-Month Monthly Dividend Forecast Bar Chart */}
      <section className="card-executive p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base md:text-lg font-bold text-slate-900 dark:text-slate-50">
              กราฟปันผลสุทธิคาดการณ์รายเดือน 12 เดือน (Monthly Dividend Forecast)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              จัดกลุ่มตามเดือนที่รับเงินปันผล (pay_date) แยกสีระหว่างประกาศแล้วกับคาดการณ์ — ชี้เมาส์เพื่อดูรายชื่อหุ้น
            </p>
          </div>
        </div>

        {loading && rows.length === 0 ? (
          <div className="flex h-72 items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-[#0284C7] dark:text-sky-400" />
            <span>กำลังโหลดกราฟปันผลคาดการณ์...</span>
          </div>
        ) : upcoming12mRows.length === 0 ? (
          <div className="flex h-60 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center text-xs md:text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
            <CalendarDays className="h-6 w-6 text-slate-400 dark:text-slate-500" />
            <span>ยังไม่มีรายการปันผลคาดการณ์ในช่วง 12 เดือนข้างหน้า</span>
            <span className="text-xs text-slate-400 dark:text-slate-500">
              รัน Workflow อัปเดตปฏิทินปันผล หรือกดปุ่ม &quot;+ เพิ่มรอบปันผล&quot; เพื่อบันทึกเอง
            </span>
          </div>
        ) : (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyChartData}
                margin={{ top: 10, right: 12, left: 4, bottom: 8 }}
                barCategoryGap="24%"
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fill: axisTickColor, fontSize: 12 }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatCompactThbAxis}
                  tick={{ fill: axisTickColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={60}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(2,132,199,0.06)' }}
                  content={<ForecastChartTooltip />}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                  iconType="circle"
                />
                <Bar
                  dataKey="confirmedThb"
                  name="ยืนยันแล้ว (CONFIRMED)"
                  stackId="dividend"
                  fill="#10B981"
                  radius={[0, 0, 0, 0]}
                />
                {hasPaidInChart && (
                  <Bar
                    dataKey="paidThb"
                    name="รับแล้ว (PAID)"
                    stackId="dividend"
                    fill="#0284C7"
                    radius={[0, 0, 0, 0]}
                  />
                )}
                <Bar
                  dataKey="estimatedThb"
                  name="คาดการณ์ (ESTIMATED)"
                  stackId="dividend"
                  fill="#F59E0B"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Upcoming XD & Payment Date Table */}
      <section className="card-executive overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="font-display text-base md:text-lg font-bold text-slate-900 dark:text-slate-50">
              ตารางวันขึ้น XD และวันจ่ายปันผล (Upcoming XD &amp; Payment Date)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              เรียงตามวันขึ้น XD (ex_date) — กด &quot;ยืนยัน/แก้ไข&quot; เพื่อล็อกค่าจริงไม่ให้สคริปต์อัตโนมัติทับ
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Range Filter */}
            <div
              role="group"
              aria-label="กรองช่วงเวลา"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800/80"
            >
              {RANGE_FILTERS.map((opt) => {
                const active = rangeFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRangeFilter(opt.id)}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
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

            {/* Status Filter */}
            <select
              aria-label="กรองตามสถานะ"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-executive cursor-pointer px-2.5 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {STATUS_FILTERS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Symbol Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อหุ้น..."
                className="input-executive w-36 py-1.5 pl-8 pr-2.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:w-44"
              />
            </div>

            <span className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
              {filteredTableRows.length} รายการ
            </span>
          </div>
        </div>

        {loading && filteredTableRows.length === 0 ? (
          <div className="flex items-center justify-center gap-2 px-5 py-10 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-[#0284C7] dark:text-sky-400" />
            <span>กำลังโหลดรายการปฏิทินปันผล...</span>
          </div>
        ) : filteredTableRows.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs md:text-sm text-slate-500 dark:text-slate-400">
            ไม่พบรายการปฏิทินปันผลตามเงื่อนไขที่เลือก
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left text-xs md:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400">
                  <th className="px-5 py-3">หุ้น</th>
                  <th className="px-4 py-3">วัน XD (ex_date)</th>
                  <th className="px-4 py-3">วันจ่าย (pay_date)</th>
                  <th className="px-4 py-3 text-right">จำนวนหุ้นถือ</th>
                  <th className="px-4 py-3 text-right">DPS (Local)</th>
                  <th className="px-4 py-3 text-right">WHT (%)</th>
                  <th className="px-4 py-3 text-right">ยอดสุทธิคาดการณ์ (THB)</th>
                  <th className="px-4 py-3">สถานะ</th>
                  <th className="px-5 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredTableRows.map((row) => {
                  const statusMeta = getStatusBadgeMeta(row.status);
                  const stockMeta =
                    stockLookup.byId.get(row.ticker_id) ??
                    stockLookup.bySymbol.get(row.symbol);
                  const daysUntilXd = diffDaysBetweenIso(todayIso, row.ex_date);
                  const isManual = row.source === 'MANUAL';

                  return (
                    <tr
                      key={row.id ?? `${row.symbol}-${row.ex_date}`}
                      className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                      {/* Stock */}
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-display font-bold text-slate-900 dark:text-slate-50">
                            {row.symbol}
                          </span>
                          <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {row.currency}
                          </span>
                          {isManual && (
                            <span
                              title="ยืนยัน/แก้ไขด้วยตนเอง (สคริปต์อัตโนมัติจะไม่เขียนทับ)"
                              className="inline-flex items-center gap-0.5 rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-1.5 py-0.5 text-[10px] font-semibold text-[#0369A1] dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300"
                            >
                              <ShieldCheck className="h-2.5 w-2.5" />
                              MANUAL
                            </span>
                          )}
                        </div>
                        {(stockMeta?.company_name || row.note) && (
                          <p
                            title={row.note || stockMeta?.company_name}
                            className="mt-0.5 max-w-[240px] truncate text-[11px] text-slate-500 dark:text-slate-400"
                          >
                            {stockMeta?.company_name || row.note}
                          </p>
                        )}
                      </td>

                      {/* Ex-Date */}
                      <td className="whitespace-nowrap px-4 py-3.5 tabular-nums">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatDateTH(row.ex_date)}
                        </div>
                        {daysUntilXd !== null && daysUntilXd >= 0 && daysUntilXd <= 30 && (
                          <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                            {daysUntilXd === 0 ? 'ขึ้น XD วันนี้' : `อีก ${daysUntilXd} วัน`}
                          </div>
                        )}
                        {daysUntilXd !== null && daysUntilXd < 0 && (
                          <div className="text-[11px] text-slate-400 dark:text-slate-500">
                            ขึ้น XD แล้ว
                          </div>
                        )}
                      </td>

                      {/* Pay Date */}
                      <td className="whitespace-nowrap px-4 py-3.5 text-slate-700 tabular-nums dark:text-slate-300">
                        {row.pay_date ? formatDateTH(row.pay_date) : '—'}
                      </td>

                      {/* Holding Amount */}
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium text-slate-800 tabular-nums dark:text-slate-200">
                        {formatNumber(row.holding_amount, row.holding_amount % 1 === 0 ? 0 : 4)}
                      </td>

                      {/* DPS Local */}
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium text-slate-800 tabular-nums dark:text-slate-200">
                        {formatLocalDps(row.dps_local, row.currency)}
                      </td>

                      {/* WHT % */}
                      <td className="whitespace-nowrap px-4 py-3.5 text-right text-slate-600 tabular-nums dark:text-slate-400">
                        {formatNumber(row.wht_pct, row.wht_pct % 1 === 0 ? 0 : 2)}%
                      </td>

                      {/* Estimated Net THB */}
                      <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums">
                        <div className="font-semibold text-[#10B981] dark:text-emerald-400">
                          {formatThbAmount(row.est_net_thb)}
                        </div>
                        {row.currency !== 'THB' && row.fx_rate_thb > 0 && (
                          <div className="text-[11px] text-slate-400 dark:text-slate-500">
                            FX {formatNumber(row.fx_rate_thb, 2)}
                          </div>
                        )}
                      </td>

                      {/* Status Badge */}
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(row)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-[#0284C7] hover:bg-[#E0F2FE]/60 hover:text-[#0284C7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500/60 dark:hover:bg-sky-500/15 dark:hover:text-sky-300"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>ยืนยัน/แก้ไข</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteRow(row)}
                            aria-label={`ลบรอบปันผล ${row.symbol}`}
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

      {/* Add / Edit / Confirm Modal */}
      <DividendCalendarModal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false);
          setEditingRow(null);
        }}
        initialRow={editingRow}
        stocks={stocks}
        portfolioSummary={portfolioSummary}
        onSubmit={handleSaveModal}
        submitting={submitting}
      />

      {/* Delete Confirmation Modal */}
      {confirmDeleteRow && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-div-cal-title"
          onClick={() => {
            if (!deleting) setConfirmDeleteRow(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-[#111827] dark:text-slate-50"
          >
            <h3
              id="confirm-delete-div-cal-title"
              className="font-display text-base font-bold text-slate-900 dark:text-slate-50"
            >
              ยืนยันการลบรอบปันผล
            </h3>
            <p className="mt-2 text-xs md:text-sm text-slate-600 dark:text-slate-400">
              คุณต้องการลบรอบปันผลของ{' '}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {confirmDeleteRow.symbol}
              </span>{' '}
              วัน XD{' '}
              <span className="font-semibold tabular-nums">
                {formatDateTH(confirmDeleteRow.ex_date)}
              </span>{' '}
              ยอดสุทธิคาดการณ์{' '}
              <span className="font-semibold tabular-nums">
                {formatThbAmount(confirmDeleteRow.est_net_thb)}
              </span>{' '}
              ใช่หรือไม่?
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteRow(null)}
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
