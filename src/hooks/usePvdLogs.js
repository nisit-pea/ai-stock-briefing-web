import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { toFiniteNumber } from '../lib/formatters';

export function usePvdLogs() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchLogs = useCallback(async () => {
    if (!supabase) {
      setLogs([]);
      setLoading(false);
      setError('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const { data, error: queryError } = await supabase
        .from('pvd_logs')
        .select(
          'id, record_date, investment_plan, employee_contrib, employer_contrib, employee_benefit, employer_benefit, total_value, note'
        )
        .order('record_date', { ascending: false });

      if (queryError) throw queryError;

      const rows = Array.isArray(data) ? data : [];
      const normalized = rows.map((row) => {
        const employeeContrib = toFiniteNumber(row?.employee_contrib) ?? 0;
        const employerContrib = toFiniteNumber(row?.employer_contrib) ?? 0;
        const employeeBenefit = toFiniteNumber(row?.employee_benefit) ?? 0;
        const employerBenefit = toFiniteNumber(row?.employer_benefit) ?? 0;
        const rawTotal = toFiniteNumber(row?.total_value);
        const totalValue =
          rawTotal !== null
            ? rawTotal
            : employeeContrib + employerContrib + employeeBenefit + employerBenefit;

        return {
          id: row?.id ?? null,
          record_date: row?.record_date ?? null,
          investment_plan: row?.investment_plan ?? '',
          employee_contrib: employeeContrib,
          employer_contrib: employerContrib,
          employee_benefit: employeeBenefit,
          employer_benefit: employerBenefit,
          total_value: totalValue,
          note: row?.note ?? '',
        };
      });

      setLogs(normalized);
    } catch (err) {
      console.error('Failed to fetch pvd_logs:', err);
      setError(err?.message ?? 'ไม่สามารถโหลดข้อมูล PVD จาก Supabase ได้');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const upsertPvdLog = useCallback(
    async (payload) => {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }
      // Explicitly strip GENERATED ALWAYS column `total_value` before upsert
      const { total_value: _ignoredTotal, ...safePayload } = payload ?? {};
      const { error: upsertError } = await supabase
        .from('pvd_logs')
        .upsert(safePayload, { onConflict: 'record_date' });

      if (upsertError) throw upsertError;
      await fetchLogs();
    },
    [fetchLogs]
  );

  const updatePvdLog = useCallback(
    async (id, payload) => {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }
      if (id === null || id === undefined) {
        throw new Error('ไม่พบรหัสรายการ PVD ที่ต้องการแก้ไข');
      }
      // Explicitly strip GENERATED ALWAYS column `total_value` before update
      const { total_value: _ignoredTotal, id: _ignoredId, ...safePayload } = payload ?? {};
      const { error: updateError } = await supabase
        .from('pvd_logs')
        .update(safePayload)
        .eq('id', id);

      if (updateError) throw updateError;
      await fetchLogs();
    },
    [fetchLogs]
  );

  const deletePvdLog = useCallback(
    async (id) => {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }
      if (id === null || id === undefined) {
        throw new Error('ไม่พบรหัสรายการ PVD ที่ต้องการลบ');
      }
      const { error: deleteError } = await supabase
        .from('pvd_logs')
        .delete()
        .eq('id', id);

      if (deleteError) throw deleteError;
      await fetchLogs();
    },
    [fetchLogs]
  );

  return {
    logs,
    latestLog: logs[0] || null,
    loading,
    error,
    refetch: fetchLogs,
    upsertPvdLog,
    updatePvdLog,
    deletePvdLog,
  };
}
