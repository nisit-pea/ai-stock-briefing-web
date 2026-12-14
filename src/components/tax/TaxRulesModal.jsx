import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CopyPlus,
  Loader2,
  Plus,
  Save,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import { createDefaultTaxRule, normalizeTaxRule } from '../../utils/taxCalculations';

const RULE_SECTIONS = [
  {
    title: '1. ค่าใช้จ่าย และค่าลดหย่อนส่วนตัว / ครอบครัว',
    fields: [
      { key: 'expense_deduction_pct', label: 'หักค่าใช้จ่าย (%)', unit: '%', step: '0.5' },
      { key: 'expense_deduction_max', label: 'เพดานค่าใช้จ่ายสูงสุด', unit: '฿', step: '1000' },
      { key: 'personal_deduction', label: 'ค่าลดหย่อนส่วนตัว', unit: '฿', step: '1000' },
      { key: 'spouse_deduction', label: 'คู่สมรสไม่มีรายได้', unit: '฿', step: '1000' },
      { key: 'child_deduction', label: 'บุตรปกติ (ต่อคน)', unit: '฿', step: '1000' },
      { key: 'child_second_bonus', label: 'โบนัสบุตรคนที่ 2+ (เกิดปี 2561+)', unit: '฿', step: '1000' },
      { key: 'parent_deduction', label: 'อุปการะบิดามารดา (ต่อคน)', unit: '฿', step: '1000' },
      { key: 'social_security_max', label: 'เพดานประกันสังคมสูงสุด', unit: '฿', step: '100' },
    ],
  },
  {
    title: '2. กลุ่มประกันชีวิต และประกันสุขภาพ',
    fields: [
      { key: 'life_insurance_max', label: 'เพดานประกันชีวิต + สุขภาพตนเองรวม', unit: '฿', step: '1000' },
      { key: 'health_insurance_max', label: 'เพดานประกันสุขภาพตนเองสูงสุด', unit: '฿', step: '1000' },
      { key: 'parent_health_max', label: 'เพดานประกันสุขภาพบิดามารดา', unit: '฿', step: '1000' },
    ],
  },
  {
    title: '3. กลุ่มเกษียณ (RMF + PVD + ประกันบำนาญ)',
    fields: [
      { key: 'retirement_group_max', label: 'เพดานรวมกลุ่มเกษียณสูงสุด', unit: '฿', step: '10000' },
      { key: 'rmf_income_pct', label: 'เพดาน RMF (% ของรายได้)', unit: '%', step: '1' },
      { key: 'pvd_income_pct', label: 'เพดาน PVD (% ของเงินเดือน)', unit: '%', step: '1' },
      { key: 'annuity_income_pct', label: 'เพดานประกันบำนาญ (% รายได้)', unit: '%', step: '1' },
      { key: 'annuity_max', label: 'เพดานประกันบำนาญสูงสุด', unit: '฿', step: '10000' },
    ],
  },
  {
    title: '4. กลุ่ม Thai ESG / ESGX, อสังหาฯ และมาตรการรัฐ',
    fields: [
      { key: 'thai_esg_income_pct', label: 'เพดาน Thai ESG (% รายได้)', unit: '%', step: '1' },
      { key: 'thai_esg_max', label: 'เพดาน Thai ESG สูงสุด', unit: '฿', step: '10000' },
      { key: 'thai_esgx_ltf_max', label: 'เพดาน Thai ESGX (สับเปลี่ยน LTF)', unit: '฿', step: '10000' },
      { key: 'home_loan_interest_max', label: 'เพดานดอกเบี้ยเงินกู้บ้าน', unit: '฿', step: '10000' },
      { key: 'solar_rooftop_max', label: 'เพดาน Solar Rooftop', unit: '฿', step: '10000' },
    ],
  },
];

function ruleToFormState(ruleObj) {
  const norm = normalizeTaxRule(ruleObj);
  const state = {
    tax_year: String(norm.tax_year),
    note: norm.note || '',
    tax_brackets: norm.tax_brackets.map((b) => ({
      min: String(b.min),
      max: b.max === null ? '' : String(b.max),
      rate: String(b.rate),
    })),
  };

  for (const sec of RULE_SECTIONS) {
    for (const f of sec.fields) {
      state[f.key] = String(norm[f.key] ?? 0);
    }
  }
  return state;
}

export function TaxRulesModal({
  isOpen,
  selectedTaxYear,
  activeRule,
  rulesByYear = {},
  onClose,
  onSaveRule,
}) {
  const [form, setForm] = useState(() =>
    ruleToFormState(activeRule ?? createDefaultTaxRule(selectedTaxYear))
  );
  const [isCloneMode, setIsCloneMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setIsCloneMode(false);
    setForm(ruleToFormState(activeRule ?? createDefaultTaxRule(selectedTaxYear)));
  }, [isOpen, activeRule, selectedTaxYear]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) onClose?.();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, saving, onClose]);

  if (!isOpen) return null;

  const handleStartCloneYear = () => {
    const currentYr = Number(form.tax_year) || Number(selectedTaxYear) || 2026;
    let nextYr = currentYr + 1;
    while (rulesByYear[nextYr] && nextYr < currentYr + 10) {
      nextYr += 1;
    }
    setIsCloneMode(true);
    setErrorMsg(null);
    setForm((prev) => ({
      ...prev,
      tax_year: String(nextYr),
      note: `เกณฑ์ลดหย่อนภาษีเงินได้บุคคลธรรมดา กรมสรรพากร ปีภาษี ${nextYr + 543} (${nextYr}) (คัดลอกจากปี ${currentYr})`,
    }));
  };

  const handleCancelClone = () => {
    setIsCloneMode(false);
    setErrorMsg(null);
    setForm(ruleToFormState(activeRule ?? createDefaultTaxRule(selectedTaxYear)));
  };

  const handleBracketChange = (index, key, value) => {
    setForm((prev) => {
      const nextBrackets = prev.tax_brackets.map((b, idx) =>
        idx === index ? { ...b, [key]: value } : b
      );
      return { ...prev, tax_brackets: nextBrackets };
    });
  };

  const handleAddBracket = () => {
    setForm((prev) => {
      const last = prev.tax_brackets[prev.tax_brackets.length - 1];
      const nextMin = last?.max ? String(last.max) : '5000000';
      return {
        ...prev,
        tax_brackets: [...prev.tax_brackets, { min: nextMin, max: '', rate: '35' }],
      };
    });
  };

  const handleRemoveBracket = (index) => {
    setForm((prev) => {
      if (prev.tax_brackets.length <= 1) return prev;
      return {
        ...prev,
        tax_brackets: prev.tax_brackets.filter((_, idx) => idx !== index),
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setErrorMsg(null);

    const parsedYear = Math.floor(Number(form.tax_year));
    if (!Number.isFinite(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
      setErrorMsg('กรุณาระบุปีภาษี ค.ศ. ให้ถูกต้อง (เช่น 2026, 2027)');
      return;
    }

    const numericPayload = { tax_year: parsedYear, note: form.note };
    for (const sec of RULE_SECTIONS) {
      for (const f of sec.fields) {
        const val = Number(String(form[f.key] ?? '').replace(/,/g, '').trim());
        if (!Number.isFinite(val) || val < 0) {
          setErrorMsg(`กรุณากรอกค่า "${f.label}" เป็นตัวเลขที่ถูกต้อง (>= 0)`);
          return;
        }
        numericPayload[f.key] = val;
      }
    }

    const parsedBrackets = [];
    for (let i = 0; i < form.tax_brackets.length; i += 1) {
      const b = form.tax_brackets[i];
      const minVal = Number(String(b.min ?? '').replace(/,/g, '').trim());
      const maxStr = String(b.max ?? '').replace(/,/g, '').trim();
      const maxVal = maxStr === '' ? null : Number(maxStr);
      const rateVal = Number(String(b.rate ?? '').replace(/,/g, '').trim());

      if (!Number.isFinite(minVal) || minVal < 0) {
        setErrorMsg(`ขั้นภาษีที่ ${i + 1}: กรุณากรอกช่วงเริ่มต้น (min) ให้ถูกต้อง`);
        return;
      }
      if (maxVal !== null && (!Number.isFinite(maxVal) || maxVal <= minVal)) {
        setErrorMsg(`ขั้นภาษีที่ ${i + 1}: ช่วงสิ้นสุด (max) ต้องมากกว่าช่วงเริ่มต้น (หรือเว้นว่าง)`);
        return;
      }
      if (!Number.isFinite(rateVal) || rateVal < 0 || rateVal > 100) {
        setErrorMsg(`ขั้นภาษีที่ ${i + 1}: อัตราภาษี (%) ต้องอยู่ระหว่าง 0 - 100`);
        return;
      }
      parsedBrackets.push({ min: minVal, max: maxVal, rate: rateVal });
    }
    parsedBrackets.sort((a, b) => a.min - b.min);
    numericPayload.tax_brackets = parsedBrackets;

    setSaving(true);
    try {
      await onSaveRule?.(numericPayload);
      onClose?.();
    } catch (err) {
      setErrorMsg(err?.message ?? 'ไม่สามารถบันทึกกฎเกณฑ์ภาษีลง Supabase ได้');
    } finally {
      setSaving(false);
    }
  };

  const yearInt = Number(form.tax_year);
  const thaiYearDisplay = Number.isFinite(yearInt) && yearInt >= 2000 ? yearInt + 543 : '-';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tax-rules-modal-title"
      onClick={() => {
        if (!saving) onClose?.();
      }}
      className="modal-backdrop-global fixed inset-0 z-[65] flex items-center justify-center p-2.5 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-container-global flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              <Settings2 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="tax-rules-modal-title"
                className="font-display text-base font-bold tracking-tight text-[var(--text-primary)] sm:text-lg"
              >
                {isCloneMode
                  ? `คัดลอกสร้างกฎสรรพากรปีภาษีใหม่`
                  : `ตั้งค่ากฎเกณฑ์สรรพากร ปีภาษี ${thaiYearDisplay} (${form.tax_year})`}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                ปรับเพดานค่าลดหย่อนและขั้นบันไดภาษีในตาราง tax_rules_config แยกตามปีภาษี
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isCloneMode ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleStartCloneYear}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--brand-primary)_35%,transparent)] bg-[var(--brand-tint)] px-3.5 py-1.5 text-xs font-semibold text-[var(--brand-primary)] transition-colors hover:bg-[var(--brand-primary)] hover:text-white disabled:opacity-50"
              >
                <CopyPlus className="h-3.5 w-3.5" />
                <span>+ คัดลอกสร้างปีภาษีใหม่</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={handleCancelClone}
                className="btn-pill-outline text-xs"
              >
                กลับไปแก้ปี {selectedTaxYear}
              </button>
            )}

            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-soft)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl border border-[color-mix(in_srgb,var(--color-critical)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-critical)_10%,transparent)] px-3.5 py-2.5 text-xs text-[var(--color-critical)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Clone Target Year Banner */}
            {isCloneMode && (
              <div className="rounded-2xl border border-[color-mix(in_srgb,var(--brand-primary)_30%,transparent)] bg-[var(--brand-tint)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-[var(--brand-primary)]">
                      สร้างกฎปีภาษีใหม่ (คัดลอกค่าเริ่มต้นจากปี {selectedTaxYear})
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      ระบุปี ค.ศ. ใหม่ด้านขวา แล้วปรับเฉพาะช่องที่กรมสรรพากรเปลี่ยนแปลงเกณฑ์
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="clone-tax-year"
                      className="text-xs font-semibold text-[var(--text-primary)]"
                    >
                      ปี ค.ศ.:
                    </label>
                    <input
                      id="clone-tax-year"
                      type="number"
                      min="2000"
                      max="2100"
                      required
                      disabled={saving}
                      value={form.tax_year}
                      onChange={(e) => setForm((p) => ({ ...p, tax_year: e.target.value }))}
                      className="input-executive w-24 px-2.5 py-1.5 text-center text-sm font-bold tabular-nums"
                    />
                    <span className="text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                      (พ.ศ. {thaiYearDisplay})
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Numeric Ceiling Sections */}
            {RULE_SECTIONS.map((sec) => (
              <div
                key={sec.title}
                className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] p-4"
              >
                <h3 className="mb-3 text-xs font-bold text-[var(--text-primary)] md:text-sm">
                  {sec.title}
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {sec.fields.map((field) => (
                    <div key={field.key}>
                      <label
                        htmlFor={`rule-${field.key}`}
                        className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                      >
                        {field.label} ({field.unit})
                      </label>
                      <input
                        id={`rule-${field.key}`}
                        type="number"
                        inputMode="decimal"
                        step={field.step}
                        min="0"
                        required
                        disabled={saving}
                        value={form[field.key] ?? ''}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="input-executive w-full px-2.5 py-1.5 text-right text-xs font-semibold tabular-nums md:text-sm"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {/* Tax Brackets JSONB Editor */}
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-[var(--text-primary)] md:text-sm">
                    5. ขั้นบันไดอัตราภาษีเงินได้บุคคลธรรมดา (tax_brackets)
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    เว้นว่างช่อง &quot;ถึง (Max)&quot; สำหรับขั้นสูงสุดที่ไม่จำกัดเพดาน
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleAddBracket}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>เพิ่มขั้นภาษี</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                      <th className="py-1.5 pr-2 text-left font-semibold">ขั้นที่</th>
                      <th className="px-2 py-1.5 text-right font-semibold">ตั้งแต่ (Min ฿)</th>
                      <th className="px-2 py-1.5 text-right font-semibold">ถึง (Max ฿)</th>
                      <th className="px-2 py-1.5 text-right font-semibold">อัตราภาษี (%)</th>
                      <th className="py-1.5 pl-2 text-right font-semibold">ลบ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {form.tax_brackets.map((b, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 pr-2 font-semibold text-[var(--text-muted)] tabular-nums">
                          #{idx + 1}
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            min="0"
                            step="1000"
                            required
                            disabled={saving}
                            value={b.min}
                            onChange={(e) => handleBracketChange(idx, 'min', e.target.value)}
                            className="input-executive w-full px-2 py-1 text-right text-xs font-semibold tabular-nums"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            min="0"
                            step="1000"
                            disabled={saving}
                            value={b.max}
                            placeholder="ไม่จำกัด"
                            onChange={(e) => handleBracketChange(idx, 'max', e.target.value)}
                            className="input-executive w-full px-2 py-1 text-right text-xs font-semibold tabular-nums"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.5"
                            required
                            disabled={saving}
                            value={b.rate}
                            onChange={(e) => handleBracketChange(idx, 'rate', e.target.value)}
                            className="input-executive w-24 px-2 py-1 text-right text-xs font-semibold tabular-nums"
                          />
                        </td>
                        <td className="py-1.5 pl-2 text-right">
                          <button
                            type="button"
                            disabled={saving || form.tax_brackets.length <= 1}
                            onClick={() => handleRemoveBracket(idx)}
                            aria-label={`ลบขั้นภาษีที่ ${idx + 1}`}
                            className="cursor-pointer rounded-full p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--color-critical)_12%,transparent)] hover:text-[var(--color-critical)] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Note */}
            <div>
              <label
                htmlFor="rule-note"
                className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
              >
                หมายเหตุ / แหล่งอ้างอิงกฎปีภาษีนี้
              </label>
              <input
                id="rule-note"
                type="text"
                disabled={saving}
                value={form.note}
                onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))}
                placeholder="เช่น เกณฑ์ลดหย่อนภาษีกรมสรรพากร ปีภาษี 2569"
                className="input-executive w-full px-3 py-2 text-xs md:text-sm"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-4 py-3.5 sm:px-6">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="btn-pill-outline text-xs md:text-sm"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-pill-cobalt text-xs md:text-sm"
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>กำลังบันทึกกฎสรรพากร...</span>
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  <span>
                    {isCloneMode
                      ? `สร้างกฎปีภาษี ${thaiYearDisplay} (${form.tax_year})`
                      : `บันทึกกฎปีภาษี ${thaiYearDisplay} (${form.tax_year})`}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
