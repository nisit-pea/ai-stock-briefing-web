import { supabase } from '../lib/supabase';

export const DIVIDEND_LEDGER_BANKS = ['ไทยพานิชย์ สาขาพะเยา', 'กสิกรไทย'];
export const DIVIDEND_LEDGER_MIN_DATE = '2026-01-01';
export const DIVIDEND_BANK_HELP_TEXT =
  'เมื่อเลือกบัญชีและวันจ่ายตั้งแต่ปี 2026 จะซิงก์ยอดสุทธิหลังหัก ณ ที่จ่ายเข้าหมวด "ปันผลหุ้น/กองทุน" ใน My Ledger อัตโนมัติ (ไม่เปิด WHT เพื่อกันนับภาษีซ้ำ)';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const THAI_MARKETS = new Set(['TH', 'SET', 'MAI']);
const FOREIGN_MARKETS = new Set(['US', 'HK', 'HKEX', 'TSE', 'JP', 'KOSDAQ', 'KR']);

export function isThaiDividendStock(stock, fallbackCurrency = null) {
  if (stock && typeof stock === 'object') {
    const market = String(stock.market ?? '').trim().toUpperCase();
    const currency = String(stock.currency ?? '').trim().toUpperCase();
    if (THAI_MARKETS.has(market) || currency === 'THB') return true;
    if (FOREIGN_MARKETS.has(market) || (currency && currency !== 'THB')) return false;
  }
  const fallback = String(fallbackCurrency ?? '').trim().toUpperCase();
  return fallback === 'THB';
}

export function buildDividendLedgerNote(symbol, rawNote) {
  const sym = String(symbol ?? '').trim().toUpperCase();
  const basePrefix = `ปันผลหุ้นไทย ${sym}`.trim();
  const note = String(rawNote ?? '').trim();
  if (!note) return basePrefix;
  if (note.startsWith(basePrefix)) return note;
  return `${basePrefix} - ${note}`;
}

export function isEligibleForDividendLedgerSync(row, stockBySymbolMap = null) {
  if (!row || row.id === null || row.id === undefined) return false;
  const symbol = String(row.symbol ?? '').trim().toUpperCase();
  if (!symbol) return false;

  if (stockBySymbolMap && typeof stockBySymbolMap.get === 'function') {
    const matchedStock = stockBySymbolMap.get(symbol) ?? null;
    if (matchedStock && !isThaiDividendStock(matchedStock)) {
      return false;
    }
  }

  const bank = String(row.receive_bank ?? '').trim();
  if (!DIVIDEND_LEDGER_BANKS.includes(bank)) return false;

  const payDate = String(row.payment_date ?? '').trim().slice(0, 10);
  if (!ISO_DATE_RE.test(payDate) || payDate < DIVIDEND_LEDGER_MIN_DATE) return false;

  const netThb = Number(row.net_dividend_thb);
  if (!Number.isFinite(netThb) || netThb <= 0) return false;

  return true;
}

function resolveResultTxId(entry) {
  const raw =
    entry?.my_ledger_tx_id ??
    entry?.tx_id ??
    entry?.transaction_id ??
    entry?.ledger_tx_id ??
    entry?.id ??
    null;
  if (raw === null || raw === undefined) return null;
  const cleaned = String(raw).trim();
  return cleaned || null;
}

/**
 * Push one or more eligible Thai stock dividend rows to My Ledger via Server-side Proxy
 * (`POST /api/sync-dividends-to-ledger`) and persist sync status columns back into `stock_dividends`.
 */
export async function syncDividendsToMyLedger(rows = []) {
  const validRows = (Array.isArray(rows) ? rows : []).filter((r) =>
    isEligibleForDividendLedgerSync(r)
  );

  if (validRows.length === 0) {
    return {
      ok: true,
      summary: { inserted: 0, updated: 0, skipped: 0, failed: 0 },
      results: [],
      error: null,
    };
  }

  if (!supabase) {
    return {
      ok: false,
      summary: { inserted: 0, updated: 0, skipped: 0, failed: validRows.length },
      results: [],
      error: 'ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase',
    };
  }

  const items = validRows.map((row) => ({
    external_ref_id: String(row.id),
    symbol: String(row.symbol).trim().toUpperCase(),
    pay_date: String(row.payment_date).trim().slice(0, 10),
    net_amount_thb: Number(Number(row.net_dividend_thb).toFixed(2)),
    bank_account_name: String(row.receive_bank).trim(),
    note: buildDividendLedgerNote(row.symbol, row.note),
  }));

  const persistErrorForAll = async (errText) => {
    await Promise.all(
      validRows.map((row) =>
        supabase
          .from('stock_dividends')
          .update({ my_ledger_sync_error: errText })
          .eq('id', row.id)
      )
    );
  };

  try {
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    const accessToken = sessionData?.session?.access_token ?? null;
    if (sessionErr || !accessToken) {
      const msg = 'ไม่พบ Session การเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่อีกครั้ง';
      await persistErrorForAll(msg);
      return {
        ok: false,
        summary: { inserted: 0, updated: 0, skipped: 0, failed: validRows.length },
        results: [],
        error: msg,
      };
    }

    const response = await fetch('/api/sync-dividends-to-ledger', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ items }),
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok || payload?.ok === false) {
      const msg =
        payload?.error ??
        payload?.message ??
        `ไม่สามารถซิงก์ปันผลเข้า My Ledger ได้ (HTTP ${response.status})`;
      await persistErrorForAll(msg);
      return {
        ok: false,
        summary: { inserted: 0, updated: 0, skipped: 0, failed: validRows.length },
        results: Array.isArray(payload?.results) ? payload.results : [],
        error: msg,
      };
    }

    const results = Array.isArray(payload?.results) ? payload.results : [];
    const resultByRef = new Map();
    for (const entry of results) {
      const refKey = String(entry?.external_ref_id ?? '').trim();
      if (refKey) {
        resultByRef.set(refKey, entry);
      }
    }

    const nowIso = new Date().toISOString();
    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    let failed = 0;
    let firstItemError = null;

    await Promise.all(
      validRows.map(async (row, idx) => {
        const refKey = String(row.id);
        const entry =
          resultByRef.get(refKey) ?? (results.length === validRows.length ? results[idx] : null);

        const statusLower = String(entry?.status ?? '').trim().toLowerCase();
        const isFailure =
          statusLower === 'failed' ||
          statusLower === 'error' ||
          entry?.ok === false ||
          Boolean(entry?.error);

        if (isFailure) {
          failed += 1;
          const errText = String(
            entry?.error ?? entry?.message ?? 'ซิงก์รายการนี้เข้า My Ledger ไม่สำเร็จ'
          ).trim();
          if (!firstItemError) firstItemError = errText;
          await supabase
            .from('stock_dividends')
            .update({ my_ledger_sync_error: errText })
            .eq('id', row.id);
          return;
        }

        if (statusLower === 'inserted' || statusLower === 'created') inserted += 1;
        else if (statusLower === 'updated') updated += 1;
        else if (statusLower === 'skipped' || statusLower === 'unchanged') skipped += 1;
        else inserted += 1;

        const txId = resolveResultTxId(entry) ?? row.my_ledger_tx_id ?? `synced:${refKey}`;
        await supabase
          .from('stock_dividends')
          .update({
            my_ledger_tx_id: txId,
            my_ledger_synced_at: nowIso,
            my_ledger_sync_error: null,
          })
          .eq('id', row.id);
      })
    );

    const serverSummary = payload?.summary ?? null;
    const finalSummary =
      serverSummary && results.length === 0
        ? {
            inserted: Number(serverSummary.inserted ?? 0),
            updated: Number(serverSummary.updated ?? 0),
            skipped: Number(serverSummary.skipped ?? 0),
            failed: Number(serverSummary.failed ?? 0),
          }
        : { inserted, updated, skipped, failed };

    return {
      ok: finalSummary.failed === 0,
      summary: finalSummary,
      results,
      error: firstItemError,
    };
  } catch (err) {
    const msg = err?.message ?? 'ไม่สามารถเชื่อมต่อระบบซิงก์ My Ledger ได้ในขณะนี้';
    await persistErrorForAll(msg);
    return {
      ok: false,
      summary: { inserted: 0, updated: 0, skipped: 0, failed: validRows.length },
      results: [],
      error: msg,
    };
  }
}
