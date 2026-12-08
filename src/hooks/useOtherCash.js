import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { toFiniteNumber } from '../lib/formatters';

export function useOtherCash() {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchAll = useCallback(async () => {
    if (!supabase) {
      setAccounts([]);
      setLoading(false);
      setError('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const { data, error: queryError } = await supabase
        .from('other_cash_balances')
        .select(
          'id, account_name, asset_group, currency, balance, fx_rate_thb, balance_thb, note, updated_at'
        )
        .order('id', { ascending: true });

      if (queryError) throw queryError;

      const rows = Array.isArray(data) ? data : [];
      const normalized = rows.map((row) => {
        const balance = toFiniteNumber(row?.balance) ?? 0;
        const currency = String(row?.currency ?? 'THB').trim().toUpperCase();
        const rawFx = toFiniteNumber(row?.fx_rate_thb);
        const fxRateThb = currency === 'THB' ? 1 : rawFx !== null && rawFx > 0 ? rawFx : 1;
        const rawBalanceThb = toFiniteNumber(row?.balance_thb);
        const balanceThb =
          rawBalanceThb !== null ? rawBalanceThb : Number((balance * fxRateThb).toFixed(2));

        return {
          id: row?.id ?? null,
          account_name: String(row?.account_name ?? '').trim(),
          asset_group: String(row?.asset_group ?? 'CRYPTO').trim().toUpperCase(),
          currency,
          balance,
          fx_rate_thb: fxRateThb,
          balance_thb: balanceThb,
          note: String(row?.note ?? '').trim(),
          updated_at: row?.updated_at ?? null,
        };
      });

      setAccounts(normalized);
    } catch (err) {
      console.error('Failed to fetch other_cash_balances:', err);
      setError(err?.message ?? 'ไม่สามารถโหลดข้อมูลเงินสดรอลงทุนจาก Supabase ได้');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const { totalCashThb, cryptoCashThb, goldCashThb } = useMemo(() => {
    let total = 0;
    let crypto = 0;
    let gold = 0;

    for (const acc of accounts) {
      const thb = acc?.balance_thb ?? 0;
      total += thb;
      if (acc.asset_group === 'CRYPTO') {
        crypto += thb;
      } else if (acc.asset_group === 'GOLD_TH') {
        gold += thb;
      }
    }

    return {
      totalCashThb: total,
      cryptoCashThb: crypto,
      goldCashThb: gold,
    };
  }, [accounts]);

  const addCashAccount = useCallback(
    async (payload) => {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }
      // Explicitly strip GENERATED ALWAYS column `balance_thb`
      const { balance_thb: _ignoredBalanceThb, id: _ignoredId, ...safePayload } = payload ?? {};
      const { error: insertError } = await supabase.from('other_cash_balances').insert({
        ...safePayload,
        updated_at: new Date().toISOString(),
      });

      if (insertError) throw insertError;
      await fetchAll();
    },
    [fetchAll]
  );

  const updateCashAccount = useCallback(
    async (id, payload) => {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }
      if (id === null || id === undefined) {
        throw new Error('ไม่พบรหัสบัญชีเงินสดที่ต้องการแก้ไข');
      }
      // Explicitly strip GENERATED ALWAYS column `balance_thb`
      const { balance_thb: _ignoredBalanceThb, id: _ignoredId, ...safePayload } = payload ?? {};
      const { error: updateError } = await supabase
        .from('other_cash_balances')
        .update({
          ...safePayload,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);

      if (updateError) throw updateError;
      await fetchAll();
    },
    [fetchAll]
  );

  const deleteCashAccount = useCallback(
    async (id) => {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }
      if (id === null || id === undefined) {
        throw new Error('ไม่พบรหัสบัญชีเงินสดที่ต้องการลบ');
      }
      const { error: deleteError } = await supabase
        .from('other_cash_balances')
        .delete()
        .eq('id', id);

      if (deleteError) throw deleteError;
      await fetchAll();
    },
    [fetchAll]
  );

  return {
    accounts,
    totalCashThb,
    cryptoCashThb,
    goldCashThb,
    loading,
    error,
    refetch: fetchAll,
    addCashAccount,
    updateCashAccount,
    deleteCashAccount,
  };
}
