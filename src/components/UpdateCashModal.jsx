import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Calculator, Loader2, RefreshCw, Wallet, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatNumber, toFiniteNumber } from '../lib/formatters';
import { formatSignedThbAmount, formatThbAmount } from '../utils/portfolioCalculations';
import { recalculateStockPortfolio } from '../utils/stockPortfolioApi';

const DEFAULT_CURRENCIES = ['THB', 'USD', 'HKD'];
const CURRENCY_ORDER = { THB: 0, USD: 1, HKD: 2, JPY: 3 };

const CURRENCY_META = {
  THB: { label: 'เงินสด THB (฿)', symbol: '฿', defaultAccount: 'เงินสดพอร์ตหุ้น (THB)' },
  USD: { label: 'เงินสด USD ($)', symbol: '$', defaultAccount: 'เงินสดพอร์ตหุ้น (USD)' },
  HKD: { label: 'เงินสด HKD (HK$)', symbol: 'HK$', defaultAccount: 'เงินสดพอร์ตหุ้น (HKD)' },
  JPY: { label: 'เงินสด JPY (¥)', symbol: '¥', defaultAccount: 'เงินสดพอร์ตหุ้น (JPY)' },
};

function parseDecimalInput(raw, { emptyAsZero = false } = {}) {
  if (raw === null || raw === undefined) return emptyAsZero ? 0 : null;
  const trimmed = String(raw).trim().replace(/,/g, '');
  if (trimmed === '') return emptyAsZero ? 0 : null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function getReferenceFxRate(currency, portfolioSummary) {
  const cur = String(currency ?? '').trim().toUpperCase();
  if (cur === 'THB') return 1;
  if (cur === 'USD') {
    const rate = toFiniteNumber(portfolioSummary?.fx_usd_thb);
    return rate !== null && rate > 0 ? rate : null;
  }
  if (cur === 'HKD') {
    const rate = toFiniteNumber(portfolioSummary?.fx_hkd_thb);
    return rate !== null && rate > 0 ? rate : null;
  }
  return null;
}

export function UpdateCashModal({
  isOpen,
  portfolioSummary = null,
  onClose,
  onSuccess,
}) {
  const [cashItems, setCashItems] = useState([]);
  const [loadingRows, setLoadingRows] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const currentTotalCashThb = toFiniteNumber(portfolioSummary?.total_cash_thb);
  const rawFxUsd = toFiniteNumber(portfolioSummary?.fx_usd_thb);
  const rawFxHkd = toFiniteNumber(portfolioSummary?.fx_hkd_thb);
  const fxUsdThb = rawFxUsd !== null && rawFxUsd > 0 ? rawFxUsd : null;
  const fxHkdThb = rawFxHkd !== null && rawFxHkd > 0 ? rawFxHkd : null;

  // Fetch existing stock_cash_balances rows whenever modal opens
  useEffect(() => {
    if (!isOpen) return undefined;
    let active = true;

    const loadCashBalances = async () => {
      setErrorMsg(null);
      if (!supabase) {
        setErrorMsg('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
        return;
      }

      setLoadingRows(true);
      try {
        const { data, error } = await supabase
          .from('stock_cash_balances')
          .select('id, account_name, currency, balance, fx_rate_thb, balance_thb, note, updated_at')
          .order('id', { ascending: true });

        if (error) throw error;
        if (!active) return;

        const existingRows = Array.isArray(data) ? data : [];
        const items = existingRows.map((row) => {
          const cur = String(row?.currency ?? 'THB').trim().toUpperCase();
          const refFx = getReferenceFxRate(cur, portfolioSummary);
          const dbFx = toFiniteNumber(row?.fx_rate_thb);
          const resolvedFx =
            cur === 'THB' ? 1 : dbFx !== null && dbFx > 0 ? dbFx : refFx ?? 1;
          const dbBal = toFiniteNumber(row?.balance) ?? 0;

          return {
            _key: `db-${row.id}`,
            id: row.id,
            account_name:
              String(row?.account_name ?? '').trim() ||
              CURRENCY_META[cur]?.defaultAccount ||
              `เงินสดพอร์ตหุ้น (${cur})`,
            currency: cur,
            balance: String(dbBal),
            fx_rate_thb: String(resolvedFx),
            note: String(row?.note ?? '').trim(),
          };
        });

        const presentCurrencies = new Set(items.map((item) => item.currency));
        for (const cur of DEFAULT_CURRENCIES) {
          if (!presentCurrencies.has(cur)) {
            const refFx = getReferenceFxRate(cur, portfolioSummary);
            items.push({
              _key: `new-${cur}`,
              id: null,
              account_name: CURRENCY_META[cur]?.defaultAccount ?? `เงินสดพอร์ตหุ้น (${cur})`,
              currency: cur,
              balance: '0',
              fx_rate_thb: cur === 'THB' ? '1' : refFx !== null ? String(refFx) : '',
              note: '',
            });
          }
        }

        items.sort((a, b) => {
          const orderA = CURRENCY_ORDER[a.currency] ?? 99;
          const orderB = CURRENCY_ORDER[b.currency] ?? 99;
          if (orderA !== orderB) return orderA - orderB;
          return (a.id ?? 999999) - (b.id ?? 999999);
        });

        setCashItems(items);
      } catch (err) {
        if (!active) return;
        setErrorMsg(
          err?.message ?? 'ไม่สามารถโหลดข้อมูลเงินสดจาก stock_cash_balances ได้'
        );
      } finally {
        if (active) setLoadingRows(false);
      }
    };

    loadCashBalances();
    return () => {
      active = false;
    };
  }, [isOpen, portfolioSummary?.fx_usd_thb, portfolioSummary?.fx_hkd_thb]);

  // Close on Escape and lock body scroll while open
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        onClose?.();
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, submitting, onClose]);

  const preview = useMemo(() => {
    let totalThb = 0;
    let hasInvalid = false;
    const perItemThb = {};

    for (const item of cashItems) {
      const bal = parseDecimalInput(item.balance, { emptyAsZero: true });
      const fx =
        item.currency === 'THB'
          ? 1
          : parseDecimalInput(item.fx_rate_thb, { emptyAsZero: false });

      if (bal === null || bal < 0) {
        hasInvalid = true;
        perItemThb[item._key] = null;
        continue;
      }

      if (item.currency !== 'THB' && (fx === null || fx <= 0)) {
        if (bal > 0) hasInvalid = true;
        perItemThb[item._key] = bal === 0 ? 0 : null;
        continue;
      }

      const eqThb = bal * (fx ?? 1);
      perItemThb[item._key] = eqThb;
      totalThb += eqThb;
    }

    const newTotalCashThb = hasInvalid ? null : totalThb;
    const diffThb =
      newTotalCashThb !== null && currentTotalCashThb !== null
        ? newTotalCashThb - currentTotalCashThb
        : null;

    return {
      perItemThb,
      newTotalCashThb,
      diffThb,
    };
  }, [cashItems, currentTotalCashThb]);

  if (!isOpen) return null;

  const updateItemField = (key, field, value) => {
    setCashItems((prev) =>
      prev.map((item) => (item._key === key ? { ...item, [field]: value } : item))
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || loadingRows) return;
    setErrorMsg(null);

    if (!supabase) {
      setErrorMsg('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      return;
    }

    const prepared = [];
    for (const item of cashItems) {
      const bal = parseDecimalInput(item.balance, { emptyAsZero: true });
      if (bal === null || bal < 0) {
        setErrorMsg(`กรุณากรอกยอดเงินสด ${item.currency} เป็นตัวเลขที่ถูกต้อง (>= 0)`);
        return;
      }

      let fx = 1;
      if (item.currency !== 'THB') {
        const parsedFx = parseDecimalInput(item.fx_rate_thb, { emptyAsZero: false });
        if (parsedFx === null || parsedFx <= 0) {
          if (bal > 0 || item.id !== null) {
            setErrorMsg(`กรุณากรอกอัตราแลกเปลี่ยน ${item.currency}/THB ให้มากกว่า 0`);
            return;
          }
          fx = getReferenceFxRate(item.currency, portfolioSummary) ?? 1;
        } else {
          fx = parsedFx;
        }
      }

      prepared.push({
        id: item.id,
        account_name: item.account_name,
        currency: item.currency,
        balance: Number(bal.toFixed(4)),
        fx_rate_thb: Number(fx.toFixed(4)),
        note: item.note || null,
      });
    }

    setSubmitting(true);
    try {
      const nowIso = new Date().toISOString();

      for (const row of prepared) {
        if (row.id !== null && row.id !== undefined) {
          // Never send `balance_thb` (GENERATED column)
          const { error: updateErr } = await supabase
            .from('stock_cash_balances')
            .update({
              balance: row.balance,
              fx_rate_thb: row.fx_rate_thb,
              updated_at: nowIso,
            })
            .eq('id', row.id);
          if (updateErr) throw updateErr;
        } else if (row.balance > 0) {
          // Insert new currency balance row without `balance_thb`
          const { error: insertErr } = await supabase.from('stock_cash_balances').insert({
            account_name: row.account_name,
            currency: row.currency,
            balance: row.balance,
            fx_rate_thb: row.fx_rate_thb,
            note: row.note,
            updated_at: nowIso,
          });
          if (insertErr) throw insertErr;
        }
      }

      await recalculateStockPortfolio();

      onSuccess?.();
      onClose?.();
    } catch (err) {
      setErrorMsg(err?.message ?? 'ไม่สามารถบันทึกยอดเงินสดได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSubmitting(false);
    }
  };

  const diffColorClass =
    preview.diffThb === null
      ? 'text-slate-400 dark:text-slate-500'
      : preview.diffThb > 0
        ? 'text-[#10B981]'
        : preview.diffThb < 0
          ? 'text-[#F43F5E]'
          : 'text-slate-600 dark:text-slate-300';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-cash-modal-title"
      onClick={() => {
        if (!submitting) onClose?.();
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-2.5 backdrop-blur-xs sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-[#111827] dark:text-slate-50"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-4 dark:border-slate-800 dark:bg-[#111827] sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-400">
              <Wallet className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="update-cash-modal-title"
                className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-lg"
              >
                แก้ไขยอดเงินสดพอร์ตหุ้น (Stock Cash)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                อัปเดตตรงเข้า stock_cash_balances (THB / USD / HKD) และคำนวณพอร์ตอัตโนมัติ
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="cursor-pointer rounded p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            {/* Top Reference Card: Current Cash + FX Rates */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#0F172A]">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  ยอดเงินสดรวมปัจจุบัน (THB)
                </span>
                <span className="font-display text-lg font-bold text-slate-900 tabular-nums dark:text-slate-50">
                  {currentTotalCashThb !== null ? formatThbAmount(currentTotalCashThb) : '-'}
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200/80 pt-2 text-xs text-slate-600 tabular-nums dark:border-slate-800 dark:text-slate-400">
                <span>
                  USD/THB:{' '}
                  <strong className="font-semibold text-slate-800 dark:text-slate-200">
                    {fxUsdThb !== null ? formatNumber(fxUsdThb, 2) : '-'}
                  </strong>
                </span>
                <span>
                  HKD/THB:{' '}
                  <strong className="font-semibold text-slate-800 dark:text-slate-200">
                    {fxHkdThb !== null ? formatNumber(fxHkdThb, 2) : '-'}
                  </strong>
                </span>
              </div>
            </div>

            {/* Error Alert */}
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs text-[#BE123C] dark:border-[#F43F5E]/40 dark:bg-[#F43F5E]/15 dark:text-[#FDA4AF]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Loading State or Currency Rows */}
            {loadingRows ? (
              <div className="flex flex-col items-center justify-center gap-2 py-10 text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin text-[#0284C7] dark:text-sky-400" />
                <span>กำลังโหลดยอดเงินสดจาก stock_cash_balances...</span>
              </div>
            ) : (
              <div className="space-y-3.5">
                {cashItems.map((item) => {
                  const meta = CURRENCY_META[item.currency] ?? {
                    label: `เงินสด ${item.currency}`,
                    symbol: item.currency,
                  };
                  const isThb = item.currency === 'THB';
                  const eqThb = preview.perItemThb[item._key];
                  const refFx = getReferenceFxRate(item.currency, portfolioSummary);

                  return (
                    <div
                      key={item._key}
                      className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/50"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                            {meta.label}
                          </span>
                          {item.account_name && (
                            <span className="ml-2 text-[11px] text-slate-500 dark:text-slate-400">
                              {item.account_name}
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                          {eqThb !== null && eqThb !== undefined ? formatThbAmount(eqThb) : '-'}
                        </span>
                      </div>

                      <div className={isThb ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-1 gap-2.5 sm:grid-cols-2'}>
                        <div>
                          <label
                            htmlFor={`cash-bal-${item._key}`}
                            className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                          >
                            ยอดคงเหลือ ({item.currency})
                          </label>
                          <div className="relative">
                            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                              {meta.symbol}
                            </span>
                            <input
                              id={`cash-bal-${item._key}`}
                              type="number"
                              inputMode="decimal"
                              step="0.01"
                              min="0"
                              value={item.balance}
                              onChange={(e) =>
                                updateItemField(item._key, 'balance', e.target.value)
                              }
                              disabled={submitting}
                              placeholder="0.00"
                              className="input-executive w-full py-2 pl-10 pr-3 text-right text-sm font-semibold tabular-nums disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                            />
                          </div>
                        </div>

                        {!isThb && (
                          <div>
                            <div className="mb-1 flex items-center justify-between gap-1">
                              <label
                                htmlFor={`cash-fx-${item._key}`}
                                className="text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                              >
                                เรต {item.currency}/THB
                              </label>
                              {refFx !== null && (
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() =>
                                    updateItemField(item._key, 'fx_rate_thb', String(refFx))
                                  }
                                  className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-[#0284C7] hover:underline dark:text-sky-400"
                                >
                                  <RefreshCw className="h-2.5 w-2.5" />
                                  <span>ใช้เรตล่าสุด ({formatNumber(refFx, 2)})</span>
                                </button>
                              )}
                            </div>
                            <input
                              id={`cash-fx-${item._key}`}
                              type="number"
                              inputMode="decimal"
                              step="0.0001"
                              min="0.0001"
                              value={item.fx_rate_thb}
                              onChange={(e) =>
                                updateItemField(item._key, 'fx_rate_thb', e.target.value)
                              }
                              disabled={submitting}
                              placeholder="เช่น 34.50"
                              className="input-executive w-full px-3 py-2 text-right text-sm font-semibold tabular-nums disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Real-time Preview Summary Box */}
            <div className="rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] p-3.5 dark:border-sky-500/35 dark:bg-sky-500/10">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#0369A1] dark:text-sky-300">
                <Calculator className="h-3.5 w-3.5" />
                <span>สรุปประมาณการยอดเงินสดใหม่</span>
              </div>
              <div className="space-y-1.5 text-xs tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600 dark:text-slate-300">
                    ยอดเงินสดรวมใหม่ (THB)
                  </span>
                  <span className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
                    {preview.newTotalCashThb !== null
                      ? formatThbAmount(preview.newTotalCashThb)
                      : '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-[#BAE6FD]/60 pt-1.5 dark:border-sky-500/20">
                  <span className="text-slate-600 dark:text-slate-300">ส่วนต่างจากยอดเดิม</span>
                  <span className={`font-semibold ${diffColorClass}`}>
                    {preview.diffThb !== null ? formatSignedThbAmount(preview.diffThb) : '-'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-[#0F172A] sm:px-6">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="cursor-pointer rounded border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting || loadingRows}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#0284C7] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-sky-500 dark:hover:bg-sky-400 dark:focus:ring-offset-[#0F172A]"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>กำลังบันทึกและคำนวณพอร์ต...</span>
                </>
              ) : (
                <>
                  <Wallet className="h-3.5 w-3.5" />
                  <span>บันทึกยอดเงินสด</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
