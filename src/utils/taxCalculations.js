import { toFiniteNumber } from '../lib/formatters';

export const EXTERNAL_TAX_INCOME_CATEGORIES = [
  { key: 'เงินเดือน', label: 'เงินเดือน', isSalary: true },
  { key: 'เงินช่วยเหลือค่าไฟ', label: 'เงินช่วยเหลือค่าไฟ', isSalary: false },
  { key: 'ค่าช่วยเหลือบุตร', label: 'ค่าช่วยเหลือบุตร', isSalary: false },
  { key: 'โบนัสประจำปี', label: 'โบนัสประจำปี', isSalary: false },
];

export const EXTERNAL_TAX_CATEGORIES = [
  {
    key: 'easy_e_receipt',
    label: 'Easy E-Receipt / ช้อปดีมีคืน',
    description: 'นำไปรวมในค่าลดหย่อนตามมาตรการรัฐ (ลดหย่อนอื่นๆ)',
    defaultEnabled: true,
    duplicateRisk: false,
  },
  {
    key: 'donation',
    label: 'เงินบริจาค (1 เท่า)',
    description: 'นำไปรวมกับเงินบริจาคทั่วไป (จำกัดไม่เกิน 10% ตามกฎหมาย)',
    defaultEnabled: true,
    duplicateRisk: false,
  },
  {
    key: 'insurance',
    label: 'เบี้ยประกันชีวิต / สุขภาพ',
    description: 'ปิดเป็นค่าเริ่มต้นเพื่อป้องกันการนับซ้ำกับข้อมูลในแท็บสหกรณ์ & ประกัน',
    defaultEnabled: false,
    duplicateRisk: true,
  },
  {
    key: 'investment_fund',
    label: 'กองทุนลดหย่อนภาษี (RMF / กองทุน)',
    description: 'ปิดเป็นค่าเริ่มต้นเพื่อป้องกันการนับซ้ำกับข้อมูลในแท็บ RMF/LTF & PVD',
    defaultEnabled: false,
    duplicateRisk: true,
  },
  {
    key: 'other',
    label: 'ค่าลดหย่อนอื่นๆ',
    description: 'นำไปรวมในหมวดค่าลดหย่อนอื่นๆ ของปีภาษีนี้',
    defaultEnabled: true,
    duplicateRisk: false,
  },
];

export const DEFAULT_TAX_BRACKETS = [
  { min: 0, max: 150000, rate: 0 },
  { min: 150000, max: 300000, rate: 5 },
  { min: 300000, max: 500000, rate: 10 },
  { min: 500000, max: 750000, rate: 15 },
  { min: 750000, max: 1000000, rate: 20 },
  { min: 1000000, max: 2000000, rate: 25 },
  { min: 2000000, max: 5000000, rate: 30 },
  { min: 5000000, max: null, rate: 35 },
];

export function createDefaultTaxRule(taxYear = 2026) {
  return {
    tax_year: Number(taxYear) || 2026,
    personal_deduction: 60000,
    spouse_deduction: 60000,
    child_deduction: 30000,
    child_second_bonus: 30000,
    parent_deduction: 30000,
    social_security_max: 10500,
    life_insurance_max: 100000,
    health_insurance_max: 25000,
    parent_health_max: 15000,
    retirement_group_max: 500000,
    rmf_income_pct: 30,
    pvd_income_pct: 15,
    annuity_income_pct: 15,
    annuity_max: 200000,
    thai_esg_income_pct: 30,
    thai_esg_max: 300000,
    thai_esgx_ltf_max: 50000,
    home_loan_interest_max: 100000,
    solar_rooftop_max: 200000,
    expense_deduction_pct: 50,
    expense_deduction_max: 100000,
    tax_brackets: DEFAULT_TAX_BRACKETS.map((b) => ({ ...b })),
    note: `เกณฑ์ลดหย่อนภาษีเงินได้บุคคลธรรมดา กรมสรรพากร ปีภาษี ${Number(taxYear) + 543} (${taxYear})`,
  };
}

export function createDefaultUserProfile(taxYear = 2026) {
  return {
    tax_year: Number(taxYear) || 2026,
    annual_salary_thb: 0,
    other_income_thb: 0,
    withholding_tax_paid_thb: 0,
    has_spouse_no_income: false,
    child_count_normal: 0,
    child_count_bonus: 0,
    parent_count: 0,
    social_security_thb: 0,
    pvd_employee_manual_thb: 0,
    annuity_insurance_thb: 0,
    health_insurance_self_thb: 0,
    parent_health_insurance_thb: 0,
    home_loan_interest_thb: 0,
    solar_rooftop_thb: 0,
    donation_general_thb: 0,
    donation_edu_2x_thb: 0,
    other_deductions_thb: 0,
    include_dividend_in_tax: true,
    note: '',
  };
}

function num(val, fallback = 0) {
  const parsed = toFiniteNumber(val);
  return parsed !== null && Number.isFinite(parsed) ? parsed : fallback;
}

export function normalizeTaxBrackets(rawBrackets) {
  const arr = Array.isArray(rawBrackets) ? rawBrackets : DEFAULT_TAX_BRACKETS;
  const cleaned = arr
    .map((b) => ({
      min: Math.max(0, num(b?.min, 0)),
      max: b?.max === null || b?.max === undefined || b?.max === '' ? null : Math.max(0, num(b?.max, 0)),
      rate: Math.max(0, num(b?.rate, 0)),
    }))
    .sort((a, b) => a.min - b.min);
  return cleaned.length > 0 ? cleaned : DEFAULT_TAX_BRACKETS.map((b) => ({ ...b }));
}

export function normalizeTaxRule(row, fallbackYear = 2026) {
  const defaults = createDefaultTaxRule(row?.tax_year ?? fallbackYear);
  if (!row || typeof row !== 'object') return defaults;

  return {
    tax_year: Number(row.tax_year) || defaults.tax_year,
    personal_deduction: num(row.personal_deduction, defaults.personal_deduction),
    spouse_deduction: num(row.spouse_deduction, defaults.spouse_deduction),
    child_deduction: num(row.child_deduction, defaults.child_deduction),
    child_second_bonus: num(row.child_second_bonus, defaults.child_second_bonus),
    parent_deduction: num(row.parent_deduction, defaults.parent_deduction),
    social_security_max: num(row.social_security_max, defaults.social_security_max),
    life_insurance_max: num(row.life_insurance_max, defaults.life_insurance_max),
    health_insurance_max: num(row.health_insurance_max, defaults.health_insurance_max),
    parent_health_max: num(row.parent_health_max, defaults.parent_health_max),
    retirement_group_max: num(row.retirement_group_max, defaults.retirement_group_max),
    rmf_income_pct: num(row.rmf_income_pct, defaults.rmf_income_pct),
    pvd_income_pct: num(row.pvd_income_pct, defaults.pvd_income_pct),
    annuity_income_pct: num(row.annuity_income_pct, defaults.annuity_income_pct),
    annuity_max: num(row.annuity_max, defaults.annuity_max),
    thai_esg_income_pct: num(row.thai_esg_income_pct, defaults.thai_esg_income_pct),
    thai_esg_max: num(row.thai_esg_max, defaults.thai_esg_max),
    thai_esgx_ltf_max: num(row.thai_esgx_ltf_max, defaults.thai_esgx_ltf_max),
    home_loan_interest_max: num(row.home_loan_interest_max, defaults.home_loan_interest_max),
    solar_rooftop_max: num(row.solar_rooftop_max, defaults.solar_rooftop_max),
    expense_deduction_pct: num(row.expense_deduction_pct, defaults.expense_deduction_pct),
    expense_deduction_max: num(row.expense_deduction_max, defaults.expense_deduction_max),
    tax_brackets: normalizeTaxBrackets(row.tax_brackets),
    note: String(row.note ?? ''),
    updated_at: row.updated_at ?? null,
  };
}

export function normalizeUserProfile(row, fallbackYear = 2026) {
  const defaults = createDefaultUserProfile(row?.tax_year ?? fallbackYear);
  if (!row || typeof row !== 'object') return defaults;

  return {
    tax_year: Number(row.tax_year) || defaults.tax_year,
    annual_salary_thb: Math.max(0, num(row.annual_salary_thb, 0)),
    other_income_thb: Math.max(0, num(row.other_income_thb, 0)),
    withholding_tax_paid_thb: Math.max(0, num(row.withholding_tax_paid_thb, 0)),
    has_spouse_no_income: Boolean(row.has_spouse_no_income),
    child_count_normal: Math.max(0, Math.floor(num(row.child_count_normal, 0))),
    child_count_bonus: Math.max(0, Math.floor(num(row.child_count_bonus, 0))),
    parent_count: Math.max(0, Math.floor(num(row.parent_count, 0))),
    social_security_thb: Math.max(0, num(row.social_security_thb, 0)),
    pvd_employee_manual_thb: Math.max(0, num(row.pvd_employee_manual_thb, 0)),
    annuity_insurance_thb: Math.max(0, num(row.annuity_insurance_thb, 0)),
    health_insurance_self_thb: Math.max(0, num(row.health_insurance_self_thb, 0)),
    parent_health_insurance_thb: Math.max(0, num(row.parent_health_insurance_thb, 0)),
    home_loan_interest_thb: Math.max(0, num(row.home_loan_interest_thb, 0)),
    solar_rooftop_thb: Math.max(0, num(row.solar_rooftop_thb, 0)),
    donation_general_thb: Math.max(0, num(row.donation_general_thb, 0)),
    donation_edu_2x_thb: Math.max(0, num(row.donation_edu_2x_thb, 0)),
    other_deductions_thb: Math.max(0, num(row.other_deductions_thb, 0)),
    include_dividend_in_tax:
      row.include_dividend_in_tax === undefined ? true : Boolean(row.include_dividend_in_tax),
    note: String(row.note ?? ''),
    updated_at: row.updated_at ?? null,
  };
}

export function computeProgressiveTax(netTaxableIncome, rawBrackets) {
  const income = Math.max(0, num(netTaxableIncome, 0));
  const brackets = normalizeTaxBrackets(rawBrackets);

  let totalTax = 0;
  let marginalRate = brackets[0]?.rate ?? 0;
  const breakdown = [];

  for (const b of brackets) {
    const upper = b.max === null ? Infinity : b.max;
    const width = upper === Infinity ? Infinity : Math.max(0, upper - b.min);
    let taxableInBracket = 0;

    if (income > b.min) {
      taxableInBracket =
        upper === Infinity ? income - b.min : Math.max(0, Math.min(income, upper) - b.min);
      marginalRate = b.rate;
    }

    const taxInBracket = taxableInBracket * (b.rate / 100);
    totalTax += taxInBracket;

    breakdown.push({
      min: b.min,
      max: b.max,
      rate: b.rate,
      width,
      taxableInBracket,
      taxInBracket,
      isActive: taxableInBracket > 0,
    });
  }

  return {
    totalTax,
    marginalRate,
    breakdown,
  };
}

function summarizeEnabledExternalDeductions(externalDeductions = []) {
  const totals = {
    easy_e_receipt: 0,
    donation: 0,
    insurance: 0,
    investment_fund: 0,
    other: 0,
  };

  for (const row of Array.isArray(externalDeductions) ? externalDeductions : []) {
    if (!row || row.is_enabled !== true) continue;
    const key = String(row.tax_category ?? '').trim().toLowerCase();
    const amt = Math.max(0, num(row.net_amount, 0));
    if (key in totals) {
      totals[key] += amt;
    } else {
      totals.other += amt;
    }
  }

  return {
    externalEasyEReceiptThb: totals.easy_e_receipt,
    externalDonationThb: totals.donation,
    externalInsuranceThb: totals.insurance,
    externalInvestmentFundThb: totals.investment_fund,
    externalOtherThb: totals.other,
    externalTotalEnabledThb:
      totals.easy_e_receipt +
      totals.donation +
      totals.insurance +
      totals.investment_fund +
      totals.other,
  };
}

function summarizeEnabledExternalWithholding(externalWithholdingTax = null) {
  if (!externalWithholdingTax || externalWithholdingTax.is_enabled !== true) {
    return {
      externalGrossIncomeThb: 0,
      externalWhtAmountThb: 0,
    };
  }
  return {
    externalGrossIncomeThb: Math.max(0, num(externalWithholdingTax.gross_income, 0)),
    externalWhtAmountThb: Math.max(0, num(externalWithholdingTax.wht_amount, 0)),
  };
}

function summarizeEnabledExternalIncomes(externalTaxIncomes = []) {
  const list = Array.isArray(externalTaxIncomes) ? externalTaxIncomes : [];
  const hasSyncedExternalIncomes = list.length > 0;
  let enabledGrossIncomeThb = 0;
  let enabledSalaryGrossThb = 0;
  let displayWhtAmountThb = 0;
  let isSalaryCategoryEnabled = false;

  for (const row of list) {
    if (!row) continue;
    const gross = Math.max(0, num(row.gross_income_thb, 0));
    const wht = Math.max(0, num(row.wht_amount_thb, 0));
    if (row.is_enabled === true) {
      enabledGrossIncomeThb += gross;
      displayWhtAmountThb += wht;
      if (String(row.category_name ?? '').trim() === 'เงินเดือน') {
        isSalaryCategoryEnabled = true;
        enabledSalaryGrossThb += gross;
      }
    }
  }

  return {
    hasSyncedExternalIncomes,
    enabledGrossIncomeThb,
    enabledSalaryGrossThb,
    displayWhtAmountThb, // Display-only inspection figure; NEVER added to totalWithholdingPaid
    isSalaryCategoryEnabled,
  };
}

function evaluateScenario({
  rules,
  profile,
  autoData,
  externalTotals,
  externalWhtTotals,
  externalIncomeTotals,
  includeDividend,
}) {
  const annualSalary = Math.max(0, num(profile.annual_salary_thb, 0));
  const otherIncome = Math.max(0, num(profile.other_income_thb, 0));
  const manualBaseIncomeThb = annualSalary + otherIncome;
  const withholdingPaid = Math.max(0, num(profile.withholding_tax_paid_thb, 0));

  // Double-count guard (Gross Income):
  // When 4-category external_tax_incomes is synced for this tax year, stop adding
  // external_withholding_tax.gross_income so salary/bonus are never counted twice.
  const hasSyncedExternalIncomes = Boolean(externalIncomeTotals?.hasSyncedExternalIncomes);
  const externalIncomesGrossThb = Math.max(
    0,
    num(externalIncomeTotals?.enabledGrossIncomeThb, 0)
  );
  const externalWhtGrossRawThb = Math.max(
    0,
    num(externalWhtTotals?.externalGrossIncomeThb, 0)
  );
  const isWhtGrossSuperseded = hasSyncedExternalIncomes;
  const myLedgerGrossIncomeThb = isWhtGrossSuperseded
    ? externalIncomesGrossThb
    : externalWhtGrossRawThb;
  const externalGrossIncomeThb = myLedgerGrossIncomeThb;

  // Double-count guard (WHT):
  // NEVER add external_tax_incomes.wht_amount_thb to prepaid tax credits.
  // Use strictly the single synced source (external_withholding_tax) + manual input.
  const externalWhtAmountThb = Math.max(0, num(externalWhtTotals?.externalWhtAmountThb, 0));
  const totalWithholdingPaid = withholdingPaid + externalWhtAmountThb;
  const hasSalaryDuplicateRisk =
    annualSalary > 0 && Boolean(externalIncomeTotals?.isSalaryCategoryEnabled);

  const autoRmfThb = Math.max(0, num(autoData?.rmfThb, 0));
  const autoThaiEsgThb = Math.max(0, num(autoData?.thaiEsgThb, 0));
  const autoThaiEsgxThb = Math.max(0, num(autoData?.thaiEsgxThb, 0));
  const autoLifeInsThb = Math.max(0, num(autoData?.lifeInsuranceThb, 0));
  const divGrossThb = Math.max(0, num(autoData?.dividendGrossThb, 0));
  const divWhtThb = Math.max(0, num(autoData?.dividendWhtThb, 0));
  const divTaxCreditThb = Math.max(0, num(autoData?.dividendTaxCreditThb, 0));

  const extEasyEReceiptThb = Math.max(0, num(externalTotals?.externalEasyEReceiptThb, 0));
  const extDonationThb = Math.max(0, num(externalTotals?.externalDonationThb, 0));
  const extInsuranceThb = Math.max(0, num(externalTotals?.externalInsuranceThb, 0));
  const extInvestmentFundThb = Math.max(0, num(externalTotals?.externalInvestmentFundThb, 0));
  const extOtherThb = Math.max(0, num(externalTotals?.externalOtherThb, 0));
  const extTotalEnabledThb = Math.max(0, num(externalTotals?.externalTotalEnabledThb, 0));

  const combinedLifeInsThb = autoLifeInsThb + extInsuranceThb;
  const combinedRmfThb = autoRmfThb + extInvestmentFundThb;

  const baseAssessableIncome = manualBaseIncomeThb + myLedgerGrossIncomeThb;
  const dividendTaxableAddition = includeDividend ? divGrossThb + divTaxCreditThb : 0;
  const assessableIncome = baseAssessableIncome + dividendTaxableAddition;

  // Expense deduction applies to 40(1)/(2) employment/other income (not 40(4) dividends)
  const expenseDeduction = Math.min(
    baseAssessableIncome * (rules.expense_deduction_pct / 100),
    rules.expense_deduction_max
  );

  // 1. Personal & Family
  const personal = rules.personal_deduction;
  const spouse = profile.has_spouse_no_income ? rules.spouse_deduction : 0;
  const childNormal = profile.child_count_normal * rules.child_deduction;
  const childBonus =
    profile.child_count_bonus * (rules.child_deduction + rules.child_second_bonus);
  const parent = profile.parent_count * rules.parent_deduction;
  const socialSecurityRaw = Math.max(0, num(profile.social_security_thb, 0));
  const socialSecurityEligible = Math.min(socialSecurityRaw, rules.social_security_max);

  // 2. Life + Self Health Insurance (joint cap = life_insurance_max)
  const healthSelfRaw = Math.max(0, num(profile.health_insurance_self_thb, 0));
  const healthSelfEligible = Math.min(healthSelfRaw, rules.health_insurance_max);
  const lifeAndHealthRaw = combinedLifeInsThb + healthSelfRaw;
  const lifeAndHealthAfterHealthCap = combinedLifeInsThb + healthSelfEligible;
  const lifeAndHealthEligible = Math.min(lifeAndHealthAfterHealthCap, rules.life_insurance_max);

  const parentHealthRaw = Math.max(0, num(profile.parent_health_insurance_thb, 0));
  const parentHealthEligible = Math.min(parentHealthRaw, rules.parent_health_max);

  // 3. Retirement Group (RMF + PVD + Annuity, joint cap = retirement_group_max)
  const pvdRaw = Math.max(0, num(profile.pvd_employee_manual_thb, 0));
  const annuityRaw = Math.max(0, num(profile.annuity_insurance_thb, 0));
  const retirementRawTotal = combinedRmfThb + pvdRaw + annuityRaw;

  const rmfPctCap = assessableIncome * (rules.rmf_income_pct / 100);
  const salaryForPvd =
    annualSalary + Math.max(0, num(externalIncomeTotals?.enabledSalaryGrossThb, 0));
  const pvdBase = salaryForPvd > 0 ? salaryForPvd : assessableIncome;
  const pvdPctCap = pvdBase * (rules.pvd_income_pct / 100);
  const annuityPctCap = assessableIncome * (rules.annuity_income_pct / 100);
  const annuityEffectiveCap = Math.min(annuityPctCap, rules.annuity_max);

  const rmfEligible = assessableIncome > 0 ? Math.min(combinedRmfThb, rmfPctCap) : 0;
  const pvdEligible = pvdBase > 0 ? Math.min(pvdRaw, pvdPctCap) : 0;
  const annuityEligible = assessableIncome > 0 ? Math.min(annuityRaw, annuityEffectiveCap) : 0;
  const retirementEligibleBeforeGroupCap = rmfEligible + pvdEligible + annuityEligible;
  const retirementGroupEligible = Math.min(
    retirementEligibleBeforeGroupCap,
    rules.retirement_group_max
  );

  // 4. Thai ESG / ESGX (separate from Retirement 500,000)
  const thaiEsgPctCap = assessableIncome * (rules.thai_esg_income_pct / 100);
  const thaiEsgEffectiveCap = Math.min(thaiEsgPctCap, rules.thai_esg_max);
  const thaiEsgEligible = assessableIncome > 0 ? Math.min(autoThaiEsgThb, thaiEsgEffectiveCap) : 0;
  const thaiEsgxEligible = Math.min(autoThaiEsgxThb, rules.thai_esgx_ltf_max);
  const thaiEsgTotalRaw = autoThaiEsgThb + autoThaiEsgxThb;
  const thaiEsgTotalEligible = thaiEsgEligible + thaiEsgxEligible;

  // 5. Real estate, stimulus & other deductions (includes enabled Easy E-Receipt & Other from My Ledger)
  const homeLoanRaw = Math.max(0, num(profile.home_loan_interest_thb, 0));
  const homeLoanEligible = Math.min(homeLoanRaw, rules.home_loan_interest_max);

  const solarRaw = Math.max(0, num(profile.solar_rooftop_thb, 0));
  const solarEligible = Math.min(solarRaw, rules.solar_rooftop_max);

  const otherDeductionsEligible =
    Math.max(0, num(profile.other_deductions_thb, 0)) + extEasyEReceiptThb + extOtherThb;

  // Total deductions before donations
  const deductionsBeforeDonation =
    personal +
    spouse +
    childNormal +
    childBonus +
    parent +
    socialSecurityEligible +
    lifeAndHealthEligible +
    parentHealthEligible +
    retirementGroupEligible +
    thaiEsgTotalEligible +
    homeLoanEligible +
    solarEligible +
    otherDeductionsEligible;

  const incomeBeforeDonation = Math.max(
    0,
    assessableIncome - expenseDeduction - deductionsBeforeDonation
  );

  // 6. Donations (each capped at 10% of net income remaining before that donation step)
  const donation2xRaw = Math.max(0, num(profile.donation_edu_2x_thb, 0));
  const donation2xCap = incomeBeforeDonation * 0.1;
  const donation2xEligible = Math.min(donation2xRaw * 2, donation2xCap);

  const incomeAfterDonation2x = Math.max(0, incomeBeforeDonation - donation2xEligible);
  const donation1xRaw = Math.max(0, num(profile.donation_general_thb, 0)) + extDonationThb;
  const donation1xCap = incomeAfterDonation2x * 0.1;
  const donation1xEligible = Math.min(donation1xRaw, donation1xCap);

  const totalDonationEligible = donation2xEligible + donation1xEligible;
  const totalDeductions = deductionsBeforeDonation + totalDonationEligible;

  const netTaxableIncome = Math.max(0, incomeBeforeDonation - totalDonationEligible);

  // Compute progressive tax
  const taxResult = computeProgressiveTax(netTaxableIncome, rules.tax_brackets);

  // Tax without any personal/investment deductions (only standard expense deduction)
  const taxableWithoutDeductions = Math.max(0, assessableIncome - expenseDeduction);
  const taxWithoutDeductionsResult = computeProgressiveTax(
    taxableWithoutDeductions,
    rules.tax_brackets
  );
  const taxSavedThb = Math.max(0, taxWithoutDeductionsResult.totalTax - taxResult.totalTax);

  // Net Tax Payable (+) or Refund (-) on PND 90/91 filing
  const dividendCreditsApplied = includeDividend ? divWhtThb + divTaxCreditThb : 0;
  const totalTaxCredits = totalWithholdingPaid + dividendCreditsApplied;
  const netTaxPayableOrRefund = taxResult.totalTax - totalTaxCredits;

  const effectiveTaxRatePct =
    assessableIncome > 0 ? (taxResult.totalTax / assessableIncome) * 100 : 0;

  return {
    includeDividend,
    manualBaseIncomeThb,
    myLedgerGrossIncomeThb,
    externalIncomesGrossThb,
    hasSyncedExternalIncomes,
    isWhtGrossSuperseded,
    hasSalaryDuplicateRisk,
    baseAssessableIncome,
    externalGrossIncomeThb,
    externalWhtAmountThb,
    totalWithholdingPaid,
    dividendTaxableAddition,
    assessableIncome,
    expenseDeduction,
    personal,
    spouse,
    childNormal,
    childBonus,
    parent,
    socialSecurityRaw,
    socialSecurityEligible,
    autoLifeInsThb,
    externalInsuranceThb: extInsuranceThb,
    combinedLifeInsThb,
    healthSelfRaw,
    healthSelfEligible,
    lifeAndHealthRaw,
    lifeAndHealthEligible,
    overHealthSelfMax: healthSelfRaw > rules.health_insurance_max,
    overLifeHealthMax: lifeAndHealthAfterHealthCap > rules.life_insurance_max,
    parentHealthRaw,
    parentHealthEligible,
    autoRmfThb,
    externalInvestmentFundThb: extInvestmentFundThb,
    combinedRmfThb,
    pvdRaw,
    annuityRaw,
    retirementRawTotal,
    rmfPctCap,
    pvdPctCap,
    annuityEffectiveCap,
    rmfEligible,
    pvdEligible,
    annuityEligible,
    retirementGroupEligible,
    overRmfPct: assessableIncome > 0 && combinedRmfThb > rmfPctCap + 0.01,
    overPvdPct: pvdBase > 0 && pvdRaw > pvdPctCap + 0.01,
    overAnnuityCap: assessableIncome > 0 && annuityRaw > annuityEffectiveCap + 0.01,
    overRetirementGroupMax: retirementRawTotal > rules.retirement_group_max + 0.01,
    autoThaiEsgThb,
    autoThaiEsgxThb,
    thaiEsgTotalRaw,
    thaiEsgEffectiveCap,
    thaiEsgEligible,
    thaiEsgxEligible,
    thaiEsgTotalEligible,
    overThaiEsgCap: assessableIncome > 0 && autoThaiEsgThb > thaiEsgEffectiveCap + 0.01,
    homeLoanRaw,
    homeLoanEligible,
    solarRaw,
    solarEligible,
    externalEasyEReceiptThb: extEasyEReceiptThb,
    externalDonationThb: extDonationThb,
    externalOtherThb: extOtherThb,
    externalTotalEnabledThb: extTotalEnabledThb,
    otherDeductionsEligible,
    donation2xRaw,
    donation2xCap,
    donation2xEligible,
    donation1xRaw,
    donation1xCap,
    donation1xEligible,
    totalDonationEligible,
    deductionsBeforeDonation,
    totalDeductions,
    incomeBeforeDonation,
    netTaxableIncome,
    computedTax: taxResult.totalTax,
    marginalRate: taxResult.marginalRate,
    effectiveTaxRatePct,
    bracketBreakdown: taxResult.breakdown,
    taxWithoutDeductions: taxWithoutDeductionsResult.totalTax,
    taxSavedThb,
    withholdingPaid,
    divGrossThb,
    divWhtThb,
    divTaxCreditThb,
    dividendCreditsApplied,
    totalTaxCredits,
    netTaxPayableOrRefund, // > 0 = จ่ายเพิ่ม, < 0 = ขอคืนภาษี
  };
}

export function calculateThaiPersonalTax({
  rules,
  profile,
  autoData,
  externalDeductions = [],
  externalWithholdingTax = null,
  externalTaxIncomes = [],
}) {
  const safeRules = normalizeTaxRule(rules, profile?.tax_year ?? 2026);
  const safeProfile = normalizeUserProfile(profile, safeRules.tax_year);
  const externalTotals = summarizeEnabledExternalDeductions(externalDeductions);
  const externalWhtTotals = summarizeEnabledExternalWithholding(externalWithholdingTax);
  const externalIncomeTotals = summarizeEnabledExternalIncomes(externalTaxIncomes);

  const withoutDiv = evaluateScenario({
    rules: safeRules,
    profile: safeProfile,
    autoData,
    externalTotals,
    externalWhtTotals,
    externalIncomeTotals,
    includeDividend: false,
  });

  const withDiv = evaluateScenario({
    rules: safeRules,
    profile: safeProfile,
    autoData,
    externalTotals,
    externalWhtTotals,
    externalIncomeTotals,
    includeDividend: true,
  });

  const active = safeProfile.include_dividend_in_tax ? withDiv : withoutDiv;

  // Positive = including dividend results in lower tax payable / bigger refund
  const dividendInclusionAdvantageThb =
    withoutDiv.netTaxPayableOrRefund - withDiv.netTaxPayableOrRefund;

  return {
    rules: safeRules,
    profile: safeProfile,
    externalTotals,
    externalWhtTotals,
    externalIncomeTotals,
    active,
    withDiv,
    withoutDiv,
    dividendInclusionAdvantageThb,
    isIncludingDividendBetter: dividendInclusionAdvantageThb > 0.005,
  };
}
