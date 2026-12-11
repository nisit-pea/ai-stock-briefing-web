import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { toFiniteNumber } from '../lib/formatters';
import {
  createDefaultTaxRule,
  createDefaultUserProfile,
  normalizeTaxRule,
  normalizeUserProfile,
} from '../utils/taxCalculations';

const ADD_TX_TYPES = new Set(['BUY', 'SWITCH_IN']);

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

      const [rulesRes, profileRes, otherTxRes, insPayRes, stockDivRes] = await Promise.all([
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
      ]);

      if (rulesRes.error) throw rulesRes.error;
      if (profileRes.error) throw profileRes.error;
      if (otherTxRes.error) throw otherTxRes.error;
      if (insPayRes.error) throw insPayRes.error;
      if (stockDivRes.error) throw stockDivRes.error;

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

  return {
    rulesByYear,
    activeRule,
    hasSavedRuleForYear,
    availableYears,
    userProfile,
    hasSavedProfile,
    autoData,
    loading,
    error,
    refetch: fetchAll,
    saveUserProfile,
    saveTaxRule,
  };
}
