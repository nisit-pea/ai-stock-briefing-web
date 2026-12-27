import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Building,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  Coins,
  HeartPulse,
  Home,
  Info,
  Landmark,
  Loader2,
  Percent,
  PiggyBank,
  ReceiptText,
  RefreshCw,
  Save,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useTaxDeduction } from '../../hooks/useTaxDeduction';
import { formatDateTimeTH, formatNumber } from '../../lib/formatters';
import { formatThbAmount } from '../../utils/portfolioCalculations';
import {
  calculateThaiPersonalTax,
  createDefaultUserProfile,
  EXTERNAL_TAX_CATEGORIES,
  EXTERNAL_TAX_INCOME_CATEGORIES,
} from '../../utils/taxCalculations';
import { TaxRulesModal } from './TaxRulesModal';

const EXTERNAL_CATEGORY_META_MAP = new Map(
  EXTERNAL_TAX_CATEGORIES.map((item) => [item.key, item])
);

const THAI_SHORT_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

function parseNumInput(raw) {
  if (raw === null || raw === undefined) return 0;
  const cleaned = String(raw).replace(/,/g, '').trim();
  if (cleaned === '') return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function profileToDraft(profile) {
  return {
    tax_year: profile.tax_year,
    annual_salary_thb: String(profile.annual_salary_thb ?? 0),
    other_income_thb: String(profile.other_income_thb ?? 0),
    withholding_tax_paid_thb: String(profile.withholding_tax_paid_thb ?? 0),
    has_spouse_no_income: Boolean(profile.has_spouse_no_income),
    child_count_normal: String(profile.child_count_normal ?? 0),
    child_count_bonus: String(profile.child_count_bonus ?? 0),
    parent_count: String(profile.parent_count ?? 0),
    social_security_thb: String(profile.social_security_thb ?? 0),
    pvd_employee_manual_thb: String(profile.pvd_employee_manual_thb ?? 0),
    annuity_insurance_thb: String(profile.annuity_insurance_thb ?? 0),
    health_insurance_self_thb: String(profile.health_insurance_self_thb ?? 0),
    parent_health_insurance_thb: String(profile.parent_health_insurance_thb ?? 0),
    home_loan_interest_thb: String(profile.home_loan_interest_thb ?? 0),
    solar_rooftop_thb: String(profile.solar_rooftop_thb ?? 0),
    donation_general_thb: String(profile.donation_general_thb ?? 0),
    donation_edu_2x_thb: String(profile.donation_edu_2x_thb ?? 0),
    other_deductions_thb: String(profile.other_deductions_thb ?? 0),
    include_dividend_in_tax: Boolean(profile.include_dividend_in_tax),
    note: String(profile.note ?? ''),
  };
}

function draftToNumericProfile(draft, taxYear) {
  return {
    tax_year: Number(taxYear) || 2026,
    annual_salary_thb: parseNumInput(draft.annual_salary_thb),
    other_income_thb: parseNumInput(draft.other_income_thb),
    withholding_tax_paid_thb: parseNumInput(draft.withholding_tax_paid_thb),
    has_spouse_no_income: Boolean(draft.has_spouse_no_income),
    child_count_normal: Math.floor(parseNumInput(draft.child_count_normal)),
    child_count_bonus: Math.floor(parseNumInput(draft.child_count_bonus)),
    parent_count: Math.floor(parseNumInput(draft.parent_count)),
    social_security_thb: parseNumInput(draft.social_security_thb),
    pvd_employee_manual_thb: parseNumInput(draft.pvd_employee_manual_thb),
    annuity_insurance_thb: parseNumInput(draft.annuity_insurance_thb),
    health_insurance_self_thb: parseNumInput(draft.health_insurance_self_thb),
    parent_health_insurance_thb: parseNumInput(draft.parent_health_insurance_thb),
    home_loan_interest_thb: parseNumInput(draft.home_loan_interest_thb),
    solar_rooftop_thb: parseNumInput(draft.solar_rooftop_thb),
    donation_general_thb: parseNumInput(draft.donation_general_thb),
    donation_edu_2x_thb: parseNumInput(draft.donation_edu_2x_thb),
    other_deductions_thb: parseNumInput(draft.other_deductions_thb),
    include_dividend_in_tax: Boolean(draft.include_dividend_in_tax),
    note: String(draft.note ?? ''),
  };
}

function DeductionProgressCard({
  icon: Icon,
  iconBgClass,
  title,
  subtitle,
  usedValue,
  eligibleValue,
  maxCap,
  barColorClass = 'bg-[var(--brand-primary)]',
  breakdownItems = [],
  warnings = [],
}) {
  const safeCap = maxCap > 0 ? maxCap : 1;
  const pctRaw = (usedValue / safeCap) * 100;
  const pctBar = Math.min(100, Math.max(0, pctRaw));
  const isOver = usedValue > maxCap + 0.01;
  const isNearCap = !isOver && pctRaw >= 85 && pctRaw < 100;
  const remaining = Math.max(0, maxCap - eligibleValue);

  const resolvedBarClass = isOver
    ? 'bg-[var(--color-critical)]'
    : isNearCap
      ? 'bg-[var(--color-warning)]'
      : barColorClass;

  return (
    <div className="card-executive flex flex-col justify-between p-4 sm:p-5">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${iconBgClass}`}
            >
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">{title}</h3>
              {subtitle && (
                <p className="text-[11px] text-[var(--text-muted)]">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="text-right tabular-nums">
            <div className="text-sm font-bold text-[var(--text-primary)]">
              {formatThbAmount(eligibleValue)}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              เพดาน {formatThbAmount(maxCap)}
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-4">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-soft)]">
            <div
              className={`h-full rounded-full transition-all duration-300 ${resolvedBarClass}`}
              style={{ width: `${pctBar}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] tabular-nums">
            <span className="font-semibold text-[var(--text-secondary)]">
              ใช้สิทธิ์แล้ว {formatNumber(Math.min(pctRaw, 999), 1)}%
            </span>
            <span
              className={
                isOver
                  ? 'font-semibold text-[var(--color-critical)]'
                  : isNearCap
                    ? 'font-semibold text-[var(--color-attention)] dark:text-[var(--color-warning)]'
                    : 'text-[var(--text-muted)]'
              }
            >
              {isOver
                ? `เกินเพดาน ${formatThbAmount(usedValue - maxCap)}`
                : `เหลือสิทธิ์ ${formatThbAmount(remaining)}`}
            </span>
          </div>
        </div>

        {/* Breakdown Pills */}
        {breakdownItems.length > 0 && (
          <div className="mt-3.5 space-y-1.5 border-t border-[var(--border-hairline)] pt-3 text-xs">
            {breakdownItems.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-2 tabular-nums"
              >
                <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <span>{item.label}</span>
                  {item.auto && (
                    <span className="rounded-full bg-[var(--brand-tint)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand-primary)]">
                      อัตโนมัติ
                    </span>
                  )}
                </span>
                <span className="font-semibold text-[var(--text-primary)]">
                  {formatThbAmount(item.value)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Warnings */}
      {warnings.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {warnings.map((w, idx) => (
            <div
              key={idx}
              className="flex items-start gap-1.5 rounded-2xl border border-[color-mix(in_srgb,var(--color-warning)_40%,transparent)] bg-[color-mix(in_srgb,var(--color-warning)_12%,transparent)] px-3 py-2 text-[11px] font-medium text-[var(--color-attention)] dark:text-[var(--color-warning)]"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function TaxDeductionDashboard() {
  const defaultYear = 2026;
  const [selectedTaxYear, setSelectedTaxYear] = useState(defaultYear);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [syncingMyLedger, setSyncingMyLedger] = useState(false);
  const [togglingIds, setTogglingIds] = useState({});
  const [togglingIncomeIds, setTogglingIncomeIds] = useState({});
  const [expandedIncomeCategories, setExpandedIncomeCategories] = useState({});
  const [togglingWht, setTogglingWht] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const [actionError, setActionError] = useState(null);

  const {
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
    refetch,
    saveUserProfile,
    saveTaxRule,
    syncMyLedger,
    toggleExternalDeduction,
    toggleExternalWithholdingTax,
    toggleExternalIncome,
  } = useTaxDeduction(selectedTaxYear);

  const [draft, setDraft] = useState(() =>
    profileToDraft(createDefaultUserProfile(defaultYear))
  );

  // Sync form draft whenever fetched profile or selectedTaxYear changes
  useEffect(() => {
    setDraft(profileToDraft(userProfile));
    setIsDirty(false);
  }, [userProfile, selectedTaxYear]);

  useEffect(() => {
    if (!toastMsg) return undefined;
    const timer = setTimeout(() => setToastMsg(null), 4500);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  const yearOptions = useMemo(() => {
    const set = new Set([2027, 2026, 2025, ...availableYears]);
    return Array.from(set).sort((a, b) => b - a);
  }, [availableYears]);

  const numericDraftProfile = useMemo(
    () => draftToNumericProfile(draft, selectedTaxYear),
    [draft, selectedTaxYear]
  );

  const taxCalc = useMemo(
    () =>
      calculateThaiPersonalTax({
        rules: activeRule,
        profile: numericDraftProfile,
        autoData,
        externalDeductions,
        externalWithholdingTax,
        externalTaxIncomes,
      }),
    [
      activeRule,
      numericDraftProfile,
      autoData,
      externalDeductions,
      externalWithholdingTax,
      externalTaxIncomes,
    ]
  );

  const incomeRowsByCategory = useMemo(() => {
    const map = new Map();
    for (const row of externalTaxIncomes) {
      if (row?.category_name) {
        map.set(row.category_name, row);
      }
    }
    return EXTERNAL_TAX_INCOME_CATEGORIES.map((meta) => ({
      meta,
      row: map.get(meta.key) ?? null,
    }));
  }, [externalTaxIncomes]);

  const { active, rules, withDiv, withoutDiv, dividendInclusionAdvantageThb } = taxCalc;

  const updateDraft = (patch) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setIsDirty(true);
  };

  const handleSaveProfile = async (e) => {
    e?.preventDefault?.();
    if (savingProfile) return;
    setActionError(null);
    setSavingProfile(true);
    try {
      await saveUserProfile(numericDraftProfile);
      setIsDirty(false);
      setToastMsg(
        `บันทึกข้อมูลภาษีปี ${selectedTaxYear + 543} (${selectedTaxYear}) ลง Supabase เรียบร้อยแล้ว`
      );
    } catch (err) {
      setActionError(err?.message ?? 'ไม่สามารถบันทึกข้อมูลภาษีได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveRule = async (rulePayload) => {
    const savedYear = await saveTaxRule(rulePayload);
    setSelectedTaxYear(savedYear);
    setToastMsg(
      `บันทึกกฎเกณฑ์กรมสรรพากรปีภาษี ${savedYear + 543} (${savedYear}) เรียบร้อยแล้ว`
    );
  };

  const handleSyncMyLedger = async () => {
    if (syncingMyLedger) return;
    setActionError(null);
    setSyncingMyLedger(true);
    try {
      const result = await syncMyLedger();
      const dedCount = result?.synced_count ?? 0;
      const incCount = result?.tax_incomes_count ?? 0;
      const hasWht = Boolean(result?.withholding_tax);
      setToastMsg(
        `ซิงก์ข้อมูลจาก My Ledger ปี ${selectedTaxYear + 543} สำเร็จ (เงินได้ ${incCount} หมวด${hasWht ? ' + ภาษีหัก ณ ที่จ่าย' : ''}${dedCount > 0 ? ` + ลดหย่อน ${dedCount} หมวด` : ''})`
      );
    } catch (err) {
      setActionError(err?.message ?? 'ไม่สามารถซิงก์ข้อมูลจาก My Ledger ได้');
    } finally {
      setSyncingMyLedger(false);
    }
  };

  const handleToggleExternalIncome = async (row) => {
    if (!row?.id || togglingIncomeIds[row.id]) return;
    setActionError(null);
    const nextEnabled = !row.is_enabled;
    setTogglingIncomeIds((prev) => ({ ...prev, [row.id]: true }));
    try {
      await toggleExternalIncome(row.id, nextEnabled);
    } catch (err) {
      setActionError(err?.message ?? 'ไม่สามารถบันทึกสถานะเปิด/ปิดหมวดเงินได้ได้');
    } finally {
      setTogglingIncomeIds((prev) => {
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
    }
  };

  const toggleExpandIncomeMonth = (categoryKey) => {
    setExpandedIncomeCategories((prev) => ({
      ...prev,
      [categoryKey]: !prev[categoryKey],
    }));
  };

  const handleToggleExternalCategory = async (row) => {
    if (!row?.id || togglingIds[row.id]) return;
    setActionError(null);
    const nextEnabled = !row.is_enabled;
    setTogglingIds((prev) => ({ ...prev, [row.id]: true }));
    try {
      await toggleExternalDeduction(row.id, nextEnabled);
    } catch (err) {
      setActionError(err?.message ?? 'ไม่สามารถบันทึกสถานะเปิด/ปิดหมวดลดหย่อนได้');
    } finally {
      setTogglingIds((prev) => {
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
    }
  };

  const handleToggleExternalWithholding = async () => {
    if (!externalWithholdingTax?.id || togglingWht) return;
    setActionError(null);
    setTogglingWht(true);
    try {
      await toggleExternalWithholdingTax(
        externalWithholdingTax.id,
        !externalWithholdingTax.is_enabled
      );
    } catch (err) {
      setActionError(err?.message ?? 'ไม่สามารถบันทึกสถานะเปิด/ปิดรายได้หัก ณ ที่จ่ายได้');
    } finally {
      setTogglingWht(false);
    }
  };

  // Retirement warnings
  const retirementWarnings = [];
  if (active.assessableIncome <= 0 && active.retirementRawTotal > 0) {
    retirementWarnings.push(
      'กรุณากรอกรายได้ทั้งปีเพื่อคำนวณเพดานตามสัดส่วน % รายได้ (RMF / PVD / ประกันบำนาญ)'
    );
  }
  if (active.overRmfPct) {
    retirementWarnings.push(
      `ยอด RMF (${formatThbAmount(active.autoRmfThb)}) เกิน ${rules.rmf_income_pct}% ของรายได้ (${formatThbAmount(active.rmfPctCap)})`
    );
  }
  if (active.overPvdPct) {
    retirementWarnings.push(
      `ยอด PVD ลูกจ้าง (${formatThbAmount(active.pvdRaw)}) เกิน ${rules.pvd_income_pct}% ของเงินเดือน (${formatThbAmount(active.pvdPctCap)})`
    );
  }
  if (active.overAnnuityCap) {
    retirementWarnings.push(
      `ประกันบำนาญ (${formatThbAmount(active.annuityRaw)}) เกินเพดาน ${rules.annuity_income_pct}% / สูงสุด ${formatThbAmount(rules.annuity_max)} (${formatThbAmount(active.annuityEffectiveCap)})`
    );
  }
  if (active.overRetirementGroupMax) {
    retirementWarnings.push(
      `ยอดรวมกลุ่มเกษียณเกินเพดานสูงสุด ${formatThbAmount(rules.retirement_group_max)} ใช้ลดหย่อนได้สูงสุด ${formatThbAmount(active.retirementGroupEligible)}`
    );
  }

  // Thai ESG warnings
  const thaiEsgWarnings = [];
  if (active.assessableIncome <= 0 && active.autoThaiEsgThb > 0) {
    thaiEsgWarnings.push('กรุณากรอกรายได้ทั้งปีเพื่อคำนวณเพดาน Thai ESG ตามสัดส่วน % รายได้');
  }
  if (active.overThaiEsgCap) {
    thaiEsgWarnings.push(
      `ยอด Thai ESG เกินเพดาน ${rules.thai_esg_income_pct}% ของรายได้ / สูงสุด ${formatThbAmount(rules.thai_esg_max)} (${formatThbAmount(active.thaiEsgEffectiveCap)})`
    );
  }

  // Life + Health warnings
  const lifeHealthWarnings = [];
  if (active.overHealthSelfMax) {
    lifeHealthWarnings.push(
      `ประกันสุขภาพตนเอง (${formatThbAmount(active.healthSelfRaw)}) เกินเพดาน ${formatThbAmount(rules.health_insurance_max)} (นับสูงสุด ${formatThbAmount(rules.health_insurance_max)})`
    );
  }
  if (active.overLifeHealthMax) {
    lifeHealthWarnings.push(
      `รวมประกันชีวิต + สุขภาพตนเองเกินเพดาน ${formatThbAmount(rules.life_insurance_max)}`
    );
  }

  const isRefund = active.netTaxPayableOrRefund < -0.005;
  const isPayMore = active.netTaxPayableOrRefund > 0.005;

  return (
    <div className="space-y-6">
      {/* Page Header & Top Controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              <Calculator className="h-4.5 w-4.5" />
            </span>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] md:text-[28px]">
              วางแผนลดหย่อนภาษี (Tax Deduction Tracker)
            </h2>
            {!hasSavedRuleForYear && !loading && (
              <span className="rounded-full border border-[color-mix(in_srgb,var(--color-warning)_40%,transparent)] bg-[color-mix(in_srgb,var(--color-warning)_14%,transparent)] px-3 py-0.5 text-[11px] font-semibold text-[var(--color-attention)] dark:text-[var(--color-warning)]">
                ใช้กฎเริ่มต้น (ยังไม่บันทึกปี {selectedTaxYear})
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)] md:text-sm">
            สรุปสิทธิลดหย่อน ภ.ง.ด. 90/91 ดึงยอด RMF, Thai ESG, ประกันชีวิต และเครดิตภาษีปันผลอัตโนมัติจาก Supabase
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Tax Year Selector (Capsule Pill) */}
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-4 py-1.5">
            <label
              htmlFor="tax-year-select"
              className="text-xs font-semibold text-[var(--text-muted)]"
            >
              ปีภาษี:
            </label>
            <select
              id="tax-year-select"
              value={selectedTaxYear}
              onChange={(e) => setSelectedTaxYear(Number(e.target.value))}
              className="cursor-pointer bg-transparent text-xs font-bold text-[var(--text-primary)] tabular-nums focus:outline-none md:text-sm"
            >
              {yearOptions.map((yr) => (
                <option
                  key={yr}
                  value={yr}
                  className="bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                >
                  {yr + 543} ({yr})
                </option>
              ))}
            </select>
          </div>

          {/* Refresh */}
          <button
            type="button"
            disabled={loading}
            onClick={refetch}
            className="btn-pill-outline text-xs md:text-sm"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[var(--brand-primary)] ${loading ? 'animate-spin' : ''}`}
            />
            <span>รีเฟรช</span>
          </button>

          {/* Tax Rules Settings Modal Trigger */}
          <button
            type="button"
            onClick={() => setShowRulesModal(true)}
            className="btn-pill-ink text-xs md:text-sm"
          >
            <Settings2 className="h-4 w-4" />
            <span>ตั้งค่ากฎสรรพากร</span>
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
      {toastMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--color-success)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-success)_10%,transparent)] px-4 py-3 text-xs font-semibold text-[var(--color-success)] md:text-sm"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {toastMsg}
          </span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="cursor-pointer rounded-full p-1 transition-colors hover:bg-[color-mix(in_srgb,var(--color-success)_16%,transparent)]"
            aria-label="ปิดการแจ้งเตือน"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {(error || actionError) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--color-critical)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-critical)_10%,transparent)] px-4 py-3 text-xs text-[var(--color-critical)] md:text-sm"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {actionError || error}
          </span>
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              refetch();
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--color-critical)_40%,transparent)] bg-[var(--bg-card)] px-3.5 py-1 text-xs font-semibold text-[var(--color-critical)] transition-colors hover:bg-[color-mix(in_srgb,var(--color-critical)_12%,transparent)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>ลองใหม่</span>
          </button>
        </div>
      )}

      {/* 4 Executive KPI Cards */}
      <section
        aria-label="สรุปตัวเลขภาษีหลัก"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {/* KPI 1: Net Taxable Income */}
        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)] md:text-sm">
              เงินได้สุทธิประเมิน
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums md:text-3xl">
            {formatThbAmount(active.netTaxableIncome)}
          </p>
          <div className="mt-2 space-y-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
            <div>เงินได้พึงประเมิน: {formatThbAmount(active.assessableIncome)}</div>
            {(active.myLedgerGrossIncomeThb > 0 || active.manualBaseIncomeThb > 0) && (
              <div>
                My Ledger {formatThbAmount(active.myLedgerGrossIncomeThb)} + กรอกเอง{' '}
                {formatThbAmount(active.manualBaseIncomeThb)}
              </div>
            )}
            <div>หักค่าใช้จ่าย + ลดหย่อน: {formatThbAmount(active.expenseDeduction + active.totalDeductions)}</div>
          </div>
        </div>

        {/* KPI 2: Marginal Tax Rate */}
        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)] md:text-sm">
              ฐานภาษีสูงสุด (Marginal Rate)
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              <Percent className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-bold tracking-tight text-[var(--brand-primary)] tabular-nums md:text-3xl">
            {formatNumber(active.marginalRate, 0)}%
          </p>
          <div className="mt-2 space-y-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
            <div>ภาษีที่คำนวณได้: {formatThbAmount(active.computedTax)}</div>
            <div>Effective Rate: {formatNumber(active.effectiveTaxRatePct, 2)}%</div>
          </div>
        </div>

        {/* KPI 3: Tax Saved */}
        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)] md:text-sm">
              ภาษีที่ประหยัดได้จากลดหย่อน
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--color-success)_12%,transparent)] text-[var(--color-success)]">
              <PiggyBank className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-bold tracking-tight text-[var(--color-success)] tabular-nums md:text-3xl">
            {formatThbAmount(active.taxSavedThb)}
          </p>
          <div className="mt-2 space-y-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
            <div>ค่าลดหย่อนรวมที่ใช้สิทธิ์: {formatThbAmount(active.totalDeductions)}</div>
            <div>ภาษีก่อนหักลดหย่อน: {formatThbAmount(active.taxWithoutDeductions)}</div>
          </div>
        </div>

        {/* KPI 4: Net Payable / Refund */}
        <div className="card-executive flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)] md:text-sm">
              ประมาณการจ่ายเพิ่ม / ขอคืน
            </span>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                isRefund
                  ? 'border-[color-mix(in_srgb,var(--color-success)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-success)_12%,transparent)] text-[var(--color-success)]'
                  : isPayMore
                    ? 'border-[color-mix(in_srgb,var(--color-critical)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-critical)_12%,transparent)] text-[var(--color-critical)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-secondary)]'
              }`}
            >
              {isRefund ? 'ขอคืนภาษี' : isPayMore ? 'จ่ายเพิ่ม' : 'พอดี / 0'}
            </span>
          </div>
          <p
            className={`mt-3 font-display text-2xl font-bold tracking-tight tabular-nums md:text-3xl ${
              isRefund
                ? 'text-[var(--color-success)]'
                : isPayMore
                  ? 'text-[var(--color-critical)]'
                  : 'text-[var(--text-primary)]'
            }`}
          >
            {isRefund
              ? `+${formatThbAmount(Math.abs(active.netTaxPayableOrRefund))}`
              : formatThbAmount(Math.max(0, active.netTaxPayableOrRefund))}
          </p>
          <div className="mt-2 space-y-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
            <div>
              หัก ณ ที่จ่ายรวม: {formatThbAmount(active.totalWithholdingPaid)}
              {active.externalWhtAmountThb > 0
                ? ` (My Ledger ${formatThbAmount(active.externalWhtAmountThb)})`
                : ''}
            </div>
            <div>
              {active.includeDividend
                ? `รวมเครดิต+WHT ปันผล: ${formatThbAmount(active.dividendCreditsApplied)}`
                : 'ไม่นำเงินปันผลมารวม (Final Tax)'}
            </div>
          </div>
        </div>
      </section>

      {/* External Annual Incomes from My Ledger (4 Categories — Gross) + 1-Click Unified Sync */}
      <section
        aria-label="เงินได้รายปีจาก My Ledger (4 หมวด)"
        className="card-executive overflow-hidden"
      >
        <div className="flex flex-col gap-3 border-b border-[var(--border-hairline)] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              <Wallet className="h-4.5 w-4.5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)] md:text-base">
                  เงินได้รายปีจาก My Ledger (4 หมวด)
                </h3>
                <span className="rounded-full bg-[var(--bg-surface-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
                  ปีภาษี {selectedTaxYear + 543}
                </span>
                {active.externalIncomesGrossThb > 0 && (
                  <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-primary)_35%,transparent)] bg-[var(--brand-tint)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--brand-primary)] tabular-nums">
                    รวมเข้าฐานภาษี {formatThbAmount(active.externalIncomesGrossThb)}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                ซิงก์เงินได้ก่อนหักภาษี (Gross) 4 หมวด พร้อมภาษีหัก ณ ที่จ่าย และค่าลดหย่อนในคลิกเดียว — ยอด WHT ในกล่องนี้ใช้แสดงตรวจสอบรายเดือนเท่านั้น (ไม่บวกซ้ำ)
                {lastExternalSyncedAt && (
                  <span className="ml-1.5 font-medium text-[var(--text-secondary)] tabular-nums">
                    • ซิงก์ล่าสุด {formatDateTimeTH(lastExternalSyncedAt)} น.
                  </span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={syncingMyLedger}
            onClick={handleSyncMyLedger}
            className="btn-pill-cobalt shrink-0 text-xs md:text-sm"
          >
            {syncingMyLedger ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>กำลังซิงก์จาก My Ledger...</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5" />
                <span>ซิงก์รายได้ &amp; หัก ณ ที่จ่ายจาก My Ledger</span>
              </>
            )}
          </button>
        </div>

        {/* Income Source Summary Strip: My Ledger vs Manual */}
        <div className="grid grid-cols-1 gap-2.5 border-b border-[var(--border-hairline)] bg-[var(--bg-surface-soft)]/70 px-4 py-3 sm:grid-cols-3 sm:px-5 tabular-nums">
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">
              จาก My Ledger (หมวดที่เปิด)
            </div>
            <div className="mt-0.5 font-display text-sm font-bold text-[var(--brand-primary)] md:text-base">
              {formatThbAmount(active.myLedgerGrossIncomeThb)}
            </div>
          </div>
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">
              กรอกเอง (เงินเดือน + รายได้อื่น)
            </div>
            <div className="mt-0.5 font-display text-sm font-bold text-[var(--text-primary)] md:text-base">
              {formatThbAmount(active.manualBaseIncomeThb)}
            </div>
          </div>
          <div className="rounded-2xl border border-[color-mix(in_srgb,var(--brand-primary)_28%,transparent)] bg-[var(--brand-tint)] px-3.5 py-2.5">
            <div className="text-[11px] font-semibold text-[var(--brand-primary)]">
              ฐานเงินได้ประเมินรวม (ก่อนปันผล)
            </div>
            <div className="mt-0.5 font-display text-sm font-bold text-[var(--text-primary)] md:text-base">
              {formatThbAmount(active.baseAssessableIncome)}
            </div>
          </div>
        </div>

        {/* Duplicate Salary Warning */}
        {active.hasSalaryDuplicateRisk && (
          <div
            role="status"
            className="flex items-start gap-2.5 border-b border-[color-mix(in_srgb,var(--color-warning)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-warning)_12%,transparent)] px-4 py-3 text-xs font-medium text-[var(--color-attention)] dark:text-[var(--color-warning)] sm:px-5"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              ตรวจพบว่าคุณกรอก <strong>เงินเดือน + โบนัสรวมทั้งปี</strong> ด้วยมือไว้ (
              <span className="tabular-nums">
                {formatThbAmount(numericDraftProfile.annual_salary_thb)}
              </span>
              ) และเปิดสวิตช์หมวด <strong>เงินเดือน</strong> จาก My Ledger พร้อมกัน —
              หากเป็นยอดเดียวกัน กรุณาปรับช่องกรอกมือเป็น 0 หรือปิดสวิตช์หมวดเงินเดือนเพื่อป้องกันการนับรายได้ซ้ำ
            </span>
          </div>
        )}

        {externalTaxIncomes.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-[var(--text-muted)] md:text-sm sm:px-5">
            ยังไม่มีข้อมูลเงินได้ 4 หมวดจาก My Ledger สำหรับปีภาษี {selectedTaxYear + 543} ({selectedTaxYear}) — กดปุ่ม{' '}
            <strong className="font-semibold text-[var(--text-primary)]">
              &quot;ซิงก์รายได้ &amp; หัก ณ ที่จ่ายจาก My Ledger&quot;
            </strong>{' '}
            ด้านบนเพื่อดึงข้อมูลอัตโนมัติ
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {incomeRowsByCategory.map(({ meta, row }) => {
              const isEnabled = Boolean(row?.is_enabled);
              const grossVal = row?.gross_income_thb ?? 0;
              const whtVal = row?.wht_amount_thb ?? 0;
              const countVal = row?.item_count ?? 0;
              const monthlyList = row?.monthly_breakdown ?? [];
              const monthlyByNum = new Map(monthlyList.map((m) => [m.month, m]));
              const isExpanded = Boolean(expandedIncomeCategories[meta.key]);
              const isBusy = Boolean(row?.id && togglingIncomeIds[row.id]);

              return (
                <div
                  key={meta.key}
                  className={`transition-colors ${
                    isEnabled ? 'bg-[var(--bg-card)]' : 'bg-[var(--bg-surface-soft)]/80'
                  }`}
                >
                  <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                    <div className={`min-w-0 flex-1 ${isEnabled ? '' : 'opacity-75'}`}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[var(--text-primary)] md:text-sm">
                          {meta.label}
                        </span>
                        <span className="rounded-full bg-[var(--bg-surface-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
                          {formatNumber(countVal, 0)} รายการ
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                            isEnabled
                              ? 'bg-[var(--brand-tint)] text-[var(--brand-primary)]'
                              : 'bg-[var(--bg-surface-soft)] text-[var(--text-muted)]'
                          }`}
                        >
                          {isEnabled ? 'รวมในฐานภาษีแล้ว' : 'ปิดไว้'}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
                        {whtVal > 0 && (
                          <span className="tabular-nums">
                            WHT อ้างอิง {formatThbAmount(whtVal)} (ไม่บวกซ้ำ)
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleExpandIncomeMonth(meta.key)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full text-[11px] font-semibold text-[var(--brand-primary)] transition-opacity hover:opacity-80"
                        >
                          <span>
                            {isExpanded
                              ? 'ซ่อนรายละเอียดรายเดือน'
                              : 'ดูรายละเอียดรายเดือน (ม.ค.–ธ.ค.)'}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-4 sm:justify-end">
                      <div className="text-right tabular-nums">
                        <div className="text-[10px] font-medium text-[var(--text-muted)]">
                          ยอดก่อนหักทั้งปี (Gross)
                        </div>
                        <div
                          className={`font-display text-sm font-bold md:text-base ${
                            isEnabled
                              ? 'text-[var(--text-primary)]'
                              : 'text-[var(--text-muted)] line-through'
                          }`}
                        >
                          {formatThbAmount(grossVal)}
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={isEnabled}
                        aria-label={`เปิดหรือปิดการนำเงินได้หมวด ${meta.label} ไปคำนวณภาษี`}
                        disabled={!row?.id || isBusy}
                        onClick={() => row && handleToggleExternalIncome(row)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 ${
                          isEnabled
                            ? 'bg-[var(--brand-primary)]'
                            : 'bg-[var(--border-input)]'
                        }`}
                      >
                        <span
                          className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                            isEnabled ? 'translate-x-5.5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Expandable 12-Month Breakdown (Jan - Dec) */}
                  {isExpanded && (
                    <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface-soft)]/55 px-4 py-3.5 sm:px-5">
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 tabular-nums">
                        {THAI_SHORT_MONTHS.map((monthLabel, idx) => {
                          const monthNum = idx + 1;
                          const mData = monthlyByNum.get(monthNum) ?? null;
                          const mGross = mData?.gross_income_thb ?? 0;
                          const mWht = mData?.wht_amount_thb ?? 0;
                          const mCount = mData?.item_count ?? 0;
                          const hasData = mGross > 0 || mWht > 0 || mCount > 0;

                          return (
                            <div
                              key={monthNum}
                              className={`rounded-2xl border px-3 py-2 text-xs ${
                                hasData
                                  ? 'border-[var(--border-hairline)] bg-[var(--bg-card)]'
                                  : 'border-transparent bg-[var(--bg-surface-soft)] opacity-60'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-bold text-[var(--text-primary)]">
                                  {monthLabel}
                                </span>
                                {mCount > 0 && (
                                  <span className="text-[10px] text-[var(--text-muted)]">
                                    {mCount} รายการ
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 font-display text-xs font-bold text-[var(--text-primary)]">
                                {mGross > 0 ? formatThbAmount(mGross) : '—'}
                              </div>
                              <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                                WHT: {mWht > 0 ? formatThbAmount(mWht) : '—'}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <p className="mt-2.5 text-[11px] text-[var(--text-muted)]">
                        * ยอด WHT รายเดือนแสดงเพื่อตรวจสอบความถูกต้องเท่านั้น ระบบคำนวณภาษีหัก ณ ที่จ่ายจากกล่อง WHT ด้านล่างเพียงแหล่งเดียวเพื่อป้องกันการบวกซ้ำ
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* External Tax Deductions & Withholding Tax from My Ledger */}
      <section
        aria-label="ข้อมูลจาก My Ledger"
        className="card-executive overflow-hidden"
      >
        <div className="flex flex-col gap-3 border-b border-[var(--border-hairline)] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              <CloudDownload className="h-4.5 w-4.5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)] md:text-base">
                  ภาษีหัก ณ ที่จ่าย &amp; ค่าลดหย่อนจาก My Ledger (ปีภาษี {selectedTaxYear + 543})
                </h3>
                {active.externalTotalEnabledThb > 0 && (
                  <span className="rounded-full border border-[color-mix(in_srgb,var(--color-success)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-success)_12%,transparent)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-success)] tabular-nums">
                    ลดหย่อน {formatThbAmount(active.externalTotalEnabledThb)}
                  </span>
                )}
                {active.externalWhtAmountThb > 0 && (
                  <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-primary)_35%,transparent)] bg-[var(--brand-tint)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--brand-primary)] tabular-nums">
                    WHT {formatThbAmount(active.externalWhtAmountThb)}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                ซิงก์พร้อมกันกับเงินได้ 4 หมวดด้านบนผ่าน Server API — เลือกเปิด/ปิดรายหมวดเพื่อป้องกันการนับซ้ำ
                {lastExternalSyncedAt && (
                  <span className="ml-1.5 font-medium text-[var(--text-secondary)] tabular-nums">
                    • ซิงก์ล่าสุด {formatDateTimeTH(lastExternalSyncedAt)} น.
                  </span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={syncingMyLedger}
            onClick={handleSyncMyLedger}
            className="btn-pill-outline shrink-0 text-xs md:text-sm"
          >
            {syncingMyLedger ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-[var(--brand-primary)]" />
                <span>กำลังซิงก์...</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
                <span>ซิงก์ทั้งหมดอีกครั้ง</span>
              </>
            )}
          </button>
        </div>

        {externalDeductions.length === 0 && !externalWithholdingTax ? (
          <div className="px-4 py-6 text-center text-xs text-[var(--text-muted)] md:text-sm sm:px-5">
            ยังไม่มีข้อมูลที่ซิงก์จาก My Ledger สำหรับปีภาษี {selectedTaxYear + 543} ({selectedTaxYear}) — กดปุ่ม{' '}
            <strong className="font-semibold text-[var(--text-primary)]">
              &quot;ซิงก์รายได้ &amp; หัก ณ ที่จ่ายจาก My Ledger&quot;
            </strong>{' '}
            ด้านบนเพื่อดึงข้อมูลอัตโนมัติ
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {/* Gross Income & Withholding Tax Row (from external_withholding_tax) */}
            {externalWithholdingTax && (
              <div
                className={`flex flex-col gap-3 px-4 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between sm:px-5 ${
                  externalWithholdingTax.is_enabled
                    ? 'bg-[color-mix(in_srgb,var(--brand-tint)_45%,var(--bg-card))]'
                    : 'bg-[var(--bg-surface-soft)] opacity-75'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)] md:text-sm">
                      ภาษีหัก ณ ที่จ่ายสะสม (จาก My Ledger)
                    </span>
                    <span className="rounded-full bg-[var(--bg-surface-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
                      {formatNumber(externalWithholdingTax.item_count, 0)} รายการ
                    </span>
                    {active.isWhtGrossSuperseded ? (
                      <span className="rounded-full border border-[color-mix(in_srgb,var(--color-success)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-success)_12%,transparent)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--color-success)]">
                        ป้องกันนับซ้ำแล้ว (ใช้เฉพาะ WHT)
                      </span>
                    ) : (
                      <span className="rounded-full border border-[color-mix(in_srgb,var(--color-warning)_40%,transparent)] bg-[color-mix(in_srgb,var(--color-warning)_14%,transparent)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--color-attention)] dark:text-[var(--color-warning)]">
                        ระวังนับซ้ำหากกรอกเองแล้ว
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {active.isWhtGrossSuperseded
                      ? 'ระบบใช้ฐานรายได้จากกล่อง "เงินได้รายปี 4 หมวด" ด้านบนแทนยอด Gross นี้โดยอัตโนมัติ — สวิตช์นี้ใช้ควบคุมการนำยอด WHT ไปหักลดภาษีที่ต้องชำระเพิ่ม / ขอคืนภาษีเท่านั้น'
                      : 'เมื่อเปิดใช้งาน จะนำยอดรายได้ก่อนหักภาษี (Gross) ไปรวมในรายได้พึงประเมิน และนำ WHT ไปหักลดภาษีที่ต้องชำระเพิ่ม / ขอคืนภาษี'}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  <div className="flex flex-wrap items-center gap-4 text-right tabular-nums">
                    <div>
                      <div className="text-[10px] font-medium text-[var(--text-muted)]">
                        {active.isWhtGrossSuperseded
                          ? 'Gross อ้างอิง (ไม่บวกซ้ำ)'
                          : 'รายได้ก่อนหักภาษี (Gross)'}
                      </div>
                      <div
                        className={`font-display text-sm font-bold md:text-base ${
                          !externalWithholdingTax.is_enabled || active.isWhtGrossSuperseded
                            ? 'text-[var(--text-muted)] line-through opacity-70'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {formatThbAmount(externalWithholdingTax.gross_income)}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-medium text-[var(--text-muted)]">
                        ภาษีหัก ณ ที่จ่าย (WHT)
                      </div>
                      <div
                        className={`font-display text-sm font-bold md:text-base ${
                          externalWithholdingTax.is_enabled
                            ? 'text-[var(--brand-primary)]'
                            : 'text-[var(--text-muted)] line-through'
                        }`}
                      >
                        {formatThbAmount(externalWithholdingTax.wht_amount)}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={externalWithholdingTax.is_enabled}
                    aria-label="เปิดหรือปิดการนำภาษีหัก ณ ที่จ่ายจาก My Ledger ไปคำนวณภาษี"
                    disabled={togglingWht}
                    onClick={handleToggleExternalWithholding}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)] focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 dark:focus:ring-offset-[#111827] ${
                      externalWithholdingTax.is_enabled
                        ? 'bg-[var(--brand-primary)]'
                        : 'bg-[var(--border-input)]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                        externalWithholdingTax.is_enabled ? 'translate-x-5.5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>
            )}

            {externalDeductions.map((row) => {
              const meta = EXTERNAL_CATEGORY_META_MAP.get(row.tax_category) ?? {
                key: row.tax_category,
                label: row.tax_category,
                description: 'ยอดลดหย่อนจาก My Ledger',
                duplicateRisk: false,
              };
              const isBusy = Boolean(togglingIds[row.id]);
              return (
                <div
                  key={row.id}
                  className={`flex flex-col gap-3 px-4 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between sm:px-5 ${
                    row.is_enabled
                      ? 'bg-[var(--bg-card)]'
                      : 'bg-[var(--bg-surface-soft)] opacity-75'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[var(--text-primary)] md:text-sm">
                        {meta.label}
                      </span>
                      <span className="rounded-full bg-[var(--bg-surface-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
                        {formatNumber(row.item_count, 0)} รายการ
                      </span>
                      {meta.duplicateRisk && (
                        <span className="rounded-full border border-[color-mix(in_srgb,var(--color-warning)_40%,transparent)] bg-[color-mix(in_srgb,var(--color-warning)_14%,transparent)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--color-attention)] dark:text-[var(--color-warning)]">
                          ระวังนับซ้ำกับข้อมูลในแอป
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {meta.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <div className="text-right tabular-nums">
                      <div
                        className={`font-display text-sm font-bold md:text-base ${
                          row.is_enabled
                            ? 'text-[var(--text-primary)]'
                            : 'text-[var(--text-muted)] line-through'
                        }`}
                      >
                        {formatThbAmount(row.net_amount)}
                      </div>
                      <div className="text-[10px] font-medium text-[var(--text-muted)]">
                        {row.is_enabled ? 'รวมในสูตรคำนวณแล้ว' : 'ปิดไว้ (ไม่นำมาคำนวณ)'}
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={row.is_enabled}
                      aria-label={`เปิดหรือปิดการคำนวณหมวด ${meta.label}`}
                      disabled={isBusy}
                      onClick={() => handleToggleExternalCategory(row)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 ${
                        row.is_enabled
                          ? 'bg-[var(--brand-primary)]'
                          : 'bg-[var(--border-input)]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                          row.is_enabled ? 'translate-x-5.5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Progress Bars Grid */}
      <section aria-label="แถบสถานะเพดานค่าลดหย่อนแยกหมวด" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-[var(--text-primary)] md:text-lg">
            ติดตามสิทธิลดหย่อนเทียบเพดาน ปีภาษี {selectedTaxYear + 543} ({selectedTaxYear})
          </h3>
          <span className="text-xs text-[var(--text-muted)]">
            คำนวณแบบเรียลไทม์จากยอดจริงใน Supabase + ข้อมูลที่กรอกด้านล่าง
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* 1. Retirement Group */}
          <DeductionProgressCard
            icon={Landmark}
            iconBgClass="bg-[var(--brand-tint)] text-[var(--brand-primary)]"
            title="กลุ่มเกษียณ (RMF + PVD + ประกันบำนาญ)"
            subtitle={`เพดานรวม ${formatThbAmount(rules.retirement_group_max)} | RMF ≤ ${rules.rmf_income_pct}%, PVD ≤ ${rules.pvd_income_pct}%, บำนาญ ≤ ${rules.annuity_income_pct}%`}
            usedValue={active.retirementRawTotal}
            eligibleValue={active.retirementGroupEligible}
            maxCap={rules.retirement_group_max}
            barColorClass="bg-[var(--brand-primary)]"
            breakdownItems={[
              {
                label: `กองทุน RMF (${autoData.rmfCount} รายการ)`,
                value: active.autoRmfThb,
                auto: true,
              },
              ...(active.externalInvestmentFundThb > 0
                ? [
                    {
                      label: 'กองทุนลดหย่อน (My Ledger)',
                      value: active.externalInvestmentFundThb,
                      auto: true,
                    },
                  ]
                : []),
              { label: 'กองทุนสำรองเลี้ยงชีพ (PVD ลูกจ้าง)', value: active.pvdRaw },
              { label: 'ประกันชีวิตแบบบำนาญ', value: active.annuityRaw },
            ]}
            warnings={retirementWarnings}
          />

          {/* 2. Thai ESG / ESGX Group */}
          <DeductionProgressCard
            icon={Sparkles}
            iconBgClass="bg-[color-mix(in_srgb,var(--color-success)_12%,transparent)] text-[var(--color-success)]"
            title="กลุ่ม Thai ESG / Thai ESGX (แยกวงเงิน)"
            subtitle={`Thai ESG ≤ ${rules.thai_esg_income_pct}% รายได้ สูงสุด ${formatThbAmount(rules.thai_esg_max)} | ESGX สูงสุด ${formatThbAmount(rules.thai_esgx_ltf_max)}`}
            usedValue={active.thaiEsgTotalRaw}
            eligibleValue={active.thaiEsgTotalEligible}
            maxCap={rules.thai_esg_max + (active.autoThaiEsgxThb > 0 ? rules.thai_esgx_ltf_max : 0)}
            barColorClass="bg-[var(--color-success)]"
            breakdownItems={[
              {
                label: `Thai ESG (${autoData.thaiEsgCount} รายการ)`,
                value: active.autoThaiEsgThb,
                auto: true,
              },
              {
                label: `Thai ESGX (${autoData.thaiEsgxCount} รายการ — เพดาน ${formatThbAmount(rules.thai_esgx_ltf_max)})`,
                value: active.autoThaiEsgxThb,
                auto: true,
              },
            ]}
            warnings={thaiEsgWarnings}
          />

          {/* 3. Life + Self Health Insurance */}
          <DeductionProgressCard
            icon={ShieldCheck}
            iconBgClass="bg-[var(--brand-tint)] text-[var(--brand-primary)]"
            title="กลุ่มประกันชีวิต + สุขภาพตนเอง"
            subtitle={`รวมกันไม่เกิน ${formatThbAmount(rules.life_insurance_max)} (สุขภาพตนเองไม่เกิน ${formatThbAmount(rules.health_insurance_max)})`}
            usedValue={active.lifeAndHealthRaw}
            eligibleValue={active.lifeAndHealthEligible}
            maxCap={rules.life_insurance_max}
            barColorClass="bg-[var(--brand-primary)]"
            breakdownItems={[
              {
                label: `เบี้ยประกันชีวิตทั่วไป (${autoData.lifeInsuranceCount} รายการ)`,
                value: active.autoLifeInsThb,
                auto: true,
              },
              ...(active.externalInsuranceThb > 0
                ? [
                    {
                      label: 'เบี้ยประกันชีวิต/สุขภาพ (My Ledger)',
                      value: active.externalInsuranceThb,
                      auto: true,
                    },
                  ]
                : []),
              {
                label: `เบี้ยประกันสุขภาพตนเอง (สิทธิ์ ${formatThbAmount(active.healthSelfEligible)})`,
                value: active.healthSelfRaw,
              },
              {
                label: `เบี้ยประกันสุขภาพบิดามารดา (แยกวงเงินสูงสุด ${formatThbAmount(rules.parent_health_max)})`,
                value: active.parentHealthEligible,
              },
            ]}
            warnings={lifeHealthWarnings}
          />

          {/* 4. Real Estate, Stimulus & Social Security */}
          <div className="card-executive flex flex-col justify-between p-4 sm:p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--color-warning)_16%,transparent)] text-[var(--color-attention)] dark:text-[var(--color-warning)]">
                <Home className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  กลุ่มอสังหาฯ, มาตรการรัฐ &amp; ประกันสังคม
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  ดอกเบี้ยบ้าน, Solar Rooftop และประกันสังคมตามเพดานปี {selectedTaxYear + 543}
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3.5 text-xs tabular-nums">
              {[
                {
                  label: 'ดอกเบี้ยเงินกู้ที่อยู่อาศัย',
                  icon: Home,
                  used: active.homeLoanRaw,
                  eligible: active.homeLoanEligible,
                  max: rules.home_loan_interest_max,
                  bar: 'bg-[var(--brand-primary)]',
                },
                {
                  label: 'ติดตั้ง Solar Rooftop',
                  icon: Sun,
                  used: active.solarRaw,
                  eligible: active.solarEligible,
                  max: rules.solar_rooftop_max,
                  bar: 'bg-[var(--color-warning)]',
                },
                {
                  label: 'เงินสมทบประกันสังคม',
                  icon: Building,
                  used: active.socialSecurityRaw,
                  eligible: active.socialSecurityEligible,
                  max: rules.social_security_max,
                  bar: 'bg-[var(--color-success)]',
                },
              ].map((item) => {
                const pct = item.max > 0 ? Math.min(100, (item.used / item.max) * 100) : 0;
                const over = item.used > item.max + 0.01;
                return (
                  <div key={item.label}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-secondary)]">
                        {item.label}
                      </span>
                      <span className="text-[var(--text-muted)]">
                        <strong className="text-[var(--text-primary)]">
                          {formatThbAmount(item.eligible)}
                        </strong>{' '}
                        / {formatThbAmount(item.max)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface-soft)]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          over ? 'bg-[var(--color-critical)]' : item.bar
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 5. Dividend Tax Credit Card (Full Width) */}
        <div className="card-executive p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--color-success)_12%,transparent)] text-[var(--color-success)]">
                <Coins className="h-4.5 w-4.5" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-[var(--text-primary)] md:text-base">
                    กลุ่มเครดิตภาษีเงินปันผลหุ้น (Section 47 bis)
                  </h3>
                  <span className="rounded-full bg-[var(--brand-tint)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--brand-primary)]">
                    ดึงอัตโนมัติจาก stock_dividends ({autoData.dividendCount} รายการ)
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  เปรียบเทียบผลลัพธ์ระหว่างนำเงินปันผล + เครดิตภาษีมารวมคำนวณ ภ.ง.ด.90 กับแยกเสียภาษีหัก ณ ที่จ่าย (Final Tax)
                </p>
              </div>
            </div>

            {/* Interactive Toggle Switch */}
            <label className="inline-flex cursor-pointer select-none items-center gap-3 self-start rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-4 py-2 lg:self-center">
              <input
                type="checkbox"
                checked={draft.include_dividend_in_tax}
                onChange={(e) => updateDraft({ include_dividend_in_tax: e.target.checked })}
                className="h-4 w-4 cursor-pointer rounded border-[var(--border-input)] accent-[var(--brand-primary)]"
              />
              <span className="text-xs font-semibold text-[var(--text-primary)] md:text-sm">
                นำปันผลมารวมคำนวณภาษี
              </span>
            </label>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 tabular-nums">
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-4 py-3">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                เงินปันผลรับรวม (Gross)
              </div>
              <div className="mt-1 font-display text-base font-bold text-[var(--text-primary)]">
                {formatThbAmount(autoData.dividendGrossThb)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-4 py-3">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                ภาษีหัก ณ ที่จ่ายปันผล (WHT)
              </div>
              <div className="mt-1 font-display text-base font-bold text-[var(--color-critical)]">
                {formatThbAmount(autoData.dividendWhtThb)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-4 py-3">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                เครดิตภาษีเงินปันผลรวม
              </div>
              <div className="mt-1 font-display text-base font-bold text-[var(--brand-primary)]">
                {formatThbAmount(autoData.dividendTaxCreditThb)}
              </div>
            </div>
          </div>

          {/* Automatic Comparison Recommendation */}
          {autoData.dividendGrossThb > 0 ? (
            <div
              className={`mt-3.5 flex flex-col gap-2 rounded-2xl border px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between ${
                dividendInclusionAdvantageThb > 0.005
                  ? 'border-[color-mix(in_srgb,var(--color-success)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-success)_10%,transparent)] text-[var(--color-success)]'
                  : dividendInclusionAdvantageThb < -0.005
                    ? 'border-[color-mix(in_srgb,var(--color-warning)_40%,transparent)] bg-[color-mix(in_srgb,var(--color-warning)_12%,transparent)] text-[var(--color-attention)] dark:text-[var(--color-warning)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-secondary)]'
              }`}
            >
              <div className="flex items-start gap-2">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  {dividendInclusionAdvantageThb > 0.005 ? (
                    <p className="font-bold">
                      แนะนำ: นำปันผลมารวมคำนวณภาษีคุ้มกว่า — ประหยัดภาษี / ขอคืนได้เพิ่มขึ้น{' '}
                      <span className="tabular-nums">
                        {formatThbAmount(dividendInclusionAdvantageThb)}
                      </span>
                    </p>
                  ) : dividendInclusionAdvantageThb < -0.005 ? (
                    <p className="font-bold">
                      แนะนำ: ไม่ควรนำปันผลมารวม (ปล่อยเป็น Final Tax คุ้มกว่า) — ประหยัดภาษีมากกว่า{' '}
                      <span className="tabular-nums">
                        {formatThbAmount(Math.abs(dividendInclusionAdvantageThb))}
                      </span>
                    </p>
                  ) : (
                    <p className="font-bold">
                      ผลลัพธ์ภาษีทั้งสองวิธีเท่ากัน
                    </p>
                  )}
                  <p className="mt-0.5 text-[11px] opacity-90 tabular-nums">
                    นำมารวม:{' '}
                    {withDiv.netTaxPayableOrRefund < 0
                      ? `ขอคืน ${formatThbAmount(Math.abs(withDiv.netTaxPayableOrRefund))}`
                      : `จ่ายเพิ่ม ${formatThbAmount(withDiv.netTaxPayableOrRefund)}`}{' '}
                    | ไม่นำมารวม:{' '}
                    {withoutDiv.netTaxPayableOrRefund < 0
                      ? `ขอคืน ${formatThbAmount(Math.abs(withoutDiv.netTaxPayableOrRefund))}`
                      : `จ่ายเพิ่ม ${formatThbAmount(withoutDiv.netTaxPayableOrRefund)}`}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-xs text-[var(--text-muted)]">
              ยังไม่มีรายการเงินปันผลหุ้นในปีภาษี {selectedTaxYear + 543} ({selectedTaxYear})
            </p>
          )}
        </div>
      </section>

      {/* Profile Input Form (tax_user_profiles) */}
      <form onSubmit={handleSaveProfile} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[var(--text-primary)] md:text-lg">
              ข้อมูลรายได้และค่าลดหย่อนส่วนตัว ปีภาษี {selectedTaxYear + 543} ({selectedTaxYear})
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              {hasSavedProfile
                ? 'โหลดข้อมูลล่าสุดจากตาราง tax_user_profiles แล้ว — แก้ไขตัวเลขเพื่อจำลองผลแบบเรียลไทม์และกดบันทึก'
                : 'ยังไม่มีข้อมูลที่บันทึกไว้สำหรับปีภาษีนี้ — กรอกข้อมูลด้านล่างแล้วกดบันทึก'}
            </p>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="btn-pill-cobalt text-xs md:text-sm"
          >
            {savingProfile ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>กำลังบันทึกข้อมูล...</span>
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                <span>
                  บันทึกข้อมูลปีภาษีนี้{isDirty ? ' *' : ''}
                </span>
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Group 1: Income & Withholding */}
          <div className="card-executive space-y-4 p-5">
            <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] pb-3">
              <Wallet className="h-4 w-4 text-[var(--brand-primary)]" />
              <h4 className="text-sm font-bold text-[var(--text-primary)]">
                1. รายได้ทั้งปี และภาษีที่ถูกหัก ณ ที่จ่ายไว้แล้ว
              </h4>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="tax-annual-salary"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  เงินเดือน + โบนัสรวมทั้งปี (40(1)) (THB)
                </label>
                <input
                  id="tax-annual-salary"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={draft.annual_salary_thb}
                  onChange={(e) => updateDraft({ annual_salary_thb: e.target.value })}
                  className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums"
                />
                {active.hasSalaryDuplicateRisk && (
                  <p className="mt-1.5 flex items-start gap-1.5 rounded-xl border border-[color-mix(in_srgb,var(--color-warning)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-warning)_12%,transparent)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--color-attention)] dark:text-[var(--color-warning)]">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      คำเตือน: ช่องนี้มียอดมากกว่า 0 พร้อมกับเปิดสวิตช์หมวด &quot;เงินเดือน&quot; จาก My Ledger อยู่ — หากซ้ำกันให้ปรับช่องนี้เป็น 0
                    </span>
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="tax-other-income"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  รายได้อื่นๆ ที่ต้องยื่นภาษี (THB)
                </label>
                <input
                  id="tax-other-income"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={draft.other_income_thb}
                  onChange={(e) => updateDraft({ other_income_thb: e.target.value })}
                  className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="tax-wht-paid"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  ภาษีหัก ณ ที่จ่ายเงินเดือนสะสม (THB)
                </label>
                <input
                  id="tax-wht-paid"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={draft.withholding_tax_paid_thb}
                  onChange={(e) => updateDraft({ withholding_tax_paid_thb: e.target.value })}
                  className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1 rounded-xl bg-[var(--bg-surface-soft)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)] tabular-nums">
              <div>
                ฐานรายได้รวม (ก่อนปันผล):{' '}
                <strong className="text-[var(--text-primary)]">
                  {formatThbAmount(active.baseAssessableIncome)}
                </strong>{' '}
                <span className="text-[11px] text-[var(--text-muted)]">
                  (My Ledger {formatThbAmount(active.myLedgerGrossIncomeThb)} + กรอกเอง{' '}
                  {formatThbAmount(active.manualBaseIncomeThb)})
                </span>
              </div>
              <div>
                หักค่าใช้จ่ายอัตโนมัติ ({rules.expense_deduction_pct}% สูงสุด{' '}
                {formatThbAmount(rules.expense_deduction_max)}):{' '}
                <strong className="text-[var(--text-primary)]">
                  {formatThbAmount(active.expenseDeduction)}
                </strong>
              </div>
            </div>
          </div>

          {/* Group 2: Personal, Family & Social Security */}
          <div className="card-executive space-y-4 p-5">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[var(--brand-primary)]" />
                <h4 className="text-sm font-bold text-[var(--text-primary)]">
                  2. ส่วนตัว ครอบครัว และประกันสังคม
                </h4>
              </div>
              <span className="rounded-full bg-[var(--bg-surface-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
                ส่วนตัว {formatThbAmount(rules.personal_deduction)}
              </span>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)]">
              <span className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.has_spouse_no_income}
                  onChange={(e) => updateDraft({ has_spouse_no_income: e.target.checked })}
                  className="h-4 w-4 cursor-pointer rounded border-[var(--border-input)] accent-[var(--brand-primary)]"
                />
                <span>คู่สมรสจดทะเบียนไม่มีรายได้</span>
              </span>
              <span className="text-[var(--brand-primary)] tabular-nums">
                +{formatThbAmount(rules.spouse_deduction)}
              </span>
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="tax-child-normal"
                  className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                >
                  บุตรปกติ (คน)
                </label>
                <input
                  id="tax-child-normal"
                  type="number"
                  min="0"
                  step="1"
                  value={draft.child_count_normal}
                  onChange={(e) => updateDraft({ child_count_normal: e.target.value })}
                  className="input-executive w-full px-2.5 py-2 text-right text-sm font-semibold tabular-nums"
                />
                <p className="mt-0.5 text-[10px] text-[var(--text-muted)] tabular-nums">
                  {formatThbAmount(rules.child_deduction)} / คน
                </p>
              </div>

              <div>
                <label
                  htmlFor="tax-child-bonus"
                  className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                >
                  บุตรคนที่ 2+ เกิด 2561+
                </label>
                <input
                  id="tax-child-bonus"
                  type="number"
                  min="0"
                  step="1"
                  value={draft.child_count_bonus}
                  onChange={(e) => updateDraft({ child_count_bonus: e.target.value })}
                  className="input-executive w-full px-2.5 py-2 text-right text-sm font-semibold tabular-nums"
                />
                <p className="mt-0.5 text-[10px] text-[var(--text-muted)] tabular-nums">
                  {formatThbAmount(rules.child_deduction + rules.child_second_bonus)} / คน
                </p>
              </div>

              <div>
                <label
                  htmlFor="tax-parent-count"
                  className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                >
                  อุปการะบิดามารดา (คน)
                </label>
                <input
                  id="tax-parent-count"
                  type="number"
                  min="0"
                  max="4"
                  step="1"
                  value={draft.parent_count}
                  onChange={(e) => updateDraft({ parent_count: e.target.value })}
                  className="input-executive w-full px-2.5 py-2 text-right text-sm font-semibold tabular-nums"
                />
                <p className="mt-0.5 text-[10px] text-[var(--text-muted)] tabular-nums">
                  {formatThbAmount(rules.parent_deduction)} / คน
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="tax-social-sec"
                className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
              >
                เงินสมทบประกันสังคมทั้งปี (THB — สูงสุด {formatThbAmount(rules.social_security_max)})
              </label>
              <input
                id="tax-social-sec"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={draft.social_security_thb}
                onChange={(e) => updateDraft({ social_security_thb: e.target.value })}
                className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums"
              />
            </div>
          </div>

          {/* Group 3: Health / Annuity / PVD */}
          <div className="card-executive space-y-4 p-5">
            <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] pb-3">
              <HeartPulse className="h-4 w-4 text-[var(--brand-primary)]" />
              <h4 className="text-sm font-bold text-[var(--text-primary)]">
                3. ประกันสุขภาพ / ประกันบำนาญ / PVD รายปี
              </h4>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="tax-pvd-manual"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  เงินสะสม PVD ส่วนลูกจ้างทั้งปี (THB)
                </label>
                <input
                  id="tax-pvd-manual"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={draft.pvd_employee_manual_thb}
                  onChange={(e) => updateDraft({ pvd_employee_manual_thb: e.target.value })}
                  className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="tax-annuity"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  เบี้ยประกันชีวิตแบบบำนาญ (THB)
                </label>
                <input
                  id="tax-annuity"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={draft.annuity_insurance_thb}
                  onChange={(e) => updateDraft({ annuity_insurance_thb: e.target.value })}
                  className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="tax-health-self"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  เบี้ยประกันสุขภาพตนเอง (THB)
                </label>
                <input
                  id="tax-health-self"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={draft.health_insurance_self_thb}
                  onChange={(e) => updateDraft({ health_insurance_self_thb: e.target.value })}
                  className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums"
                />
                <p className="mt-0.5 text-[10px] text-[var(--text-muted)] tabular-nums">
                  สูงสุด {formatThbAmount(rules.health_insurance_max)} (รวมประกันชีวิต ≤{' '}
                  {formatThbAmount(rules.life_insurance_max)})
                </p>
              </div>

              <div>
                <label
                  htmlFor="tax-health-parent"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  เบี้ยประกันสุขภาพบิดามารดา (THB)
                </label>
                <input
                  id="tax-health-parent"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={draft.parent_health_insurance_thb}
                  onChange={(e) => updateDraft({ parent_health_insurance_thb: e.target.value })}
                  className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums"
                />
                <p className="mt-0.5 text-[10px] text-[var(--text-muted)] tabular-nums">
                  สูงสุด {formatThbAmount(rules.parent_health_max)}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[var(--brand-tint)] px-3.5 py-2.5 text-[11px] font-medium text-[var(--brand-primary)] tabular-nums">
              ยอดดึงอัตโนมัติปี {selectedTaxYear + 543}: RMF {formatThbAmount(autoData.rmfThb)} | ประกันชีวิต{' '}
              {formatThbAmount(autoData.lifeInsuranceThb)} | Thai ESG{' '}
              {formatThbAmount(autoData.thaiEsgThb + autoData.thaiEsgxThb)}
            </div>
          </div>

          {/* Group 4: Home Loan, Solar, Donations, Other */}
          <div className="card-executive space-y-4 p-5">
            <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] pb-3">
              <ReceiptText className="h-4 w-4 text-[var(--color-attention)] dark:text-[var(--color-warning)]" />
              <h4 className="text-sm font-bold text-[var(--text-primary)]">
                4. ดอกเบี้ยบ้าน, Solar Rooftop, เงินบริจาค และลดหย่อนอื่น
              </h4>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="tax-home-loan"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  ดอกเบี้ยเงินกู้ที่อยู่อาศัย (THB)
                </label>
                <input
                  id="tax-home-loan"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={draft.home_loan_interest_thb}
                  onChange={(e) => updateDraft({ home_loan_interest_thb: e.target.value })}
                  className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="tax-solar"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  ติดตั้ง Solar Rooftop (THB)
                </label>
                <input
                  id="tax-solar"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={draft.solar_rooftop_thb}
                  onChange={(e) => updateDraft({ solar_rooftop_thb: e.target.value })}
                  className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="tax-donation-2x"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  บริจาคการศึกษา / รพ. รัฐ (2 เท่า) (THB)
                </label>
                <input
                  id="tax-donation-2x"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={draft.donation_edu_2x_thb}
                  onChange={(e) => updateDraft({ donation_edu_2x_thb: e.target.value })}
                  className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums"
                />
                <p className="mt-0.5 text-[10px] text-[var(--text-muted)] tabular-nums">
                  ใช้สิทธิ์ได้ {formatThbAmount(active.donation2xEligible)} (เพดาน 10%:{' '}
                  {formatThbAmount(active.donation2xCap)})
                </p>
              </div>

              <div>
                <label
                  htmlFor="tax-donation-1x"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  เงินบริจาคทั่วไป (1 เท่า) (THB)
                </label>
                <input
                  id="tax-donation-1x"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={draft.donation_general_thb}
                  onChange={(e) => updateDraft({ donation_general_thb: e.target.value })}
                  className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums"
                />
                <p className="mt-0.5 text-[10px] text-[var(--text-muted)] tabular-nums">
                  ใช้สิทธิ์ได้ {formatThbAmount(active.donation1xEligible)} (เพดาน 10%:{' '}
                  {formatThbAmount(active.donation1xCap)})
                </p>
              </div>

              <div>
                <label
                  htmlFor="tax-other-ded"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  ค่าลดหย่อนอื่นๆ (เช่น Easy E-Receipt) (THB)
                </label>
                <input
                  id="tax-other-ded"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={draft.other_deductions_thb}
                  onChange={(e) => updateDraft({ other_deductions_thb: e.target.value })}
                  className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="tax-profile-note"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  หมายเหตุส่วนตัว
                </label>
                <input
                  id="tax-profile-note"
                  type="text"
                  value={draft.note}
                  onChange={(e) => updateDraft({ note: e.target.value })}
                  placeholder="บันทึกช่วยจำสำหรับปีภาษีนี้"
                  className="input-executive w-full px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>
        </div>
      </form>

      {/* Progressive Tax Bracket Breakdown Table */}
      <section className="card-executive overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-4">
          <div>
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)] md:text-base">
              รายละเอียดการคำนวณภาษีแบบขั้นบันได (ปีภาษี {selectedTaxYear + 543})
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              อ้างอิงขั้นภาษีจาก tax_rules_config — แถบสีน้ำเงินคือช่วงฐานภาษีสูงสุดของคุณในปัจจุบัน
            </p>
          </div>
          <span className="rounded-full bg-[var(--brand-tint)] px-3.5 py-1 font-display text-sm font-bold text-[var(--brand-primary)] tabular-nums">
            ภาษีรวม {formatThbAmount(active.computedTax)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left text-xs md:text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-xs font-semibold uppercase tracking-[0.03em] text-[var(--text-muted)]">
                <th className="px-5 py-3">ช่วงเงินได้สุทธิ (THB)</th>
                <th className="px-3 py-3 text-right">อัตราภาษี</th>
                <th className="px-3 py-3 text-right">เงินได้สุทธิในขั้นนี้</th>
                <th className="px-5 py-3 text-right">ภาษีในขั้นนี้ (THB)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)] tabular-nums">
              {active.bracketBreakdown.map((b, idx) => {
                const isTopActive =
                  b.isActive &&
                  b.rate === active.marginalRate &&
                  (idx === active.bracketBreakdown.length - 1 ||
                    !active.bracketBreakdown[idx + 1]?.isActive);

                return (
                  <tr
                    key={`${b.min}-${b.rate}-${idx}`}
                    className={
                      isTopActive
                        ? 'bg-[var(--brand-tint)] font-semibold text-[var(--text-primary)]'
                        : b.isActive
                          ? 'bg-[var(--bg-card)] text-[var(--text-primary)]'
                          : 'bg-[var(--bg-card)] text-[var(--text-muted)]'
                    }
                  >
                    <td className="px-5 py-3">
                      {formatNumber(b.min, 0)} –{' '}
                      {b.max === null ? 'ขึ้นไป' : formatNumber(b.max, 0)}
                      {isTopActive && (
                        <span className="ml-2 rounded-full bg-[var(--brand-primary)] px-2.5 py-0.5 text-[10px] font-bold text-white">
                          ฐานปัจจุบัน
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">{formatNumber(b.rate, 0)}%</td>
                    <td className="px-3 py-3 text-right">
                      {b.taxableInBracket > 0 ? formatThbAmount(b.taxableInBracket) : '-'}
                    </td>
                    <td className="px-5 py-3 text-right font-semibold">
                      {b.taxInBracket > 0 ? formatThbAmount(b.taxInBracket) : '฿0.00'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Tax Rules Config Modal */}
      <TaxRulesModal
        isOpen={showRulesModal}
        selectedTaxYear={selectedTaxYear}
        activeRule={activeRule}
        rulesByYear={rulesByYear}
        onClose={() => setShowRulesModal(false)}
        onSaveRule={handleSaveRule}
      />
    </div>
  );
}
