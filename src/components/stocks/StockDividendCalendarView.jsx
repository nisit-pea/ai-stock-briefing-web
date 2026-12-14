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
      dotColor: '#31A24C',
      className:
        'border-[var(--color-success)]/30 bg-[var(--color-success)]/12 text-[var(--color-success)]',
    };
  }
  if (normalized === 'PAID') {
    return {
      label: 'รับแล้ว',
      dotColor: '#0064E0',
      className:
        'border-[var(--brand-primary)]/30 bg-[var(--brand-tint)] text-[var(--brand-primary)]',
    };
  }
  return {
    label: 'คาดการณ์',
    dotColor: '#F2A918',
    className:
      'border-[var(--color-attention)]/35 bg-[var(--color-attention)]/14 text-[#9A6700] dark:text-[#F7B928]',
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
    <div className="min-w-[240px] max-w-[320px] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5 text-xs text-[var(--text-primary)] shadow-[var(--shadow-floating)]">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-2">
        <span className="font-display text-sm font-bold text-[var(--text-primary)]">
          {bucket.fullLabel}
        </span>
        <span className="font-display text-sm font-bold text-[var(--color-success)] tabular-nums">
          {formatThbAmount(bucket.totalThb)}
        </span>
      </div>

      {/* Status breakdown */}
      <div className="mt-2 space-y-1 tabular-nums">
        {bucket.confirmedThb > 0 && (
          <div className="flex items-center justify-between text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--color-success)]" />
              ประกาศแล้ว (CONFIRMED)
            </span>
            <span className="font-semibold text-[var(--text-primary)]">
              {formatThbAmount(bucket.confirmedThb)}
            </span>
          </div>
        )}
        {bucket.estimatedThb > 0 && (
          <div className="flex items-center justify-between text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--color-warning)]" />
              คาดการณ์ (ESTIMATED)
            </span>
            <span className="font-semibold text-[var(--text-primary)]">
              {formatThbAmount(bucket.estimatedThb)}
            </span>
          </div>
        )}
        {bucket.paidThb > 0 && (
          <div className="flex items-center justify-between text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--brand-primary)]" />
              รับแล้ว (PAID)
            </span>
            <span className="font-semibold text-[var(--text-primary)]">
              {formatThbAmount(bucket.paidThb)}
            </span>
          </div>
        )}
      </div>

      {/* Stock Payout List */}
      {sortedPayouts.length > 0 ? (
        <div className="mt-2.5 border-t border-[var(--border-hairline)] pt-2">
          <div className="mb-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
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
                    <span className="font-semibold text-[var(--text-primary)]">
                      {item.symbol}
                    </span>
                    <span className="truncate text-[var(--text-muted)]">
                      ({formatDateTH(item.pay_date || item.ex_date)})
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold text-[var(--text-primary)]">
                    {formatThbAmount(item.est_net_thb)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="mt-2 text-[11px] text-[var(--text-muted)]">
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

  const gridStroke = 'var(--border-hairline)';
  const axisTickColor = 'var(--text-muted)';

  return (
    <div className="space-y-6">
      {/* Header + Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-[var(--color-attention)]" />
            <h2 className="font-display text-xl md:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              ปฏิทินปันผลคาดการณ์ (XD &amp; Payment)
            </h2>
          </div>
          <p className="mt-0.5 text-xs md:text-sm text-[var(--text-muted)]">
            คาดการณ์เงินปันผลล่วงหน้า 12 เดือนของหุ้นที่ถือครองในพอร์ต พร้อมจัดการยืนยันวัน XD และอัตรา WHT
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={refetch}
            disabled={loading}
            className="btn-pill-outline text-xs md:text-sm"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[var(--brand-primary)] ${loading ? 'animate-spin' : ''}`}
            />
            <span>รีเฟรชข้อมูล</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAddModal}
            className="btn-pill-ink text-xs md:text-sm"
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
          className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-success)]/30 bg-[var(--color-success)]/12 px-4 py-3 text-xs md:text-sm text-[var(--color-success)]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            aria-label="ปิดการแจ้งเตือน"
            className="cursor-pointer rounded-full p-1 hover:bg-[var(--color-success)]/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Error Banner */}
      {(error || actionError) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-critical)]/30 bg-[var(--color-critical)]/10 px-4 py-3 text-xs md:text-sm text-[var(--color-critical)]"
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
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--color-critical)]/35 bg-[var(--bg-card)] px-3.5 py-1 text-xs font-semibold text-[var(--color-critical)] hover:bg-[var(--color-critical)]/10"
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
            <span className="text-xs md:text-sm font-semibold text-[var(--text-muted)]">
              ปันผลคาดการณ์รวม 12 เดือนข้างหน้า (สุทธิ)
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--color-success)]/30 bg-[var(--color-success)]/12 text-[var(--color-success)]">
              <Coins className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-[var(--color-success)] tabular-nums">
            {formatThbAmount(kpiSummary.total12mNetThb)}
          </p>
          <p className="mt-1.5 text-xs text-[var(--text-muted)] tabular-nums">
            ประกาศแล้ว {formatThbAmount(kpiSummary.confirmedNetThb)} • คาดการณ์{' '}
            {formatThbAmount(kpiSummary.estimatedNetThb)}
          </p>
        </div>

        {/* Card 2: Monthly Average Dividend */}
        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs md:text-sm font-semibold text-[var(--text-muted)]">
              เฉลี่ยรับปันผลต่อเดือน (THB/เดือน)
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--brand-primary)]/30 bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
            {formatThbAmount(kpiSummary.monthlyAvgThb)}
          </p>
          <p className="mt-1.5 text-xs text-[var(--text-muted)] tabular-nums">
            จ่ายทั้งหมด {kpiSummary.payoutCount} รอบ กระจายใน {kpiSummary.activeMonthCount} เดือน
          </p>
        </div>

        {/* Card 3: Yield on Cost (YoC %) */}
        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs md:text-sm font-semibold text-[var(--text-muted)]">
              Yield on Cost (YoC %)
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--color-attention)]/35 bg-[var(--color-attention)]/14 text-[#9A6700] dark:text-[#F7B928]">
              <Percent className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl md:text-3xl font-bold tracking-tight text-[var(--brand-primary)] tabular-nums">
            {kpiSummary.yocPct !== null ? `${formatNumber(kpiSummary.yocPct, 2)}%` : '—'}
          </p>
          <p className="mt-1.5 text-xs text-[var(--text-muted)] tabular-nums">
            ฐานต้นทุนพอร์ตหุ้นรวม{' '}
            {totalStockCostThb > 0 ? formatThbAmount(totalStockCostThb) : '—'}
          </p>
        </div>
      </section>

      {/* 12-Month Monthly Dividend Forecast Bar Chart */}
      <section className="card-executive p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base md:text-lg font-bold text-[var(--text-primary)]">
              กราฟปันผลสุทธิคาดการณ์รายเดือน 12 เดือน (Monthly Dividend Forecast)
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              จัดกลุ่มตามเดือนที่รับเงินปันผล (pay_date) แยกสีระหว่างประกาศแล้วกับคาดการณ์ — ชี้เมาส์เพื่อดูรายชื่อหุ้น
            </p>
          </div>
        </div>

        {loading && rows.length === 0 ? (
          <div className="flex h-72 items-center justify-center gap-2 text-sm text-[var(--text-muted)]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--brand-primary)]" />
            <span>กำลังโหลดกราฟปันผลคาดการณ์...</span>
          </div>
        ) : upcoming12mRows.length === 0 ? (
          <div className="flex h-60 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-4 text-center text-xs md:text-sm text-[var(--text-muted)]">
            <CalendarDays className="h-6 w-6 text-[var(--text-muted)]" />
            <span>ยังไม่มีรายการปันผลคาดการณ์ในช่วง 12 เดือนข้างหน้า</span>
            <span className="text-xs text-[var(--text-muted)]">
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
                  tick={{
                    fill: axisTickColor,
                    fontSize: 12,
                    style: { fontVariantNumeric: 'tabular-nums' },
                  }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatCompactThbAxis}
                  tick={{
                    fill: axisTickColor,
                    fontSize: 12,
                    style: { fontVariantNumeric: 'tabular-nums' },
                  }}
                  axisLine={false}
                  tickLine={false}
                  width={60}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(46,137,255,0.10)' : 'rgba(0,100,224,0.06)' }}
                  content={<ForecastChartTooltip />}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '8px', color: 'var(--text-secondary)' }}
                  formatter={(value) => (
                    <span style={{ color: 'var(--text-secondary)' }}>{value}</span>
                  )}
                  iconType="circle"
                />
                <Bar
                  dataKey="confirmedThb"
                  name="ยืนยันแล้ว (CONFIRMED)"
                  stackId="dividend"
                  fill={isDark ? '#3FB950' : '#31A24C'}
                  radius={[0, 0, 0, 0]}
                />
                {hasPaidInChart && (
                  <Bar
                    dataKey="paidThb"
                    name="รับแล้ว (PAID)"
                    stackId="dividend"
                    fill={isDark ? '#2E89FF' : '#0064E0'}
                    radius={[0, 0, 0, 0]}
                  />
                )}
                <Bar
                  dataKey="estimatedThb"
                  name="คาดการณ์ (ESTIMATED)"
                  stackId="dividend"
                  fill="#F7B928"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Upcoming XD & Payment Date Table */}
      <section className="card-executive overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[var(--border-hairline)] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="font-display text-base md:text-lg font-bold text-[var(--text-primary)]">
              ตารางวันขึ้น XD และวันจ่ายปันผล (Upcoming XD &amp; Payment Date)
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              เรียงตามวันขึ้น XD (ex_date) — กด &quot;ยืนยัน/แก้ไข&quot; เพื่อล็อกค่าจริงไม่ให้สคริปต์อัตโนมัติทับ
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Range Filter */}
            <div
              role="group"
              aria-label="กรองช่วงเวลา"
              className="inline-flex rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] p-0.5"
            >
              {RANGE_FILTERS.map((opt) => {
                const active = rangeFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRangeFilter(opt.id)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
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

            {/* Status Filter */}
            <select
              aria-label="กรองตามสถานะ"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-executive cursor-pointer px-3 py-1.5 text-xs font-semibold"
            >
              {STATUS_FILTERS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Capsule Symbol Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อหุ้น..."
                className="w-36 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-ring)] sm:w-44"
              />
            </div>

            <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
              {filteredTableRows.length} รายการ
            </span>
          </div>
        </div>

        {loading && filteredTableRows.length === 0 ? (
          <div className="flex items-center justify-center gap-2 px-5 py-10 text-sm text-[var(--text-muted)]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--brand-primary)]" />
            <span>กำลังโหลดรายการปฏิทินปันผล...</span>
          </div>
        ) : filteredTableRows.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs md:text-sm text-[var(--text-muted)]">
            ไม่พบรายการปฏิทินปันผลตามเงื่อนไขที่เลือก
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left text-xs md:text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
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
              <tbody className="divide-y divide-[var(--border-hairline)]">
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
                      className="bg-[var(--bg-card)] transition-colors hover:bg-[var(--bg-surface-soft)]"
                    >
                      {/* Stock */}
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-display font-bold text-[var(--text-primary)]">
                            {row.symbol}
                          </span>
                          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                            {row.currency}
                          </span>
                          {isManual && (
                            <span
                              title="ยืนยัน/แก้ไขด้วยตนเอง (สคริปต์อัตโนมัติจะไม่เขียนทับ)"
                              className="inline-flex items-center gap-0.5 rounded-full border border-[var(--brand-primary)]/30 bg-[var(--brand-tint)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand-primary)]"
                            >
                              <ShieldCheck className="h-2.5 w-2.5" />
                              MANUAL
                            </span>
                          )}
                        </div>
                        {(stockMeta?.company_name || row.note) && (
                          <p
                            title={row.note || stockMeta?.company_name}
                            className="mt-0.5 max-w-[240px] truncate text-[11px] text-[var(--text-muted)]"
                          >
                            {stockMeta?.company_name || row.note}
                          </p>
                        )}
                      </td>

                      {/* Ex-Date */}
                      <td className="whitespace-nowrap px-4 py-3.5 tabular-nums">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {formatDateTH(row.ex_date)}
                        </div>
                        {daysUntilXd !== null && daysUntilXd >= 0 && daysUntilXd <= 30 && (
                          <div className="text-[11px] font-semibold text-[#9A6700] dark:text-[#F7B928]">
                            {daysUntilXd === 0 ? 'ขึ้น XD วันนี้' : `อีก ${daysUntilXd} วัน`}
                          </div>
                        )}
                        {daysUntilXd !== null && daysUntilXd < 0 && (
                          <div className="text-[11px] text-[var(--text-muted)]">
                            ขึ้น XD แล้ว
                          </div>
                        )}
                      </td>

                      {/* Pay Date */}
                      <td className="whitespace-nowrap px-4 py-3.5 text-[var(--text-secondary)] tabular-nums">
                        {row.pay_date ? formatDateTH(row.pay_date) : '—'}
                      </td>

                      {/* Holding Amount */}
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium text-[var(--text-primary)] tabular-nums">
                        {formatNumber(row.holding_amount, row.holding_amount % 1 === 0 ? 0 : 4)}
                      </td>

                      {/* DPS Local */}
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium text-[var(--text-primary)] tabular-nums">
                        {formatLocalDps(row.dps_local, row.currency)}
                      </td>

                      {/* WHT % */}
                      <td className="whitespace-nowrap px-4 py-3.5 text-right text-[var(--text-muted)] tabular-nums">
                        {formatNumber(row.wht_pct, row.wht_pct % 1 === 0 ? 0 : 2)}%
                      </td>

                      {/* Estimated Net THB */}
                      <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums">
                        <div className="font-semibold text-[var(--color-success)]">
                          {formatThbAmount(row.est_net_thb)}
                        </div>
                        {row.currency !== 'THB' && row.fx_rate_thb > 0 && (
                          <div className="text-[11px] text-[var(--text-muted)]">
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
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--brand-tint)] hover:text-[var(--brand-primary)]"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>ยืนยัน/แก้ไข</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteRow(row)}
                            aria-label={`ลบรอบปันผล ${row.symbol}`}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--color-critical)]/30 bg-[var(--color-critical)]/10 px-2.5 py-1 text-xs font-semibold text-[var(--color-critical)] transition-colors hover:bg-[var(--color-critical)] hover:text-white"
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
          className="modal-backdrop-global fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal-container-global w-full max-w-md p-5"
          >
            <h3
              id="confirm-delete-div-cal-title"
              className="font-display text-base font-bold text-[var(--text-primary)]"
            >
              ยืนยันการลบรอบปันผล
            </h3>
            <p className="mt-2 text-xs md:text-sm text-[var(--text-secondary)]">
              คุณต้องการลบรอบปันผลของ{' '}
              <span className="font-semibold text-[var(--text-primary)]">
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
                className="btn-pill-outline text-xs md:text-sm"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--color-critical)] px-4 py-2 text-xs md:text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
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
