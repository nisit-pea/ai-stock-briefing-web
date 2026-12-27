import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { toFiniteNumber } from '../lib/formatters';
import {
  createDefaultTaxRule,
  createDefaultUserProfile,
  EXTERNAL_TAX_CATEGORIES,
  EXTERNAL_TAX_INCOME_CATEGORIES,
  normalizeTaxRule,
  normalizeUserProfile,
} from '../utils/taxCalculations';

const ADD_TX_TYPES = new Set(['BUY', 'SWITCH_IN']);
const EXTERNAL_CATEGORY_ORDER = new Map(
  EXTERNAL_TAX_CATEGORIES.map((c, idx) => [c.key, idx])
);
const EXTERNAL_INCOME_CATEGORY_ORDER = new Map(
  EXTERNAL_TAX_INCOME_CATEGORIES.map((c, idx) => [c.key, idx])
);

function normalizeExternalRow(row) {
  return {
    id: row?.id,
    user_id: row?.user_id,
    source: row?.source ?? 'my-ledger',
    tax_year: Number(row?.tax_year) || 2026,
    tax_category: String(row?.tax_category ?? 'other').trim().toLowerCase(),
    net_amount: toFiniteNumber(row?.net_amount) ?? 0,
    item_count: Math.max(0, Math.floor(toFiniteNumber(row?.item_count) ?? 0)),
    is_enabled: Boolean(row?.is_enabled),
    synced_at: row?.synced_at ?? null,
  };
}

function normalizeExternalWithholdingRow(row) {
  if (!row || typeof row !== 'object') return null;
  return {
    id: row?.id,
    user_id: row?.user_id,
    source: row?.source ?? 'my-ledger',
    tax_year: Number(row?.tax_year) || 2026,
    gross_income: toFiniteNumber(row?.gross_income) ?? 0,
    wht_amount: toFiniteNumber(row?.wht_amount) ?? 0,
    item_count: Math.max(0, Math.floor(toFiniteNumber(row?.item_count) ?? 0)),
    is_enabled: Boolean(row?.is_enabled),
    synced_at: row?.synced_at ?? null,
  };
}

function normalizeExternalIncomeRow(row) {
  const rawMonthly = Array.isArray(row?.monthly_breakdown) ? row.monthly_breakdown : [];
  const monthlyBreakdown = rawMonthly
    .map((m) => ({
      month: Math.floor(toFiniteNumber(m?.month) ?? 0),
      gross_income_thb: toFiniteNumber(m?.gross_income_thb ?? m?.gross_income ?? m?.amount_thb) ?? 0,
      wht_amount_thb: toFiniteNumber(m?.wht_amount_thb ?? m?.wht_amount ?? m?.wht) ?? 0,
      item_count: Math.max(0, Math.floor(toFiniteNumber(m?.item_count ?? m?.count) ?? 0)),
    }))
    .filter((m) => m.month >= 1 && m.month <= 12)
    .sort((a, b) => a.month - b.month);

  return {
    id: row?.id,
    tax_year: Number(row?.tax_year) || 2026,
    source: row?.source ?? 'my-ledger',
    category_name: String(row?.category_name ?? '').trim(),
    gross_income_thb: toFiniteNumber(row?.gross_income_thb) ?? 0,
    wht_amount_thb: toFiniteNumber(row?.wht_amount_thb) ?? 0,
    item_count: Math.max(0, Math.floor(toFiniteNumber(row?.item_count) ?? 0)),
    monthly_breakdown: monthlyBreakdown,
    is_enabled: Boolean(row?.is_enabled),
    synced_at: row?.synced_at ?? null,
    updated_at: row?.updated_at ?? null,
  };
}

function resolveRecordYear(explicitYear, dateStr) {
  const yr = Number(explicitYear);
  if (Number.isFinite(yr) && yr >= 1900 && yr <= 2200) return yr;
  const dateYr = Number(String(dateStr ?? '').slice(0, 4));
  return Number.isFinite(dateYr) && dateYr >= 1900 ? dateYr : null;
}

export function useTaxDeduction(selectedTaxYear) {
  const [rulesByYear, setRulesByYear] = useState({});
  const [availableYears, setAvailableYears] = useState([2026]);
  const [userProfile, setUserProfile] = useState(() => createDefaultUserProfile(selectedTaxYear));
  const [hasSavedProfile, setHasSavedProfile] = useState(false);
  const [autoData, setAutoData] = useState({
    rmfThb: 0,
    rmfCount: 0,
    thaiEsgThb: 0,
    thaiEsgCount: 0,
    thaiEsgxThb: 0,
    thaiEsgxCount: 0,
    lifeInsuranceThb: 0,
    lifeInsuranceCount: 0,
    dividendGrossThb: 0,
    dividendWhtThb: 0,
    dividendTaxCreditThb: 0,
    dividendCount: 0,
  });
  const [externalDeductions, setExternalDeductions] = useState([]);
  const [externalWithholdingTax, setExternalWithholdingTax] = useState(null);
  const [externalTaxIncomes, setExternalTaxIncomes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchAll = useCallback(async () => {
    if (!supabase) {
      setError('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const targetYear = Number(selectedTaxYear) || 2026;

      const [
        rulesRes,
        profileRes,
        otherTxRes,
        insPayRes,
        stockDivRes,
        extDedRes,
        extWhtRes,
        extIncRes,
      ] = await Promise.all([
          supabase
            .from('tax_rules_config')
            .select('*')
            .order('tax_year', { ascending: false }),
          supabase
            .from('tax_user_profiles')
            .select('*')
            .eq('tax_year', targetYear)
            .maybeSingle(),
          supabase
            .from('other_transactions')
            .select('id, tx_date, asset_class, tx_type, total_amount_thb, tax_year, is_tax_deductible')
            .in('asset_class', ['RMF', 'THAI_ESG', 'THAI_ESGX']),
          supabase
            .from('insurance_payments')
            .select('id, payment_date, amount_thb, tax_year, is_tax_deductible'),
          supabase
            .from('stock_dividends')
            .select('id, payment_date, gross_dividend_thb, wht_thb, tax_credit_thb, tax_year'),
          supabase
            .from('external_tax_deductions')
            .select(
              'id, user_id, source, tax_year, tax_category, net_amount, item_count, is_enabled, synced_at'
            )
            .eq('source', 'my-ledger')
            .eq('tax_year', targetYear),
          supabase
            .from('external_withholding_tax')
            .select(
              'id, user_id, source, tax_year, gross_income, wht_amount, item_count, is_enabled, synced_at'
            )
            .eq('source', 'my-ledger')
            .eq('tax_year', targetYear)
            .maybeSingle(),
          supabase
            .from('external_tax_incomes')
            .select(
              'id, tax_year, source, category_name, gross_income_thb, wht_amount_thb, item_count, monthly_breakdown, is_enabled, synced_at, updated_at'
            )
            .eq('source', 'my-ledger')
            .eq('tax_year', targetYear),
        ]);

      if (rulesRes.error) throw rulesRes.error;
      if (profileRes.error) throw profileRes.error;
      if (otherTxRes.error) throw otherTxRes.error;
      if (insPayRes.error) throw insPayRes.error;
      if (stockDivRes.error) throw stockDivRes.error;
      if (extDedRes.error) {
        console.warn('Failed to fetch external_tax_deductions:', extDedRes.error);
      }
      if (extWhtRes.error) {
        console.warn('Failed to fetch external_withholding_tax:', extWhtRes.error);
      }
      if (extIncRes.error) {
        console.warn('Failed to fetch external_tax_incomes:', extIncRes.error);
      }

      // 1. Rules config map + available years list
      const rulesMap = {};
      const yearSet = new Set([2026, targetYear]);
      for (const row of Array.isArray(rulesRes.data) ? rulesRes.data : []) {
        const normalized = normalizeTaxRule(row);
        rulesMap[normalized.tax_year] = normalized;
        yearSet.add(normalized.tax_year);
      }

      // 2. Auto-pulled totals for targetYear (and collect years present in ledgers)
      let rmfThb = 0;
      let rmfCount = 0;
      let thaiEsgThb = 0;
      let thaiEsgCount = 0;
      let thaiEsgxThb = 0;
      let thaiEsgxCount = 0;

      for (const tx of Array.isArray(otherTxRes.data) ? otherTxRes.data : []) {
        const yr = resolveRecordYear(tx?.tax_year, tx?.tx_date);
        if (yr !== null) yearSet.add(yr);
        if (yr !== targetYear) continue;

        const txType = String(tx?.tx_type ?? '').trim().toUpperCase();
        if (!ADD_TX_TYPES.has(txType)) continue;
        if (tx?.is_tax_deductible !== true) continue;

        const cls = String(tx?.asset_class ?? '').trim().toUpperCase();
        const amt = toFiniteNumber(tx?.total_amount_thb) ?? 0;
        if (amt <= 0) continue;

        if (cls === 'RMF') {
          rmfThb += amt;
          rmfCount += 1;
        } else if (cls === 'THAI_ESG') {
          thaiEsgThb += amt;
          thaiEsgCount += 1;
        } else if (cls === 'THAI_ESGX') {
          thaiEsgxThb += amt;
          thaiEsgxCount += 1;
        }
      }

      let lifeInsuranceThb = 0;
      let lifeInsuranceCount = 0;
      for (const pay of Array.isArray(insPayRes.data) ? insPayRes.data : []) {
        const yr = resolveRecordYear(pay?.tax_year, pay?.payment_date);
        if (yr !== null) yearSet.add(yr);
        if (yr !== targetYear) continue;
        if (pay?.is_tax_deductible !== true) continue;

        const amt = toFiniteNumber(pay?.amount_thb) ?? 0;
        if (amt <= 0) continue;
        lifeInsuranceThb += amt;
        lifeInsuranceCount += 1;
      }

      let dividendGrossThb = 0;
      let dividendWhtThb = 0;
      let dividendTaxCreditThb = 0;
      let dividendCount = 0;
      for (const div of Array.isArray(stockDivRes.data) ? stockDivRes.data : []) {
        const yr = resolveRecordYear(div?.tax_year, div?.payment_date);
        if (yr !== null) yearSet.add(yr);
        if (yr !== targetYear) continue;

        dividendGrossThb += toFiniteNumber(div?.gross_dividend_thb) ?? 0;
        dividendWhtThb += toFiniteNumber(div?.wht_thb) ?? 0;
        dividendTaxCreditThb += toFiniteNumber(div?.tax_credit_thb) ?? 0;
        dividendCount += 1;
      }

      const sortedYears = Array.from(yearSet).sort((a, b) => b - a);
      setRulesByYear(rulesMap);
      setAvailableYears(sortedYears);

      if (profileRes.data) {
        setUserProfile(normalizeUserProfile(profileRes.data, targetYear));
        setHasSavedProfile(true);
      } else {
        setUserProfile(createDefaultUserProfile(targetYear));
        setHasSavedProfile(false);
      }

      setAutoData({
        rmfThb,
        rmfCount,
        thaiEsgThb,
        thaiEsgCount,
        thaiEsgxThb,
        thaiEsgxCount,
        lifeInsuranceThb,
        lifeInsuranceCount,
        dividendGrossThb,
        dividendWhtThb,
        dividendTaxCreditThb,
        dividendCount,
      });

      const normalizedExt = (Array.isArray(extDedRes?.data) ? extDedRes.data : [])
        .map(normalizeExternalRow)
        .sort(
          (a, b) =>
            (EXTERNAL_CATEGORY_ORDER.get(a.tax_category) ?? 99) -
            (EXTERNAL_CATEGORY_ORDER.get(b.tax_category) ?? 99)
        );
      setExternalDeductions(normalizedExt);
      setExternalWithholdingTax(normalizeExternalWithholdingRow(extWhtRes?.data ?? null));

      const normalizedExtIncomes = (Array.isArray(extIncRes?.data) ? extIncRes.data : [])
        .map(normalizeExternalIncomeRow)
        .sort(
          (a, b) =>
            (EXTERNAL_INCOME_CATEGORY_ORDER.get(a.category_name) ?? 99) -
            (EXTERNAL_INCOME_CATEGORY_ORDER.get(b.category_name) ?? 99)
        );
      setExternalTaxIncomes(normalizedExtIncomes);
    } catch (err) {
      setError(err?.message ?? 'ไม่สามารถโหลดข้อมูลการวางแผนลดหย่อนภาษีได้');
    } finally {
      setLoading(false);
    }
  }, [selectedTaxYear]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const activeRule =
    rulesByYear[Number(selectedTaxYear)] ??
    createDefaultTaxRule(Number(selectedTaxYear) || 2026);

  const hasSavedRuleForYear = Boolean(rulesByYear[Number(selectedTaxYear)]);

  const saveUserProfile = useCallback(
    async (profileInput) => {
      if (!supabase) throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      const normalized = normalizeUserProfile(profileInput, selectedTaxYear);
      const payload = {
        tax_year: normalized.tax_year,
        annual_salary_thb: normalized.annual_salary_thb,
        other_income_thb: normalized.other_income_thb,
        withholding_tax_paid_thb: normalized.withholding_tax_paid_thb,
        has_spouse_no_income: normalized.has_spouse_no_income,
        child_count_normal: normalized.child_count_normal,
        child_count_bonus: normalized.child_count_bonus,
        parent_count: normalized.parent_count,
        social_security_thb: normalized.social_security_thb,
        pvd_employee_manual_thb: normalized.pvd_employee_manual_thb,
        annuity_insurance_thb: normalized.annuity_insurance_thb,
        health_insurance_self_thb: normalized.health_insurance_self_thb,
        parent_health_insurance_thb: normalized.parent_health_insurance_thb,
        home_loan_interest_thb: normalized.home_loan_interest_thb,
        solar_rooftop_thb: normalized.solar_rooftop_thb,
        donation_general_thb: normalized.donation_general_thb,
        donation_edu_2x_thb: normalized.donation_edu_2x_thb,
        other_deductions_thb: normalized.other_deductions_thb,
        include_dividend_in_tax: normalized.include_dividend_in_tax,
        note: normalized.note.trim() || null,
        updated_at: new Date().toISOString(),
      };

      const { error: upsertErr } = await supabase
        .from('tax_user_profiles')
        .upsert(payload, { onConflict: 'tax_year' });

      if (upsertErr) throw upsertErr;
      await fetchAll();
    },
    [selectedTaxYear, fetchAll]
  );

  const saveTaxRule = useCallback(
    async (ruleInput) => {
      if (!supabase) throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      const normalized = normalizeTaxRule(ruleInput, selectedTaxYear);
      const payload = {
        tax_year: normalized.tax_year,
        personal_deduction: normalized.personal_deduction,
        spouse_deduction: normalized.spouse_deduction,
        child_deduction: normalized.child_deduction,
        child_second_bonus: normalized.child_second_bonus,
        parent_deduction: normalized.parent_deduction,
        social_security_max: normalized.social_security_max,
        life_insurance_max: normalized.life_insurance_max,
        health_insurance_max: normalized.health_insurance_max,
        parent_health_max: normalized.parent_health_max,
        retirement_group_max: normalized.retirement_group_max,
        rmf_income_pct: normalized.rmf_income_pct,
        pvd_income_pct: normalized.pvd_income_pct,
        annuity_income_pct: normalized.annuity_income_pct,
        annuity_max: normalized.annuity_max,
        thai_esg_income_pct: normalized.thai_esg_income_pct,
        thai_esg_max: normalized.thai_esg_max,
        thai_esgx_ltf_max: normalized.thai_esgx_ltf_max,
        home_loan_interest_max: normalized.home_loan_interest_max,
        solar_rooftop_max: normalized.solar_rooftop_max,
        expense_deduction_pct: normalized.expense_deduction_pct,
        expense_deduction_max: normalized.expense_deduction_max,
        tax_brackets: normalized.tax_brackets,
        note: normalized.note.trim() || null,
        updated_at: new Date().toISOString(),
      };

      const { error: upsertErr } = await supabase
        .from('tax_rules_config')
        .upsert(payload, { onConflict: 'tax_year' });

      if (upsertErr) throw upsertErr;
      await fetchAll();
      return normalized.tax_year;
    },
    [selectedTaxYear, fetchAll]
  );

  const syncMyLedger = useCallback(async () => {
    if (!supabase) throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');

    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    const accessToken = sessionData?.session?.access_token ?? null;
    if (sessionErr || !accessToken) {
      throw new Error('ไม่พบ Session การเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
    }

    const targetYear = Number(selectedTaxYear) || 2026;
    const response = await fetch('/api/tax/sync-my-ledger', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ year: targetYear }),
    });

    const result = await response.json().catch(() => null);
    if (!response.ok || result?.ok === false) {
      throw new Error(
        result?.error ??
          result?.message ??
          `ไม่สามารถซิงก์ข้อมูลจาก My Ledger ได้ (HTTP ${response.status})`
      );
    }

    await fetchAll();
    return result;
  }, [selectedTaxYear, fetchAll]);

  const toggleExternalDeduction = useCallback(async (rowId, nextEnabled) => {
    if (!supabase) throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
    if (!rowId) return;

    // Optimistic UI update so KPI cards & progress bars recalculate instantly
    setExternalDeductions((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, is_enabled: Boolean(nextEnabled) } : row))
    );

    const { error: updateErr } = await supabase
      .from('external_tax_deductions')
      .update({ is_enabled: Boolean(nextEnabled) })
      .eq('id', rowId);

    if (updateErr) {
      // Rollback on failure
      setExternalDeductions((prev) =>
        prev.map((row) => (row.id === rowId ? { ...row, is_enabled: !nextEnabled } : row))
      );
      throw updateErr;
    }
  }, []);

  const toggleExternalWithholdingTax = useCallback(async (rowId, nextEnabled) => {
    if (!supabase) throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
    if (!rowId) return;

    setExternalWithholdingTax((prev) =>
      prev && prev.id === rowId ? { ...prev, is_enabled: Boolean(nextEnabled) } : prev
    );

    const { error: updateErr } = await supabase
      .from('external_withholding_tax')
      .update({ is_enabled: Boolean(nextEnabled) })
      .eq('id', rowId);

    if (updateErr) {
      setExternalWithholdingTax((prev) =>
        prev && prev.id === rowId ? { ...prev, is_enabled: !nextEnabled } : prev
      );
      throw updateErr;
    }
  }, []);

  const toggleExternalIncome = useCallback(async (rowId, nextEnabled) => {
    if (!supabase) throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
    if (!rowId) return;

    const nowIso = new Date().toISOString();
    setExternalTaxIncomes((prev) =>
      prev.map((row) =>
        row.id === rowId ? { ...row, is_enabled: Boolean(nextEnabled), updated_at: nowIso } : row
      )
    );

    const { error: updateErr } = await supabase
      .from('external_tax_incomes')
      .update({ is_enabled: Boolean(nextEnabled), updated_at: nowIso })
      .eq('id', rowId);

    if (updateErr) {
      setExternalTaxIncomes((prev) =>
        prev.map((row) =>
          row.id === rowId ? { ...row, is_enabled: !nextEnabled } : row
        )
      );
      throw updateErr;
    }
  }, []);

  const lastExternalSyncedAt = [
    ...externalDeductions.map((r) => r?.synced_at),
    ...externalTaxIncomes.map((r) => r?.synced_at),
    externalWithholdingTax?.synced_at,
  ].reduce((latest, ts) => {
    if (!ts) return latest;
    if (!latest) return ts;
    return new Date(ts) > new Date(latest) ? ts : latest;
  }, null);

  return {
    rulesByYear,
    activeRule,
    hasSavedRuleForYear,
    availableYears,
    userProfile,
    hasSavedProfile,
    autoData,
    externalDeductions,
    externalWithholdingTax,
    externalTaxIncomes,
    lastExternalSyncedAt,
    loading,
    error,
    refetch: fetchAll,
    saveUserProfile,
    saveTaxRule,
    syncMyLedger,
    toggleExternalDeduction,
    toggleExternalWithholdingTax,
    toggleExternalIncome,
  };
}
