import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { toFiniteNumber } from '../lib/formatters';

export function useInsurance() {
  const [rawPolicies, setRawPolicies] = useState([]);
  const [rawPayments, setRawPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchAll = useCallback(async () => {
    if (!supabase) {
      setRawPolicies([]);
      setRawPayments([]);
      setLoading(false);
      setError('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [policiesRes, paymentsRes] = await Promise.all([
        supabase
          .from('insurance_policies')
          .select(
            'id, policy_name, insurer, sum_assured, annual_premium, maturity_year, is_active, note, created_at'
          )
          .order('id', { ascending: true }),
        supabase
          .from('insurance_payments')
          .select(
            'id, policy_id, payment_date, amount_thb, tax_year, is_tax_deductible, note, created_at'
          )
          .order('payment_date', { ascending: false })
          .order('id', { ascending: false }),
      ]);

      if (policiesRes?.error) throw policiesRes.error;
      if (paymentsRes?.error) throw paymentsRes.error;

      const policiesList = Array.isArray(policiesRes?.data) ? policiesRes.data : [];
      const paymentsList = Array.isArray(paymentsRes?.data) ? paymentsRes.data : [];

      setRawPolicies(policiesList);
      setRawPayments(paymentsList);
    } catch (err) {
      console.error('Failed to fetch insurance data:', err);
      setError(err?.message ?? 'ไม่สามารถโหลดข้อมูลประกันชีวิตจาก Supabase ได้');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const { policies, payments, totalPaidThb } = useMemo(() => {
    const paidByPolicyId = new Map();
    let grandTotalPaid = 0;

    for (const p of rawPayments) {
      const amt = toFiniteNumber(p?.amount_thb) ?? 0;
      grandTotalPaid += amt;
      const pid = p?.policy_id;
      if (pid !== null && pid !== undefined) {
        paidByPolicyId.set(pid, (paidByPolicyId.get(pid) ?? 0) + amt);
      }
    }

    const policyById = new Map();
    const normalizedPolicies = rawPolicies.map((pol) => {
      const id = pol?.id ?? null;
      const paidTotalThb = id !== null ? paidByPolicyId.get(id) ?? 0 : 0;
      const normalized = {
        id,
        policy_name: String(pol?.policy_name ?? '').trim(),
        insurer: String(pol?.insurer ?? '').trim(),
        sum_assured: toFiniteNumber(pol?.sum_assured) ?? 0,
        annual_premium: toFiniteNumber(pol?.annual_premium) ?? 0,
        maturity_year: toFiniteNumber(pol?.maturity_year),
        is_active: pol?.is_active !== false,
        note: String(pol?.note ?? '').trim(),
        created_at: pol?.created_at ?? null,
        paidTotalThb,
      };
      if (id !== null) {
        policyById.set(id, normalized);
      }
      return normalized;
    });

    const normalizedPayments = rawPayments.map((pay) => {
      const pid = pay?.policy_id ?? null;
      const linkedPolicy = pid !== null ? policyById.get(pid) ?? null : null;
      return {
        id: pay?.id ?? null,
        policy_id: pid,
        policy_name: linkedPolicy?.policy_name ?? (pid !== null ? `กรมธรรม์ #${pid}` : 'ไม่ระบุกรมธรรม์'),
        insurer: linkedPolicy?.insurer ?? '',
        payment_date: pay?.payment_date ?? null,
        amount_thb: toFiniteNumber(pay?.amount_thb) ?? 0,
        tax_year: toFiniteNumber(pay?.tax_year),
        is_tax_deductible: pay?.is_tax_deductible !== false,
        note: String(pay?.note ?? '').trim(),
        created_at: pay?.created_at ?? null,
      };
    });

    return {
      policies: normalizedPolicies,
      payments: normalizedPayments,
      totalPaidThb: grandTotalPaid,
    };
  }, [rawPolicies, rawPayments]);

  const addPolicy = useCallback(
    async (payload) => {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }
      const { error: insertError } = await supabase
        .from('insurance_policies')
        .insert(payload);

      if (insertError) throw insertError;
      await fetchAll();
    },
    [fetchAll]
  );

  const updatePolicy = useCallback(
    async (id, payload) => {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }
      if (id === null || id === undefined) {
        throw new Error('ไม่พบรหัสกรมธรรม์ที่ต้องการแก้ไข');
      }
      const { id: _ignoredId, paidTotalThb: _ignoredPaid, created_at: _ignoredCreated, ...safePayload } =
        payload ?? {};
      const { error: updateError } = await supabase
        .from('insurance_policies')
        .update(safePayload)
        .eq('id', id);

      if (updateError) throw updateError;
      await fetchAll();
    },
    [fetchAll]
  );

  const deletePolicy = useCallback(
    async (id) => {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }
      if (id === null || id === undefined) {
        throw new Error('ไม่พบรหัสกรมธรรม์ที่ต้องการลบ');
      }
      const { error: deleteError } = await supabase
        .from('insurance_policies')
        .delete()
        .eq('id', id);

      if (deleteError) throw deleteError;
      await fetchAll();
    },
    [fetchAll]
  );

  const addPayment = useCallback(
    async (payload) => {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }
      const { error: insertError } = await supabase
        .from('insurance_payments')
        .insert(payload);

      if (insertError) throw insertError;
      await fetchAll();
    },
    [fetchAll]
  );

  const updatePayment = useCallback(
    async (id, payload) => {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }
      if (id === null || id === undefined) {
        throw new Error('ไม่พบรหัสรายการจ่ายเบี้ยที่ต้องการแก้ไข');
      }
      const {
        id: _ignoredId,
        policy_name: _ignoredName,
        insurer: _ignoredInsurer,
        created_at: _ignoredCreated,
        ...safePayload
      } = payload ?? {};
      const { error: updateError } = await supabase
        .from('insurance_payments')
        .update(safePayload)
        .eq('id', id);

      if (updateError) throw updateError;
      await fetchAll();
    },
    [fetchAll]
  );

  const deletePayment = useCallback(
    async (id) => {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }
      if (id === null || id === undefined) {
        throw new Error('ไม่พบรหัสรายการจ่ายเบี้ยที่ต้องการลบ');
      }
      const { error: deleteError } = await supabase
        .from('insurance_payments')
        .delete()
        .eq('id', id);

      if (deleteError) throw deleteError;
      await fetchAll();
    },
    [fetchAll]
  );

  return {
    policies,
    payments,
    totalPaidThb,
    loading,
    error,
    refetch: fetchAll,
    addPolicy,
    updatePolicy,
    deletePolicy,
    addPayment,
    updatePayment,
    deletePayment,
  };
}
