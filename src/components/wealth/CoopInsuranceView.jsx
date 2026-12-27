import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Coins,
  FileCheck2,
  Loader2,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  ShieldCheck,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useOtherAssets } from '../../hooks/useOtherAssets';
import { useInsurance } from '../../hooks/useInsurance';
import { formatDateTH, formatNumber } from '../../lib/formatters';
import { formatThbAmount } from '../../utils/portfolioCalculations';
import { ExportMenu } from './ExportMenu';
import { buildCoopInsuranceTabReport } from '../../utils/buildFullWealthReport';

const COOP_ASSET_CLASSES = ['COOP_SHARES'];
const DEFAULT_COOP_PAR_THB = 10;
const COOP_SYNC_FROM_DATE = '2026-12-01';
const COOP_EXTERNAL_SOURCE = 'my-ledger';
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function getTodayBangkokDate() {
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

function getYearFromDateString(dateStr) {
  const year = Number(String(dateStr ?? '').slice(0, 4));
  return Number.isFinite(year) && year >= 2000 && year <= 2100 ? year : new Date().getFullYear();
}

function parseInputNum(raw) {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim().replace(/,/g, '');
  if (trimmed === '') return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function CoopShareTxModal({
  isOpen,
  onClose,
  initialData = null,
  onSubmit,
  submitting = false,
}) {
  const isEditMode = Boolean(initialData?.id);
  const [txDate, setTxDate] = useState(getTodayBangkokDate);
  const [txType, setTxType] = useState('BUY'); // 'BUY' | 'SELL'
  const [quantity, setQuantity] = useState('');
  const [pricePerUnit, setPricePerUnit] = useState(String(DEFAULT_COOP_PAR_THB));
  const [totalAmountThb, setTotalAmountThb] = useState('');
  const [isTotalManual, setIsTotalManual] = useState(false);
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);

    if (initialData?.id) {
      setTxDate(String(initialData?.tx_date ?? '').slice(0, 10) || getTodayBangkokDate());
      setTxType(
        String(initialData?.tx_type ?? 'BUY').trim().toUpperCase() === 'SELL' ? 'SELL' : 'BUY'
      );
      setQuantity(
        initialData?.quantity !== null && initialData?.quantity !== undefined
          ? String(initialData.quantity)
          : ''
      );
      setPricePerUnit(
        initialData?.price_per_unit !== null && initialData?.price_per_unit !== undefined
          ? String(initialData.price_per_unit)
          : String(DEFAULT_COOP_PAR_THB)
      );
      setTotalAmountThb(
        initialData?.total_amount_thb !== null && initialData?.total_amount_thb !== undefined
          ? String(initialData.total_amount_thb)
          : ''
      );
      setIsTotalManual(true);
      setNote(String(initialData?.note ?? '').trim());
    } else {
      setTxDate(getTodayBangkokDate());
      setTxType('BUY');
      setQuantity('');
      setPricePerUnit(String(DEFAULT_COOP_PAR_THB));
      setTotalAmountThb('');
      setIsTotalManual(false);
      setNote('');
    }
  }, [isOpen, initialData]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose?.();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, submitting, onClose]);

  const computedAutoTotal = useMemo(() => {
    const qty = parseInputNum(quantity);
    const price = parseInputNum(pricePerUnit);
    if (qty === null || qty <= 0 || price === null || price <= 0) return null;
    return Number((qty * price).toFixed(2));
  }, [quantity, pricePerUnit]);

  useEffect(() => {
    if (isTotalManual) return;
    if (computedAutoTotal !== null) {
      setTotalAmountThb(String(computedAutoTotal));
    } else {
      setTotalAmountThb('');
    }
  }, [computedAutoTotal, isTotalManual]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);

    const qtyNum = parseInputNum(quantity);
    const priceNum = parseInputNum(pricePerUnit);
    const totalNum = parseInputNum(totalAmountThb);

    if (!txDate) {
      setFormError('กรุณาระบุวันที่ทำรายการ');
      return;
    }
    if (qtyNum === null || qtyNum <= 0) {
      setFormError('กรุณากรอกจำนวนหุ้นให้มากกว่า 0');
      return;
    }
    if (priceNum === null || priceNum <= 0) {
      setFormError('กรุณากรอกราคาต่อหุ้นให้มากกว่า 0');
      return;
    }
    if (totalNum === null || totalNum <= 0) {
      setFormError('ยอดรวม (THB) ต้องมากกว่า 0');
      return;
    }

    const payload = {
      tx_date: txDate,
      symbol: 'COOP_SHARES',
      asset_class: 'COOP_SHARES',
      tx_type: txType,
      quantity: qtyNum,
      price_per_unit: priceNum,
      fee: 0,
      total_amount_thb: totalNum,
      note: note.trim() || null,
    };

    try {
      await onSubmit?.(payload, initialData?.id ?? null);
      if (!isEditMode) {
        setQuantity('');
        setPricePerUnit(String(DEFAULT_COOP_PAR_THB));
        setTotalAmountThb('');
        setIsTotalManual(false);
        setNote('');
      }
      onClose?.();
    } catch (err) {
      setFormError(err?.message ?? 'ไม่สามารถบันทึกรายการหุ้นสหกรณ์ได้ กรุณาลองใหม่อีกครั้ง');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="coop-tx-modal-title"
      onClick={() => {
        if (!submitting) onClose?.();
      }}
      className="modal-backdrop-global fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-container-global flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              {isEditMode ? <Pencil className="h-4 w-4" /> : <Building2 className="h-4 w-4" />}
            </span>
            <div className="min-w-0">
              <h2
                id="coop-tx-modal-title"
                className="font-display text-base font-bold tracking-tight text-[var(--text-primary)] sm:text-lg"
              >
                {isEditMode ? 'แก้ไขรายการหุ้นสหกรณ์' : 'บันทึกซื้อ/ส่งค่าหุ้นสหกรณ์'}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                บันทึกลงตาราง other_transactions (COOP_SHARES)
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-soft)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border border-[color-mix(in_srgb,var(--color-critical)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-critical)_10%,transparent)] px-3.5 py-2.5 text-xs text-[var(--color-critical)] md:text-sm"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="coop-tx-date"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  วันที่ทำรายการ <span className="text-[var(--color-critical)]">*</span>
                </label>
                <input
                  id="coop-tx-date"
                  type="date"
                  required
                  disabled={submitting}
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm">
                  ประเภท <span className="text-[var(--color-critical)]">*</span>
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    {
                      value: 'BUY',
                      label: 'ซื้อ / ส่งหุ้น (BUY)',
                      activeClass:
                        'border-[var(--color-success)] bg-[var(--color-success)] text-white',
                    },
                    {
                      value: 'SELL',
                      label: 'ถอน / ขาย (SELL)',
                      activeClass:
                        'border-[var(--color-critical)] bg-[var(--color-critical)] text-white',
                    },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={submitting}
                      onClick={() => setTxType(opt.value)}
                      className={`cursor-pointer rounded-full border px-2 py-2 text-xs font-bold transition-colors ${
                        txType === opt.value
                          ? opt.activeClass
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-secondary)] hover:border-[var(--border-input)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="coop-tx-qty"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  จำนวนหุ้น <span className="text-[var(--color-critical)]">*</span>
                </label>
                <input
                  id="coop-tx-qty"
                  type="number"
                  step="any"
                  min="0"
                  required
                  disabled={submitting}
                  value={quantity}
                  onChange={(e) => {
                    setIsTotalManual(false);
                    setQuantity(e.target.value);
                  }}
                  placeholder="เช่น 500"
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
              </div>

              <div>
                <label
                  htmlFor="coop-tx-price"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  ราคาต่อหุ้น (THB) <span className="text-[var(--color-critical)]">*</span>
                </label>
                <input
                  id="coop-tx-price"
                  type="number"
                  step="any"
                  min="0"
                  required
                  disabled={submitting}
                  value={pricePerUnit}
                  onChange={(e) => {
                    setIsTotalManual(false);
                    setPricePerUnit(e.target.value);
                  }}
                  placeholder="10"
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="coop-tx-total"
                  className="block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  ยอดรวม (THB) <span className="text-[var(--color-critical)]">*</span>
                </label>
                {isTotalManual && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsTotalManual(false);
                      if (computedAutoTotal !== null) {
                        setTotalAmountThb(String(computedAutoTotal));
                      }
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[var(--brand-primary)] hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>คำนวณอัตโนมัติ</span>
                  </button>
                )}
              </div>
              <input
                id="coop-tx-total"
                type="number"
                step="any"
                min="0"
                required
                disabled={submitting}
                value={totalAmountThb}
                onChange={(e) => {
                  setIsTotalManual(true);
                  setTotalAmountThb(e.target.value);
                }}
                placeholder="คำนวณอัตโนมัติ (จำนวนหุ้น × ราคาต่อหุ้น)"
                className="input-executive w-full px-3 py-2 text-sm font-semibold tabular-nums md:text-base"
              />
            </div>

            <div>
              <label
                htmlFor="coop-tx-note"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
              >
                หมายเหตุ{' '}
                <span className="font-normal text-[var(--text-muted)]">(ไม่บังคับ)</span>
              </label>
              <input
                id="coop-tx-note"
                type="text"
                maxLength={250}
                disabled={submitting}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น ส่งค่าหุ้นรายเดือน / ซื้อหุ้นพิเศษ"
                className="input-executive w-full px-3 py-2 text-sm md:text-base"
              />
            </div>

            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] p-4">
              <div className="flex items-center justify-between gap-4 text-xs tabular-nums md:text-sm">
                <span className="font-semibold text-[var(--text-secondary)]">
                  ยอดรวมที่จะบันทึก ({txType})
                </span>
                <span className="font-display text-base font-bold text-[var(--brand-primary)] md:text-lg">
                  {parseInputNum(totalAmountThb) !== null
                    ? formatThbAmount(parseInputNum(totalAmountThb))
                    : '—'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-4 py-3.5 sm:px-6">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="btn-pill-outline text-xs md:text-sm"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-pill-cobalt text-xs md:text-sm"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>กำลังบันทึก...</span>
                </>
              ) : isEditMode ? (
                <>
                  <Save className="h-4 w-4" />
                  <span>บันทึกการแก้ไข</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>บันทึกรายการหุ้นสหกรณ์</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AddPolicyModal({
  isOpen,
  onClose,
  initialData = null,
  onSubmit,
  submitting = false,
}) {
  const isEditMode = Boolean(initialData?.id);
  const [policyName, setPolicyName] = useState('');
  const [insurer, setInsurer] = useState('');
  const [sumAssured, setSumAssured] = useState('');
  const [annualPremium, setAnnualPremium] = useState('');
  const [maturityYear, setMaturityYear] = useState('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);

    if (initialData?.id) {
      setPolicyName(String(initialData?.policy_name ?? '').trim());
      setInsurer(String(initialData?.insurer ?? '').trim());
      setSumAssured(
        initialData?.sum_assured !== null && initialData?.sum_assured !== undefined
          ? String(initialData.sum_assured)
          : ''
      );
      setAnnualPremium(
        initialData?.annual_premium !== null && initialData?.annual_premium !== undefined
          ? String(initialData.annual_premium)
          : ''
      );
      setMaturityYear(
        initialData?.maturity_year !== null && initialData?.maturity_year !== undefined
          ? String(initialData.maturity_year)
          : ''
      );
      setNote(String(initialData?.note ?? '').trim());
    } else {
      setPolicyName('');
      setInsurer('');
      setSumAssured('');
      setAnnualPremium('');
      setMaturityYear('');
      setNote('');
    }
  }, [isOpen, initialData]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose?.();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = policyName.trim();
    const sumNum = sumAssured.trim() === '' ? 0 : parseInputNum(sumAssured);
    const premNum = annualPremium.trim() === '' ? 0 : parseInputNum(annualPremium);
    const matYrNum = maturityYear.trim() === '' ? null : parseInputNum(maturityYear);

    if (!trimmedName) {
      setFormError('กรุณากรอกชื่อแผนประกัน');
      return;
    }
    if (sumNum === null || sumNum < 0) {
      setFormError('กรุณากรอกทุนประกันเป็นตัวเลขที่ไม่ติดลบ');
      return;
    }
    if (premNum === null || premNum < 0) {
      setFormError('กรุณากรอกเบี้ยรายปีเป็นตัวเลขที่ไม่ติดลบ');
      return;
    }
    if (
      matYrNum !== null &&
      (!Number.isInteger(matYrNum) || matYrNum < 2000 || matYrNum > 2200)
    ) {
      setFormError('กรุณากรอกปีที่ครบกำหนดเป็นปี ค.ศ. ที่ถูกต้อง (เช่น 2036)');
      return;
    }

    const payload = {
      policy_name: trimmedName,
      insurer: insurer.trim() || null,
      sum_assured: sumNum,
      annual_premium: premNum,
      maturity_year: matYrNum,
      is_active: true,
      note: note.trim() || null,
    };

    try {
      await onSubmit?.(payload, initialData?.id ?? null);
      if (!isEditMode) {
        setPolicyName('');
        setInsurer('');
        setSumAssured('');
        setAnnualPremium('');
        setMaturityYear('');
        setNote('');
      }
      onClose?.();
    } catch (err) {
      setFormError(err?.message ?? 'ไม่สามารถเพิ่มกรมธรรม์ได้ กรุณาลองใหม่อีกครั้ง');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-policy-modal-title"
      onClick={() => {
        if (!submitting) onClose?.();
      }}
      className="modal-backdrop-global fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-container-global flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              {isEditMode ? <Pencil className="h-4 w-4" /> : <Shield className="h-4 w-4" />}
            </span>
            <div className="min-w-0">
              <h2
                id="add-policy-modal-title"
                className="font-display text-base font-bold tracking-tight text-[var(--text-primary)] sm:text-lg"
              >
                {isEditMode ? 'แก้ไขกรมธรรม์ประกันชีวิต' : 'เพิ่มกรมธรรม์ประกันชีวิต'}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                บันทึกรายละเอียดกรมธรรม์ลงตาราง insurance_policies
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-soft)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border border-[color-mix(in_srgb,var(--color-critical)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-critical)_10%,transparent)] px-3.5 py-2.5 text-xs text-[var(--color-critical)] md:text-sm"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="policy-name"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
              >
                ชื่อแผนประกัน <span className="text-[var(--color-critical)]">*</span>
              </label>
              <input
                id="policy-name"
                type="text"
                maxLength={150}
                required
                disabled={submitting}
                value={policyName}
                onChange={(e) => setPolicyName(e.target.value)}
                placeholder="เช่น สะสมทรัพย์ 10/5 / ประกันบำนาญ 85/55"
                className="input-executive w-full px-3 py-2 text-sm md:text-base"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="policy-insurer"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  บริษัทประกัน
                </label>
                <input
                  id="policy-insurer"
                  type="text"
                  maxLength={120}
                  disabled={submitting}
                  value={insurer}
                  onChange={(e) => setInsurer(e.target.value)}
                  placeholder="เช่น AIA / เมืองไทยประกันชีวิต"
                  className="input-executive w-full px-3 py-2 text-sm md:text-base"
                />
              </div>

              <div>
                <label
                  htmlFor="policy-maturity-year"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  ปีที่ครบกำหนด (ค.ศ.)
                </label>
                <input
                  id="policy-maturity-year"
                  type="number"
                  step="1"
                  min="2000"
                  max="2200"
                  disabled={submitting}
                  value={maturityYear}
                  onChange={(e) => setMaturityYear(e.target.value)}
                  placeholder="เช่น 2036"
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="policy-sum-assured"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  ทุนประกัน (THB)
                </label>
                <input
                  id="policy-sum-assured"
                  type="number"
                  step="any"
                  min="0"
                  disabled={submitting}
                  value={sumAssured}
                  onChange={(e) => setSumAssured(e.target.value)}
                  placeholder="เช่น 1000000"
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
              </div>

              <div>
                <label
                  htmlFor="policy-annual-premium"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  เบี้ยรายปี (THB)
                </label>
                <input
                  id="policy-annual-premium"
                  type="number"
                  step="any"
                  min="0"
                  disabled={submitting}
                  value={annualPremium}
                  onChange={(e) => setAnnualPremium(e.target.value)}
                  placeholder="เช่น 50000"
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="policy-note"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
              >
                หมายเหตุ{' '}
                <span className="font-normal text-[var(--text-muted)]">(ไม่บังคับ)</span>
              </label>
              <input
                id="policy-note"
                type="text"
                maxLength={250}
                disabled={submitting}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น เลขกรมธรรม์ / เงื่อนไขลดหย่อนภาษี"
                className="input-executive w-full px-3 py-2 text-sm md:text-base"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-4 py-3.5 sm:px-6">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="btn-pill-outline text-xs md:text-sm"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-pill-cobalt text-xs md:text-sm"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>กำลังบันทึก...</span>
                </>
              ) : isEditMode ? (
                <>
                  <Save className="h-4 w-4" />
                  <span>บันทึกการแก้ไข</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>เพิ่มกรมธรรม์</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AddPaymentModal({
  isOpen,
  onClose,
  policies = [],
  initialData = null,
  onSubmit,
  submitting = false,
}) {
  const isEditMode = Boolean(initialData?.id);
  const initialDate = getTodayBangkokDate();
  const [policyId, setPolicyId] = useState('');
  const [paymentDate, setPaymentDate] = useState(initialDate);
  const [amountThb, setAmountThb] = useState('');
  const [taxYear, setTaxYear] = useState(() => String(getYearFromDateString(initialDate)));
  const [isTaxDeductible, setIsTaxDeductible] = useState(true);
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);

    if (initialData?.id) {
      const initDate =
        String(initialData?.payment_date ?? '').slice(0, 10) || getTodayBangkokDate();
      const initTaxYr =
        initialData?.tax_year !== null && initialData?.tax_year !== undefined
          ? String(initialData.tax_year)
          : String(getYearFromDateString(initDate));

      setPolicyId(
        initialData?.policy_id !== null && initialData?.policy_id !== undefined
          ? String(initialData.policy_id)
          : ''
      );
      setPaymentDate(initDate);
      setAmountThb(
        initialData?.amount_thb !== null && initialData?.amount_thb !== undefined
          ? String(initialData.amount_thb)
          : ''
      );
      setTaxYear(initTaxYr);
      setIsTaxDeductible(initialData?.is_tax_deductible !== false);
      setNote(String(initialData?.note ?? '').trim());
      return;
    }

    const today = getTodayBangkokDate();
    setPaymentDate(today);
    setTaxYear(String(getYearFromDateString(today)));
    setIsTaxDeductible(true);
    setNote('');
    if (Array.isArray(policies) && policies.length > 0) {
      const target = policies[0];
      setPolicyId(String(target.id));
      setAmountThb(target.annual_premium > 0 ? String(target.annual_premium) : '');
    } else {
      setPolicyId('');
      setAmountThb('');
    }
  }, [isOpen, policies, initialData]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose?.();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const handleSelectPolicy = (nextId) => {
    setPolicyId(nextId);
    const matched = policies.find((p) => String(p.id) === String(nextId));
    if (matched && matched.annual_premium > 0) {
      setAmountThb(String(matched.annual_premium));
    }
  };

  const handleDateChange = (nextDate) => {
    setPaymentDate(nextDate);
    if (nextDate && nextDate.length >= 4) {
      setTaxYear(String(getYearFromDateString(nextDate)));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);

    const pidNum = parseInputNum(policyId);
    const amtNum = parseInputNum(amountThb);
    const taxYrNum = parseInputNum(taxYear);

    if (pidNum === null) {
      setFormError('กรุณาเลือกกรมธรรม์');
      return;
    }
    if (!paymentDate) {
      setFormError('กรุณาระบุวันที่จ่ายเบี้ย');
      return;
    }
    if (amtNum === null || amtNum <= 0) {
      setFormError('กรุณากรอกยอดเบี้ยที่จ่าย (THB) ให้มากกว่า 0');
      return;
    }
    if (
      taxYrNum === null ||
      !Number.isInteger(taxYrNum) ||
      taxYrNum < 2000 ||
      taxYrNum > 2100
    ) {
      setFormError('กรุณากรอกปีภาษีเป็นปี ค.ศ. ที่ถูกต้อง (เช่น 2026)');
      return;
    }

    const payload = {
      policy_id: pidNum,
      payment_date: paymentDate,
      amount_thb: amtNum,
      tax_year: taxYrNum,
      is_tax_deductible: Boolean(isTaxDeductible),
      note: note.trim() || null,
    };

    try {
      await onSubmit?.(payload, initialData?.id ?? null);
      if (!isEditMode) {
        setAmountThb('');
        setNote('');
      }
      onClose?.();
    } catch (err) {
      setFormError(err?.message ?? 'ไม่สามารถบันทึกการจ่ายเบี้ยประกันได้ กรุณาลองใหม่อีกครั้ง');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-payment-modal-title"
      onClick={() => {
        if (!submitting) onClose?.();
      }}
      className="modal-backdrop-global fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-container-global flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              {isEditMode ? <Pencil className="h-4 w-4" /> : <ReceiptText className="h-4 w-4" />}
            </span>
            <div className="min-w-0">
              <h2
                id="add-payment-modal-title"
                className="font-display text-base font-bold tracking-tight text-[var(--text-primary)] sm:text-lg"
              >
                {isEditMode ? 'แก้ไขประวัติจ่ายเบี้ยประกันชีวิต' : 'บันทึกจ่ายเบี้ยประกันชีวิต'}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                บันทึกลงตาราง insurance_payments พร้อมระบุปีภาษีลดหย่อน
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-soft)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border border-[color-mix(in_srgb,var(--color-critical)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-critical)_10%,transparent)] px-3.5 py-2.5 text-xs text-[var(--color-critical)] md:text-sm"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="payment-policy-select"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
              >
                เลือกกรมธรรม์ <span className="text-[var(--color-critical)]">*</span>
              </label>
              <select
                id="payment-policy-select"
                required
                disabled={submitting || policies.length === 0}
                value={policyId}
                onChange={(e) => handleSelectPolicy(e.target.value)}
                className="input-executive w-full cursor-pointer px-3 py-2 text-sm font-medium md:text-base disabled:cursor-not-allowed disabled:opacity-60"
              >
                {policies.length === 0 ? (
                  <option value="">กรุณาเพิ่มกรมธรรม์ก่อนบันทึกการจ่ายเบี้ย</option>
                ) : (
                  policies.map((pol) => (
                    <option key={pol.id} value={pol.id}>
                      {pol.policy_name}
                      {pol.insurer ? ` (${pol.insurer})` : ''}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="payment-date"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  วันที่จ่าย <span className="text-[var(--color-critical)]">*</span>
                </label>
                <input
                  id="payment-date"
                  type="date"
                  required
                  disabled={submitting}
                  value={paymentDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
              </div>

              <div>
                <label
                  htmlFor="payment-tax-year"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
                >
                  ปีภาษี (ค.ศ.) <span className="text-[var(--color-critical)]">*</span>
                </label>
                <input
                  id="payment-tax-year"
                  type="number"
                  step="1"
                  min="2000"
                  max="2100"
                  required
                  disabled={submitting}
                  value={taxYear}
                  onChange={(e) => setTaxYear(e.target.value)}
                  className="input-executive w-full px-3 py-2 text-sm tabular-nums md:text-base"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="payment-amount"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
              >
                ยอดเบี้ยที่จ่าย (THB) <span className="text-[var(--color-critical)]">*</span>
              </label>
              <input
                id="payment-amount"
                type="number"
                step="any"
                min="0"
                required
                disabled={submitting}
                value={amountThb}
                onChange={(e) => setAmountThb(e.target.value)}
                placeholder="เช่น 50000"
                className="input-executive w-full px-3 py-2 text-sm font-semibold tabular-nums md:text-base"
              />
            </div>

            <label className="flex cursor-pointer select-none items-start gap-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-3.5 py-3 text-xs text-[var(--text-primary)] transition-colors hover:border-[var(--border-input)] md:text-sm">
              <input
                type="checkbox"
                checked={isTaxDeductible}
                disabled={submitting}
                onChange={(e) => setIsTaxDeductible(e.target.checked)}
                className="mt-0.5 h-4 w-4 cursor-pointer rounded border-[var(--border-input)] accent-[var(--brand-primary)]"
              />
              <div>
                <span className="font-semibold">นับเป็นยอดลดหย่อนภาษี</span>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  ยอดนี้จะถูกรวมในการ์ดสรุปลดหย่อนภาษีรายปี (RMF + ประกันชีวิต) โดยอัตโนมัติ
                </p>
              </div>
            </label>

            <div>
              <label
                htmlFor="payment-note"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)] md:text-sm"
              >
                หมายเหตุ{' '}
                <span className="font-normal text-[var(--text-muted)]">(ไม่บังคับ)</span>
              </label>
              <input
                id="payment-note"
                type="text"
                maxLength={250}
                disabled={submitting}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น งวดปีที่ 3 / ชำระผ่านบัตรเครดิต"
                className="input-executive w-full px-3 py-2 text-sm md:text-base"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-4 py-3.5 sm:px-6">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="btn-pill-outline text-xs md:text-sm"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting || policies.length === 0}
              className="btn-pill-cobalt text-xs md:text-sm"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>กำลังบันทึก...</span>
                </>
              ) : isEditMode ? (
                <>
                  <Save className="h-4 w-4" />
                  <span>บันทึกการแก้ไข</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>บันทึกจ่ายเบี้ยประกัน</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CoopInsuranceView() {
  const {
    holdings: coopHoldings,
    transactions: coopTransactions,
    loading: loadingCoop,
    error: coopError,
    refetch: refetchCoop,
    addTransaction: addCoopTransaction,
    updateTransaction: updateCoopTransaction,
    deleteTransaction: deleteCoopTransaction,
  } = useOtherAssets(COOP_ASSET_CLASSES);

  const {
    policies,
    payments,
    totalPaidThb,
    loading: loadingInsurance,
    error: insuranceError,
    refetch: refetchInsurance,
    addPolicy,
    updatePolicy,
    deletePolicy,
    addPayment,
    updatePayment,
    deletePayment,
  } = useInsurance();

  const [showCoopModal, setShowCoopModal] = useState(false);
  const [editingCoopTx, setEditingCoopTx] = useState(null);
  const [showPolicyModal, setShowPolicyModal] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);
  const [submittingCoop, setSubmittingCoop] = useState(false);
  const [syncingCoop, setSyncingCoop] = useState(false);
  const [submittingPolicy, setSubmittingPolicy] = useState(false);
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null); // { kind: 'coop' | 'policy' | 'payment', item }
  const [deleting, setDeleting] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const [actionError, setActionError] = useState(null);

  const coopMetrics = useMemo(() => {
    const primaryHolding =
      coopHoldings.find((h) => h.symbol === 'COOP_SHARES') ?? coopHoldings[0] ?? null;
    const netShares = primaryHolding?.netQuantity ?? 0;
    const parPriceThb = primaryHolding?.latestPriceThb ?? DEFAULT_COOP_PAR_THB;
    const currentValueThb = netShares * parPriceThb;
    return {
      netShares,
      parPriceThb,
      currentValueThb,
    };
  }, [coopHoldings]);

  const insuranceMetrics = useMemo(() => {
    const activePolicies = policies.filter((p) => p.is_active !== false);
    const totalSumAssuredThb = activePolicies.reduce((acc, p) => acc + (p.sum_assured ?? 0), 0);
    return {
      activeCount: activePolicies.length,
      totalSumAssuredThb,
    };
  }, [policies]);

  const isRefreshing = loadingCoop || loadingInsurance;

  const handleRefreshAll = () => {
    setActionError(null);
    refetchCoop();
    refetchInsurance();
  };

  const handleSaveCoopTx = async (payload, editId = null) => {
    setSubmittingCoop(true);
    setActionError(null);
    try {
      if (editId !== null && editId !== undefined) {
        await updateCoopTransaction(editId, payload);
        setToastMsg(
          `แก้ไขรายการ ${payload.tx_type} หุ้นสหกรณ์จำนวน ${formatNumber(payload.quantity, 0)} หุ้น เรียบร้อยแล้ว`
        );
      } else {
        await addCoopTransaction(payload);
        setToastMsg(
          `บันทึกรายการ ${payload.tx_type} หุ้นสหกรณ์จำนวน ${formatNumber(payload.quantity, 0)} หุ้น เรียบร้อยแล้ว`
        );
      }
    } finally {
      setSubmittingCoop(false);
    }
  };

  const handleSyncCoopFromMyLedger = async () => {
    if (syncingCoop) return;
    setSyncingCoop(true);
    setActionError(null);
    setToastMsg(null);

    try {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }

      const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token ?? null;
      if (sessionErr || !accessToken) {
        throw new Error('ไม่พบ Session การเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
      }

      const response = await fetch('/api/sync-coop-shares', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      });

      const result = await response.json().catch(() => null);
      if (!response.ok || result?.ok === false) {
        throw new Error(
          result?.error ??
            result?.message ??
            `ไม่สามารถซิงก์ข้อมูลจาก My Ledger ได้ (HTTP ${response.status})`
        );
      }

      const rawItems = Array.isArray(result?.items) ? result.items : [];
      const seenRefIds = new Set();
      const validItems = [];

      for (const item of rawItems) {
        if (!item || typeof item !== 'object') continue;
        const refId = String(item.id ?? '').trim();
        if (!refId || seenRefIds.has(refId)) continue;

        const txDate = String(item.tx_date ?? '').trim().slice(0, 10);
        if (!ISO_DATE_RE.test(txDate) || txDate < COOP_SYNC_FROM_DATE) continue;

        const amountNum = Number(item.amount_thb);
        if (!Number.isFinite(amountNum) || amountNum <= 0) continue;

        seenRefIds.add(refId);
        validItems.push({
          refId,
          txDate,
          amountThb: Number(amountNum.toFixed(2)),
          note: String(item.note ?? '').trim() || 'ซิงก์จาก My Ledger',
        });
      }

      // Query only rows previously synced from My Ledger (never touch manual rows where external_source IS NULL)
      const { data: existingRows, error: fetchExistingErr } = await supabase
        .from('other_transactions')
        .select(
          'id, tx_date, quantity, price_per_unit, total_amount_thb, note, external_source, external_ref_id'
        )
        .eq('asset_class', 'COOP_SHARES')
        .eq('external_source', COOP_EXTERNAL_SOURCE);

      if (fetchExistingErr) {
        throw new Error(
          `ไม่สามารถตรวจสอบรายการเดิมใน Supabase ได้: ${fetchExistingErr.message}`
        );
      }

      const existingByRefId = new Map();
      for (const row of existingRows ?? []) {
        const refKey = String(row?.external_ref_id ?? '').trim();
        if (refKey) {
          existingByRefId.set(refKey, row);
        }
      }

      let insertedCount = 0;
      let updatedCount = 0;
      let skippedCount = 0;

      for (const item of validItems) {
        const quantity = Number((item.amountThb / DEFAULT_COOP_PAR_THB).toFixed(4));
        const existing = existingByRefId.get(item.refId);

        if (!existing) {
          const { error: insertErr } = await supabase.from('other_transactions').insert({
            tx_date: item.txDate,
            symbol: 'COOP_SHARES',
            asset_class: 'COOP_SHARES',
            tx_type: 'BUY',
            price_per_unit: DEFAULT_COOP_PAR_THB,
            quantity,
            fee: 0,
            total_amount_thb: item.amountThb,
            external_source: COOP_EXTERNAL_SOURCE,
            external_ref_id: item.refId,
            note: item.note,
          });
          if (insertErr) {
            throw new Error(`บันทึกรายการใหม่ไม่สำเร็จ (${item.txDate}): ${insertErr.message}`);
          }
          insertedCount += 1;
          continue;
        }

        const existingDate = String(existing.tx_date ?? '').trim().slice(0, 10);
        const existingAmount = Number(existing.total_amount_thb ?? 0);
        const existingQty = Number(existing.quantity ?? 0);
        const existingPrice = Number(existing.price_per_unit ?? 0);
        const existingNote = String(existing.note ?? '').trim();

        const hasChanged =
          existingDate !== item.txDate ||
          Math.abs(existingAmount - item.amountThb) > 0.005 ||
          Math.abs(existingQty - quantity) > 0.00005 ||
          Math.abs(existingPrice - DEFAULT_COOP_PAR_THB) > 0.0001 ||
          existingNote !== item.note;

        if (hasChanged) {
          const { error: updateErr } = await supabase
            .from('other_transactions')
            .update({
              tx_date: item.txDate,
              price_per_unit: DEFAULT_COOP_PAR_THB,
              quantity,
              total_amount_thb: item.amountThb,
              note: item.note,
            })
            .eq('id', existing.id)
            .eq('external_source', COOP_EXTERNAL_SOURCE);

          if (updateErr) {
            throw new Error(`อัปเดตรายการเดิมไม่สำเร็จ (${item.txDate}): ${updateErr.message}`);
          }
          updatedCount += 1;
        } else {
          skippedCount += 1;
        }
      }

      await refetchCoop();

      if (validItems.length === 0) {
        setToastMsg('ซิงก์สำเร็จ: ไม่พบรายการค่าหุ้นสหกรณ์ตั้งแต่ 1 ธ.ค. 2569 ใน My Ledger');
      } else {
        setToastMsg(
          `ซิงก์สำเร็จ: เพิ่มใหม่ ${insertedCount} รายการ, อัปเดต ${updatedCount} รายการ, ข้ามรายการเดิม ${skippedCount} รายการ`
        );
      }
    } catch (err) {
      setActionError(err?.message ?? 'ไม่สามารถเชื่อมต่อหรือซิงก์ข้อมูลจาก My Ledger ได้');
    } finally {
      setSyncingCoop(false);
    }
  };

  const handleSavePolicy = async (payload, editId = null) => {
    setSubmittingPolicy(true);
    setActionError(null);
    try {
      if (editId !== null && editId !== undefined) {
        await updatePolicy(editId, payload);
        setToastMsg(`แก้ไขกรมธรรม์ "${payload.policy_name}" เรียบร้อยแล้ว`);
      } else {
        await addPolicy(payload);
        setToastMsg(`เพิ่มกรมธรรม์ "${payload.policy_name}" เรียบร้อยแล้ว`);
      }
    } finally {
      setSubmittingPolicy(false);
    }
  };

  const handleSavePayment = async (payload, editId = null) => {
    setSubmittingPayment(true);
    setActionError(null);
    try {
      if (editId !== null && editId !== undefined) {
        await updatePayment(editId, payload);
        setToastMsg(
          `แก้ไขประวัติจ่ายเบี้ยประกันยอด ${formatThbAmount(payload.amount_thb)} เรียบร้อยแล้ว`
        );
      } else {
        await addPayment(payload);
        setToastMsg(
          `บันทึกจ่ายเบี้ยประกันยอด ${formatThbAmount(payload.amount_thb)} เรียบร้อยแล้ว`
        );
      }
    } finally {
      setSubmittingPayment(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete?.item?.id) return;
    setDeleting(true);
    setActionError(null);
    try {
      if (confirmDelete.kind === 'coop') {
        await deleteCoopTransaction(confirmDelete.item.id);
        setToastMsg(
          `ลบรายการหุ้นสหกรณ์วันที่ ${formatDateTH(confirmDelete.item.tx_date)} เรียบร้อยแล้ว`
        );
      } else if (confirmDelete.kind === 'policy') {
        await deletePolicy(confirmDelete.item.id);
        setToastMsg(`ลบกรมธรรม์ "${confirmDelete.item.policy_name}" เรียบร้อยแล้ว`);
      } else if (confirmDelete.kind === 'payment') {
        await deletePayment(confirmDelete.item.id);
        setToastMsg(
          `ลบประวัติจ่ายเบี้ยวันที่ ${formatDateTH(confirmDelete.item.payment_date)} เรียบร้อยแล้ว`
        );
      }
      setConfirmDelete(null);
    } catch (err) {
      setActionError(err?.message ?? 'ไม่สามารถลบรายการได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              <ShieldCheck className="h-4.5 w-4.5" />
            </span>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] md:text-[28px]">
              สหกรณ์ &amp; ประกันชีวิต
            </h2>
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)] md:text-sm">
            บันทึกการส่งค่าหุ้นสหกรณ์ออมทรัพย์, กรมธรรม์ประกันชีวิต และประวัติการจ่ายเบี้ยเพื่อลดหย่อนภาษี
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ExportMenu
            label="Export / Report"
            getReportData={() =>
              buildCoopInsuranceTabReport({
                coopMetrics,
                coopTransactions,
                policies,
                payments,
                totalPaidThb,
                totalSumAssuredThb: insuranceMetrics.totalSumAssuredThb,
              })
            }
          />

          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={isRefreshing}
            className="btn-pill-outline text-xs md:text-sm"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[var(--brand-primary)] ${
                isRefreshing ? 'animate-spin' : ''
              }`}
            />
            <span>รีเฟรชข้อมูล</span>
          </button>
        </div>
      </div>

      {/* Success Toast */}
      {toastMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--color-success)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-success)_10%,transparent)] px-4 py-3 text-xs text-[var(--color-success)] md:text-sm"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="font-medium">{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            aria-label="ปิดการแจ้งเตือน"
            className="cursor-pointer rounded-full p-1 transition-colors hover:bg-[color-mix(in_srgb,var(--color-success)_16%,transparent)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Error Alert */}
      {(coopError || insuranceError || actionError) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--color-critical)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-critical)_10%,transparent)] px-4 py-3 text-xs text-[var(--color-critical)] md:text-sm"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="font-medium">{actionError || coopError || insuranceError}</span>
          </div>
          <button
            type="button"
            onClick={handleRefreshAll}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--color-critical)_40%,transparent)] bg-[var(--bg-card)] px-3.5 py-1 text-xs font-semibold text-[var(--color-critical)] transition-colors hover:bg-[color-mix(in_srgb,var(--color-critical)_12%,transparent)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>ลองใหม่</span>
          </button>
        </div>
      )}

      {/* ==================== SECTION 1: COOP SHARES ==================== */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
            ส่วนที่ 1 — หุ้นสหกรณ์ออมทรัพย์
          </h3>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleSyncCoopFromMyLedger}
              disabled={syncingCoop}
              className="btn-pill-outline text-xs md:text-sm"
            >
              {syncingCoop ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--brand-primary)]" />
                  <span>กำลังซิงก์จาก My Ledger...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
                  <span>ซิงก์จาก My Ledger</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingCoopTx(null);
                setShowCoopModal(true);
              }}
              className="btn-pill-ink text-xs md:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>บันทึกซื้อ/ส่งค่าหุ้นสหกรณ์</span>
            </button>
          </div>
        </div>

        {/* 3 Summary KPI Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="card-executive flex flex-col justify-between p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-muted)] md:text-sm">
                จำนวนหุ้นสะสม
              </span>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
                <Building2 className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums md:text-3xl">
              {formatNumber(
                coopMetrics.netShares,
                Number.isInteger(coopMetrics.netShares) ? 0 : 2
              )}{' '}
              <span className="text-sm font-semibold text-[var(--text-muted)]">หุ้น</span>
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)] tabular-nums">
              รายการส่งหุ้นทั้งหมด {coopTransactions.length} ครั้ง
            </p>
          </div>

          <div className="card-executive flex flex-col justify-between p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-muted)] md:text-sm">
                มูลค่ารวมปัจจุบัน (THB)
              </span>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
                <Wallet className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums md:text-3xl">
              {formatThbAmount(coopMetrics.currentValueThb)}
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              คำนวณจากจำนวนหุ้นสะสม × ราคาพาร์
            </p>
          </div>

          <div className="card-executive flex flex-col justify-between p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-muted)] md:text-sm">
                ราคาพาร์ (Par Value)
              </span>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface-soft)] text-[var(--text-secondary)]">
                <Coins className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums md:text-3xl">
              ฿{formatNumber(coopMetrics.parPriceThb, 2)}
              <span className="ml-1 text-sm font-semibold text-[var(--text-muted)]">
                / หุ้น
              </span>
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              ราคาพาร์มาตรฐานสหกรณ์ออมทรัพย์ (10 บาท/หุ้น)
            </p>
          </div>
        </section>

        {/* Coop Shares History Table */}
        <section className="card-executive overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-4">
            <h4 className="font-display text-base font-bold text-[var(--text-primary)]">
              ประวัติการส่งค่าหุ้นสหกรณ์
            </h4>
            <span className="rounded-full bg-[var(--bg-surface-soft)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
              {coopTransactions.length} รายการ
            </span>
          </div>

          {loadingCoop && coopTransactions.length === 0 ? (
            <div className="flex items-center justify-center gap-2 px-5 py-10 text-sm text-[var(--text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--brand-primary)]" />
              <span>กำลังโหลดประวัติหุ้นสหกรณ์...</span>
            </div>
          ) : coopTransactions.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-[var(--text-muted)] md:text-sm">
              ยังไม่มีประวัติการส่งค่าหุ้นสหกรณ์ กดปุ่ม &quot;+ บันทึกซื้อ/ส่งค่าหุ้นสหกรณ์&quot; เพื่อเริ่มต้นบันทึก
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-xs md:text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    <th className="px-5 py-3">วันที่</th>
                    <th className="px-4 py-3">ประเภท</th>
                    <th className="px-4 py-3 text-right">จำนวนหุ้น</th>
                    <th className="px-4 py-3 text-right">ราคาต่อหุ้น</th>
                    <th className="px-4 py-3 text-right">ยอดรวม (THB)</th>
                    <th className="px-4 py-3">หมายเหตุ</th>
                    <th className="px-5 py-3 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {coopTransactions.map((tx) => {
                    const isSell = tx.tx_type === 'SELL';
                    return (
                      <tr
                        key={tx.id ?? `${tx.tx_date}-${tx.quantity}`}
                        className="transition-colors hover:bg-[var(--bg-surface-soft)]"
                      >
                        <td className="whitespace-nowrap px-5 py-3 text-[var(--text-secondary)] tabular-nums">
                          {formatDateTH(tx.tx_date)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                              isSell
                                ? 'border-[color-mix(in_srgb,var(--color-critical)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-critical)_12%,transparent)] text-[var(--color-critical)]'
                                : 'border-[color-mix(in_srgb,var(--color-success)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-success)_12%,transparent)] text-[var(--color-success)]'
                            }`}
                          >
                            {tx.tx_type}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                          {formatNumber(tx.quantity, Number.isInteger(tx.quantity) ? 0 : 2)}
                        </td>
                        <td className="px-4 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                          ฿{formatNumber(tx.price_per_unit, 2)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                          {formatThbAmount(tx.total_amount_thb)}
                        </td>
                        <td className="max-w-[260px] px-4 py-3 text-xs text-[var(--text-muted)]">
                          <div className="flex items-center gap-1.5">
                            {tx.external_source === COOP_EXTERNAL_SOURCE && (
                              <span className="inline-flex shrink-0 items-center rounded-full border border-[color-mix(in_srgb,var(--brand-primary)_32%,transparent)] bg-[var(--brand-tint)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand-primary)]">
                                My Ledger
                              </span>
                            )}
                            <span className="truncate">{tx.note || '—'}</span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCoopTx(tx);
                                setShowCoopModal(true);
                              }}
                              aria-label="แก้ไขรายการหุ้นสหกรณ์"
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--brand-tint)] hover:text-[var(--brand-primary)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>แก้ไข</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ kind: 'coop', item: tx })}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[color-mix(in_srgb,var(--color-critical)_40%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-critical)_10%,transparent)] hover:text-[var(--color-critical)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>ลบ</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* ==================== SECTION 2: LIFE INSURANCE ==================== */}
      <div className="space-y-4 border-t border-[var(--border-hairline)] pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
            ส่วนที่ 2 — ประกันชีวิต
          </h3>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setEditingPolicy(null);
                setShowPolicyModal(true);
              }}
              className="btn-pill-outline text-xs md:text-sm"
            >
              <Plus className="h-4 w-4 text-[var(--brand-primary)]" />
              <span>เพิ่มกรมธรรม์</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingPayment(null);
                setShowPaymentModal(true);
              }}
              className="btn-pill-cobalt text-xs md:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>บันทึกจ่ายเบี้ยประกัน</span>
            </button>
          </div>
        </div>

        {/* 3 Insurance Summary KPI Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="card-executive flex flex-col justify-between p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-muted)] md:text-sm">
                จำนวนกรมธรรม์ที่ถืออยู่
              </span>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
                <FileCheck2 className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums md:text-3xl">
              {insuranceMetrics.activeCount}{' '}
              <span className="text-sm font-semibold text-[var(--text-muted)]">
                กรมธรรม์
              </span>
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)] tabular-nums">
              บันทึกจ่ายเบี้ยแล้ว {payments.length} งวด
            </p>
          </div>

          <div className="card-executive flex flex-col justify-between p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-muted)] md:text-sm">
                ทุนประกันรวม (THB)
              </span>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--color-success)_12%,transparent)] text-[var(--color-success)]">
                <ShieldCheck className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums md:text-3xl">
              {formatThbAmount(insuranceMetrics.totalSumAssuredThb)}
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              ความคุ้มครองรวมทุกกรมธรรม์ที่มีผลบังคับ
            </p>
          </div>

          <div className="card-executive flex flex-col justify-between p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-muted)] md:text-sm">
                ยอดเบี้ยสะสมที่จ่ายไปแล้วรวม (THB)
              </span>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)]">
                <Wallet className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums md:text-3xl">
              {formatThbAmount(totalPaidThb)}
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              รวมทุกงวดที่ชำระในตาราง insurance_payments
            </p>
          </div>
        </section>

        {/* Policies Summary Table */}
        <section className="card-executive overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-4">
            <h4 className="font-display text-base font-bold text-[var(--text-primary)]">
              ตารางสรุปรายกรมธรรม์
            </h4>
            <span className="rounded-full bg-[var(--bg-surface-soft)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
              {policies.length} กรมธรรม์
            </span>
          </div>

          {loadingInsurance && policies.length === 0 ? (
            <div className="flex items-center justify-center gap-2 px-5 py-10 text-sm text-[var(--text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--brand-primary)]" />
              <span>กำลังโหลดข้อมูลกรมธรรม์...</span>
            </div>
          ) : policies.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-[var(--text-muted)] md:text-sm">
              ยังไม่มีกรมธรรม์ในระบบ กดปุ่ม &quot;+ เพิ่มกรมธรรม์&quot; เพื่อเริ่มต้นบันทึก
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-left text-xs md:text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    <th className="px-5 py-3">ชื่อแผน</th>
                    <th className="px-4 py-3">บริษัท</th>
                    <th className="px-4 py-3 text-right">ทุนประกัน</th>
                    <th className="px-4 py-3 text-right">เบี้ยรายปี</th>
                    <th className="px-4 py-3 text-right">เบี้ยสะสมที่จ่ายไปแล้ว</th>
                    <th className="px-4 py-3 text-right">ปีครบกำหนด</th>
                    <th className="px-5 py-3 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {policies.map((pol) => (
                    <tr
                      key={pol.id}
                      className="transition-colors hover:bg-[var(--bg-surface-soft)]"
                    >
                      <td className="px-5 py-3.5">
                        <div className="font-display font-bold text-[var(--text-primary)]">
                          {pol.policy_name}
                        </div>
                        {pol.note && (
                          <p className="mt-0.5 max-w-[260px] truncate text-xs text-[var(--text-muted)]">
                            {pol.note}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-[var(--text-secondary)]">
                        {pol.insurer || '—'}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                        {formatThbAmount(pol.sum_assured)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-medium text-[var(--text-secondary)] tabular-nums">
                        {formatThbAmount(pol.annual_premium)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold text-[var(--brand-primary)] tabular-nums">
                        {formatThbAmount(pol.paidTotalThb)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-medium text-[var(--text-secondary)] tabular-nums">
                        {pol.maturity_year !== null ? pol.maturity_year : '—'}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPolicy(pol);
                              setShowPolicyModal(true);
                            }}
                            aria-label={`แก้ไขกรมธรรม์ ${pol.policy_name}`}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--brand-tint)] hover:text-[var(--brand-primary)]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>แก้ไข</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ kind: 'policy', item: pol })}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[color-mix(in_srgb,var(--color-critical)_40%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-critical)_10%,transparent)] hover:text-[var(--color-critical)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>ลบ</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Insurance Payments History Table */}
        <section className="card-executive overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-4">
            <h4 className="font-display text-base font-bold text-[var(--text-primary)]">
              ประวัติการจ่ายเบี้ยประกัน
            </h4>
            <span className="rounded-full bg-[var(--bg-surface-soft)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
              {payments.length} รายการ
            </span>
          </div>

          {payments.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-[var(--text-muted)] md:text-sm">
              ยังไม่มีประวัติการจ่ายเบี้ยประกัน
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left text-xs md:text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    <th className="px-5 py-3">วันที่</th>
                    <th className="px-4 py-3">กรมธรรม์</th>
                    <th className="px-4 py-3 text-right">ยอดจ่าย (THB)</th>
                    <th className="px-4 py-3">ลดหย่อนภาษี</th>
                    <th className="px-4 py-3">หมายเหตุ</th>
                    <th className="px-5 py-3 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {payments.map((pay) => {
                    const taxYr =
                      pay.tax_year ?? getYearFromDateString(pay.payment_date);
                    return (
                      <tr
                        key={pay.id}
                        className="transition-colors hover:bg-[var(--bg-surface-soft)]"
                      >
                        <td className="whitespace-nowrap px-5 py-3 text-[var(--text-secondary)] tabular-nums">
                          {formatDateTH(pay.payment_date)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-display font-bold text-[var(--text-primary)]">
                            {pay.policy_name}
                          </div>
                          {pay.insurer && (
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {pay.insurer}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                          {formatThbAmount(pay.amount_thb)}
                        </td>
                        <td className="px-4 py-3">
                          {pay.is_tax_deductible === true ? (
                            <span className="inline-flex items-center rounded-full border border-[color-mix(in_srgb,var(--brand-primary)_32%,transparent)] bg-[var(--brand-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-primary)] tabular-nums">
                              ลดหย่อน {taxYr}
                            </span>
                          ) : (
                            <span className="text-[var(--text-muted)]">—</span>
                          )}
                        </td>
                        <td className="max-w-[200px] truncate px-4 py-3 text-xs text-[var(--text-muted)]">
                          {pay.note || '—'}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPayment(pay);
                                setShowPaymentModal(true);
                              }}
                              aria-label={`แก้ไขประวัติจ่ายเบี้ย ${pay.policy_name}`}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--brand-tint)] hover:text-[var(--brand-primary)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>แก้ไข</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ kind: 'payment', item: pay })}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[color-mix(in_srgb,var(--color-critical)_40%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-critical)_10%,transparent)] hover:text-[var(--color-critical)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>ลบ</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Modals */}
      <CoopShareTxModal
        isOpen={showCoopModal}
        onClose={() => {
          setShowCoopModal(false);
          setEditingCoopTx(null);
        }}
        initialData={editingCoopTx}
        onSubmit={handleSaveCoopTx}
        submitting={submittingCoop}
      />

      <AddPolicyModal
        isOpen={showPolicyModal}
        onClose={() => {
          setShowPolicyModal(false);
          setEditingPolicy(null);
        }}
        initialData={editingPolicy}
        onSubmit={handleSavePolicy}
        submitting={submittingPolicy}
      />

      <AddPaymentModal
        isOpen={showPaymentModal}
        onClose={() => {
          setShowPaymentModal(false);
          setEditingPayment(null);
        }}
        policies={policies}
        initialData={editingPayment}
        onSubmit={handleSavePayment}
        submitting={submittingPayment}
      />

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-coop-insurance-title"
          onClick={() => {
            if (!deleting) setConfirmDelete(null);
          }}
          className="modal-backdrop-global fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal-container-global w-full max-w-md p-6"
          >
            <h3
              id="confirm-delete-coop-insurance-title"
              className="font-display text-base font-bold text-[var(--text-primary)]"
            >
              {confirmDelete.kind === 'coop'
                ? 'ยืนยันการลบรายการหุ้นสหกรณ์'
                : confirmDelete.kind === 'policy'
                  ? 'ยืนยันการลบกรมธรรม์'
                  : 'ยืนยันการลบประวัติจ่ายเบี้ยประกัน'}
            </h3>
            <p className="mt-2 text-xs text-[var(--text-secondary)] md:text-sm">
              {confirmDelete.kind === 'coop' ? (
                <>
                  คุณต้องการลบรายการ{' '}
                  <span className="font-semibold text-[var(--text-primary)]">
                    {confirmDelete.item.tx_type} หุ้นสหกรณ์
                  </span>{' '}
                  จำนวน{' '}
                  <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatNumber(confirmDelete.item.quantity, 0)} หุ้น
                  </span>{' '}
                  ({formatThbAmount(confirmDelete.item.total_amount_thb)}) วันที่{' '}
                  {formatDateTH(confirmDelete.item.tx_date)} ใช่หรือไม่?
                </>
              ) : confirmDelete.kind === 'policy' ? (
                <>
                  คุณต้องการลบกรมธรรม์{' '}
                  <span className="font-semibold text-[var(--text-primary)]">
                    {confirmDelete.item.policy_name}
                  </span>{' '}
                  ใช่หรือไม่? (ประวัติการจ่ายเบี้ยที่ผูกกับกรมธรรม์นี้จะถูกลบออกทั้งหมดด้วย)
                </>
              ) : (
                <>
                  คุณต้องการลบประวัติจ่ายเบี้ย{' '}
                  <span className="font-semibold text-[var(--text-primary)]">
                    {confirmDelete.item.policy_name}
                  </span>{' '}
                  ยอด{' '}
                  <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatThbAmount(confirmDelete.item.amount_thb)}
                  </span>{' '}
                  วันที่ {formatDateTH(confirmDelete.item.payment_date)} ใช่หรือไม่?
                </>
              )}
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(null)}
                className="btn-pill-outline text-xs md:text-sm"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--color-critical)] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60 md:text-sm"
              >
                {deleting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>กำลังลบ...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" />
                    <span>ยืนยันการลบ</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
