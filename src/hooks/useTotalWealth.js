import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { toFiniteNumber } from '../lib/formatters';

export function useTotalWealth() {
  const [wealthRows, setWealthRows] = useState([]);
  const [snapshots, setSnapshots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchTotalWealth = useCallback(async () => {
    if (!supabase) {
      setWealthRows([]);
      setSnapshots([]);
      setLoading(false);
      setError('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [wealthRes, snapshotsRes] = await Promise.all([
        supabase
          .from('v_total_wealth_current')
          .select(
            'asset_class, total_cost_thb, current_value_thb, unrealized_pnl_thb, roi_pct, allocation_pct, last_price_date'
          ),
        supabase
          .from('total_wealth_snapshots')
          .select(
            'snapshot_date, stocks_thb, gold_thb, crypto_thb, rmf_ltf_thb, pvd_thb, cash_thb, total_wealth_thb'
          )
          .order('snapshot_date', { ascending: true }),
      ]);

      if (wealthRes?.error) throw wealthRes.error;
      if (snapshotsRes?.error) {
        console.warn('Failed to fetch total_wealth_snapshots:', snapshotsRes.error);
      }

      const rawWealth = Array.isArray(wealthRes?.data) ? wealthRes.data : [];
      const normalizedWealth = rawWealth
        .map((row) => {
          const totalCostThb = toFiniteNumber(row?.total_cost_thb) ?? 0;
          const currentValueThb = toFiniteNumber(row?.current_value_thb) ?? 0;
          const rawPnl = toFiniteNumber(row?.unrealized_pnl_thb);
          const unrealizedPnlThb = rawPnl !== null ? rawPnl : currentValueThb - totalCostThb;
          const rawRoi = toFiniteNumber(row?.roi_pct);
          const roiPct =
            rawRoi !== null
              ? rawRoi
              : totalCostThb > 0
                ? (unrealizedPnlThb / totalCostThb) * 100
                : null;

          return {
            asset_class: String(row?.asset_class ?? '').trim().toUpperCase(),
            total_cost_thb: totalCostThb,
            current_value_thb: currentValueThb,
            unrealized_pnl_thb: unrealizedPnlThb,
            roi_pct: roiPct,
            allocation_pct: toFiniteNumber(row?.allocation_pct),
            last_price_date: row?.last_price_date ?? null,
          };
        })
        .filter((row) => Boolean(row.asset_class))
        .sort((a, b) => b.current_value_thb - a.current_value_thb);

      const rawSnapshots =
        !snapshotsRes?.error && Array.isArray(snapshotsRes?.data) ? snapshotsRes.data : [];
      const normalizedSnapshots = rawSnapshots
        .map((row) => ({
          snapshot_date: row?.snapshot_date ?? null,
          stocks_thb: toFiniteNumber(row?.stocks_thb) ?? 0,
          gold_thb: toFiniteNumber(row?.gold_thb) ?? 0,
          crypto_thb: toFiniteNumber(row?.crypto_thb) ?? 0,
          rmf_ltf_thb: toFiniteNumber(row?.rmf_ltf_thb) ?? 0,
          pvd_thb: toFiniteNumber(row?.pvd_thb) ?? 0,
          cash_thb: toFiniteNumber(row?.cash_thb) ?? 0,
          total_wealth_thb: toFiniteNumber(row?.total_wealth_thb) ?? 0,
        }))
        .filter((row) => Boolean(row.snapshot_date));

      setWealthRows(normalizedWealth);
      setSnapshots(normalizedSnapshots);
    } catch (err) {
      console.error('Failed to fetch total wealth data:', err);
      setError(err?.message ?? 'ไม่สามารถโหลดข้อมูล Total Wealth จาก Supabase ได้');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTotalWealth();
  }, [fetchTotalWealth]);

  const summary = useMemo(() => {
    let netWorthThb = 0;
    let totalCostThb = 0;
    let totalPnlThb = 0;

    for (const row of wealthRows) {
      netWorthThb += row?.current_value_thb ?? 0;
      totalCostThb += row?.total_cost_thb ?? 0;
      totalPnlThb += row?.unrealized_pnl_thb ?? 0;
    }

    const totalRoiPct = totalCostThb > 0 ? (totalPnlThb / totalCostThb) * 100 : null;

    return {
      netWorthThb,
      totalCostThb,
      totalPnlThb,
      totalRoiPct,
    };
  }, [wealthRows]);

  return {
    wealthRows,
    snapshots,
    summary,
    loading,
    error,
    refetch: fetchTotalWealth,
  };
}
