import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { toFiniteNumber } from '../lib/formatters';

export const VIEW_SELECT_COLUMNS = [
  'id',
  'ticker_id',
  'symbol',
  'currency',
  'ex_date',
  'pay_date',
  'dps_local',
  'wht_pct',
  'status',
  'source',
  'note',
  'updated_at',
  'holding_amount',
  'avg_cost_thb',
  'portfolio_status',
  'fx_rate_thb',
  'est_gross_thb',
  'est_net_thb',
].join(', ');

export function getTodayBangkokIso() {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}

export function addDaysToIso(isoDate, days) {
  const parts = String(isoDate ?? '').slice(0, 10).split('-');
  if (parts.length !== 3) return '';
  const dt = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  if (Number.isNaN(dt.getTime())) return '';
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function getDefaultWhtByCurrency(currency) {
  const cur = String(currency ?? 'THB').trim().toUpperCase();
  if (cur === 'USD') return 15;
  if (cur === 'HKD') return 0;
  return 10;
}

function normalizeCalendarRow(row) {
  const symbol = String(row?.symbol ?? '').trim().toUpperCase();
  const currency = String(row?.currency ?? 'THB').trim().toUpperCase() || 'THB';
  const statusRaw = String(row?.status ?? 'ESTIMATED').trim().toUpperCase();
  const status =
    statusRaw === 'CONFIRMED' || statusRaw === 'PAID' || statusRaw === 'ESTIMATED'
      ? statusRaw
      : 'ESTIMATED';
  const sourceRaw = String(row?.source ?? 'YFINANCE').trim().toUpperCase();
  const source = sourceRaw === 'MANUAL' ? 'MANUAL' : 'YFINANCE';

  return {
    id: row?.id ?? null,
    ticker_id: row?.ticker_id ?? null,
    symbol,
    currency,
    ex_date: row?.ex_date ? String(row.ex_date).slice(0, 10) : null,
    pay_date: row?.pay_date ? String(row.pay_date).slice(0, 10) : null,
    dps_local: toFiniteNumber(row?.dps_local) ?? 0,
    wht_pct: toFiniteNumber(row?.wht_pct) ?? getDefaultWhtByCurrency(currency),
    status,
    source,
    note: String(row?.note ?? '').trim(),
    updated_at: row?.updated_at ?? null,
    holding_amount: toFiniteNumber(row?.holding_amount) ?? 0,
    avg_cost_thb: toFiniteNumber(row?.avg_cost_thb) ?? 0,
    portfolio_status: row?.portfolio_status ?? null,
    fx_rate_thb: toFiniteNumber(row?.fx_rate_thb) ?? 1,
    est_gross_thb: toFiniteNumber(row?.est_gross_thb) ?? 0,
    est_net_thb: toFiniteNumber(row?.est_net_thb) ?? 0,
  };
}

/**
 * Build strictly writable payload for `public.stock_dividend_calendar`.
 * Never includes computed / joined columns from `v_stock_dividend_calendar`.
 */
function buildWritableCalendarPayload(input) {
  const symbol = String(input?.symbol ?? '').trim().toUpperCase();
  const currency = String(input?.currency ?? 'THB').trim().toUpperCase() || 'THB';
  const exDate = String(input?.ex_date ?? '').trim().slice(0, 10);
  const rawPayDate = String(input?.pay_date ?? '').trim().slice(0, 10);
  const dpsLocal = toFiniteNumber(input?.dps_local);
  const whtPct = toFiniteNumber(input?.wht_pct);
  const statusRaw = String(input?.status ?? 'CONFIRMED').trim().toUpperCase();
  const status =
    statusRaw === 'CONFIRMED' || statusRaw === 'PAID' || statusRaw === 'ESTIMATED'
      ? statusRaw
      : 'CONFIRMED';

  return {
    ticker_id: input?.ticker_id ?? null,
    symbol,
    currency,
    ex_date: exDate,
    pay_date: rawPayDate || null,
    dps_local: dpsLocal !== null ? Number(dpsLocal.toFixed(6)) : 0,
    wht_pct: whtPct !== null ? Number(whtPct.toFixed(2)) : getDefaultWhtByCurrency(currency),
    status,
    source: 'MANUAL',
    note: String(input?.note ?? '').trim() || null,
    updated_at: new Date().toISOString(),
  };
}

export function useStockDividendCalendar({ refreshSignal = 0 } = {}) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchCalendar = useCallback(async () => {
    if (!supabase) {
      setRows([]);
      setLoading(false);
      setError('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const { data, error: queryError } = await supabase
        .from('v_stock_dividend_calendar')
        .select(VIEW_SELECT_COLUMNS)
        .gt('holding_amount', 0)
        .order('ex_date', { ascending: true });

      if (queryError) throw queryError;

      const list = Array.isArray(data) ? data : [];
      setRows(list.map(normalizeCalendarRow).filter((r) => Boolean(r.symbol && r.ex_date)));
    } catch (err) {
      console.error('Failed to fetch v_stock_dividend_calendar:', err);
      setError(err?.message ?? 'ไม่สามารถโหลดปฏิทินปันผลคาดการณ์จาก Supabase ได้');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCalendar();
  }, [fetchCalendar, refreshSignal]);

  const createCalendarItem = useCallback(
    async (input) => {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }
      const payload = buildWritableCalendarPayload(input);
      const { error: insertError } = await supabase
        .from('stock_dividend_calendar')
        .insert(payload);

      if (insertError) {
        if (
          insertError?.code === '23505' ||
          String(insertError?.message ?? '').includes('uq_stock_div_cal_symbol_exdate')
        ) {
          throw new Error(
            `มีรอบปันผลของหุ้น ${payload.symbol} ในวัน XD ${payload.ex_date} อยู่แล้ว กรุณาแก้ไขรายการเดิมแทน`
          );
        }
        throw insertError;
      }

      await fetchCalendar();
    },
    [fetchCalendar]
  );

  const updateCalendarItem = useCallback(
    async (id, input) => {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }
      if (id === null || id === undefined) {
        throw new Error('ไม่พบรหัสรายการที่ต้องการแก้ไข');
      }
      const payload = buildWritableCalendarPayload(input);
      const { error: updateError } = await supabase
        .from('stock_dividend_calendar')
        .update(payload)
        .eq('id', id);

      if (updateError) {
        if (
          updateError?.code === '23505' ||
          String(updateError?.message ?? '').includes('uq_stock_div_cal_symbol_exdate')
        ) {
          throw new Error(
            `มีรอบปันผลของหุ้น ${payload.symbol} ในวัน XD ${payload.ex_date} อยู่แล้ว`
          );
        }
        throw updateError;
      }

      await fetchCalendar();
    },
    [fetchCalendar]
  );

  const deleteCalendarItem = useCallback(
    async (id) => {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }
      if (id === null || id === undefined) {
        throw new Error('ไม่พบรหัสรายการที่ต้องการลบ');
      }
      const { error: deleteError } = await supabase
        .from('stock_dividend_calendar')
        .delete()
        .eq('id', id);

      if (deleteError) throw deleteError;
      await fetchCalendar();
    },
    [fetchCalendar]
  );

  return {
    rows,
    loading,
    error,
    refetch: fetchCalendar,
    createCalendarItem,
    updateCalendarItem,
    deleteCalendarItem,
  };
}
