import { syncTaxIncomesForYear } from './taxIncomesSync.js';

const SOURCE_NAME = 'my-ledger';

const ALLOWED_CATEGORIES = [
  'easy_e_receipt',
  'donation',
  'insurance',
  'investment_fund',
  'other',
];

const ALLOWED_CATEGORY_SET = new Set(ALLOWED_CATEGORIES);

const DEFAULT_ENABLED_BY_CATEGORY = {
  easy_e_receipt: true,
  donation: true,
  insurance: false,
  investment_fund: false,
  other: true,
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function toSafeNumber(val, fallback = 0) {
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function normalizeCategoryKey(rawKey) {
  const cleaned = String(rawKey ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  if (ALLOWED_CATEGORY_SET.has(cleaned)) return cleaned;
  if (cleaned === 'easy_ereceipt' || cleaned === 'e_receipt') return 'easy_e_receipt';
  if (cleaned === 'donations') return 'donation';
  if (cleaned === 'life_insurance' || cleaned === 'health_insurance') return 'insurance';
  if (cleaned === 'rmf' || cleaned === 'ssf' || cleaned === 'thai_esg' || cleaned === 'fund') {
    return 'investment_fund';
  }
  return 'other';
}

function extractMyLedgerCategories(payload) {
  const aggregated = new Map();

  const addEntry = (rawCat, rawAmount, rawCount) => {
    const cat = normalizeCategoryKey(rawCat);
    const amount = toSafeNumber(rawAmount, 0);
    const count = Math.max(0, Math.floor(toSafeNumber(rawCount, 0)));
    const prev = aggregated.get(cat) ?? { net_amount: 0, item_count: 0 };
    aggregated.set(cat, {
      net_amount: Number((prev.net_amount + amount).toFixed(2)),
      item_count: prev.item_count + count,
    });
  };

  const processArray = (arr) => {
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const rawCat =
        item.tax_category ?? item.taxCategory ?? item.category ?? item.key ?? item.code;
      if (!rawCat) continue;
      const rawAmount =
        item.net_amount ??
        item.netAmount ??
        item.total_amount ??
        item.totalAmount ??
        item.amount ??
        item.total ??
        0;
      const rawCount =
        item.item_count ?? item.itemCount ?? item.count ?? item.transactions_count ?? 0;
      addEntry(rawCat, rawAmount, rawCount);
    }
  };

  const processMapObject = (obj) => {
    for (const [key, val] of Object.entries(obj)) {
      if (!ALLOWED_CATEGORY_SET.has(normalizeCategoryKey(key)) && typeof val !== 'object') {
        continue;
      }
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        const rawAmount =
          val.net_amount ??
          val.netAmount ??
          val.total_amount ??
          val.totalAmount ??
          val.amount ??
          val.total ??
          0;
        const rawCount =
          val.item_count ?? val.itemCount ?? val.count ?? val.transactions_count ?? 0;
        addEntry(key, rawAmount, rawCount);
      } else if (typeof val === 'number' || typeof val === 'string') {
        if (ALLOWED_CATEGORY_SET.has(String(key).trim().toLowerCase())) {
          addEntry(key, val, 0);
        }
      }
    }
  };

  if (Array.isArray(payload)) {
    processArray(payload);
    return aggregated;
  }

  if (payload && typeof payload === 'object') {
    const candidateArrays = [
      payload.categories,
      payload.items,
      payload.deductions,
      payload.summary,
      payload.data?.categories,
      payload.data?.items,
      payload.data?.deductions,
      payload.data?.summary,
      payload.data,
    ];

    for (const candidate of candidateArrays) {
      if (Array.isArray(candidate)) {
        processArray(candidate);
        return aggregated;
      }
    }

    const candidateMaps = [
      payload.by_category,
      payload.byCategory,
      payload.categories,
      payload.summary,
      payload.data?.by_category,
      payload.data?.categories,
      payload.data?.summary,
      payload.data,
      payload,
    ];

    for (const candidate of candidateMaps) {
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        const keys = Object.keys(candidate);
        if (keys.some((k) => ALLOWED_CATEGORY_SET.has(String(k).trim().toLowerCase()))) {
          processMapObject(candidate);
          return aggregated;
        }
      }
    }
  }

  return aggregated;
}

function extractMyLedgerWithholdingTax(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }

  const rawWht =
    payload.withholding_tax ??
    payload.withholdingTax ??
    payload.data?.withholding_tax ??
    payload.data?.withholdingTax ??
    null;

  if (!rawWht || typeof rawWht !== 'object' || Array.isArray(rawWht)) {
    return null;
  }

  const grossIncome = Number(
    toSafeNumber(rawWht.gross_income ?? rawWht.grossIncome ?? 0, 0).toFixed(2)
  );
  const whtAmount = Number(
    toSafeNumber(rawWht.wht_amount ?? rawWht.whtAmount ?? 0, 0).toFixed(2)
  );
  const itemCount = Math.max(
    0,
    Math.floor(toSafeNumber(rawWht.item_count ?? rawWht.itemCount ?? rawWht.count ?? 0, 0))
  );

  return {
    gross_income: grossIncome,
    wht_amount: whtAmount,
    item_count: itemCount,
  };
}

export async function handleSyncMyLedger(request, env) {
  const supabaseUrl = String(env?.SUPABASE_URL ?? env?.VITE_SUPABASE_URL ?? '')
    .trim()
    .replace(/\/+$/, '');
  const supabaseAnonKey = String(
    env?.SUPABASE_ANON_KEY ?? env?.VITE_SUPABASE_ANON_KEY ?? ''
  ).trim();
  const myLedgerApiUrl = String(env?.MY_LEDGER_API_URL ?? '')
    .trim()
    .replace(/\/+$/, '');
  // Support both INTEGRATION_API_KEY and MY_LEDGER_API_KEY server-side secrets
  const myLedgerApiKey = String(
    env?.INTEGRATION_API_KEY ?? env?.MY_LEDGER_API_KEY ?? ''
  ).trim();

  // 1. Validate Supabase Auth Bearer token
  const authHeader = request.headers.get('Authorization') ?? '';
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const accessToken = bearerMatch?.[1]?.trim() ?? '';

  if (!accessToken) {
    return jsonResponse({ ok: false, error: 'Unauthorized: missing Bearer access token' }, 401);
  }

  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse(
      { ok: false, error: 'Server configuration error: missing Supabase URL or Anon Key' },
      500
    );
  }

  // 2. Verify Supabase session via /auth/v1/user
  let userId = null;
  try {
    const authRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!authRes.ok) {
      return jsonResponse(
        { ok: false, error: 'Unauthorized: invalid or expired Supabase session' },
        401
      );
    }

    const userData = await authRes.json().catch(() => null);
    userId = userData?.id ?? null;
    if (!userId) {
      return jsonResponse({ ok: false, error: 'Unauthorized: unable to verify user identity' }, 401);
    }
  } catch (err) {
    console.error('Supabase Auth verification error:', err);
    return jsonResponse({ ok: false, error: 'ไม่สามารถตรวจสอบสิทธิ์ Supabase Auth ได้' }, 502);
  }

  // 3. Validate My Ledger server-side secrets
  if (!myLedgerApiUrl || !myLedgerApiKey) {
    return jsonResponse(
      {
        ok: false,
        error:
          'Server configuration error: กรุณาตั้งค่า MY_LEDGER_API_URL และ INTEGRATION_API_KEY (หรือ MY_LEDGER_API_KEY) ในฝั่ง Server',
      },
      500
    );
  }

  // 4. Parse requested tax_year (from JSON body or query string)
  const reqUrl = new URL(request.url);
  let rawYear = reqUrl.searchParams.get('year');
  if (!rawYear) {
    const body = await request.json().catch(() => null);
    rawYear = body?.year ?? body?.tax_year ?? null;
  }

  const taxYear = Math.floor(Number(rawYear));
  if (!Number.isFinite(taxYear) || taxYear < 2000 || taxYear > 2100) {
    return jsonResponse({ ok: false, error: 'กรุณาระบุปีภาษี (year) ให้ถูกต้อง เช่น 2026' }, 400);
  }

  // 5. Fetch tax summary from My Ledger Integration API (server-to-server)
  let externalCategories;
  let incomingWithholdingTax = null;
  try {
    const upstreamUrl = `${myLedgerApiUrl}/api/integration/tax-summary?year=${encodeURIComponent(
      String(taxYear)
    )}`;
    const upstreamRes = await fetch(upstreamUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${myLedgerApiKey}`,
        Accept: 'application/json',
      },
    });

    const rawText = await upstreamRes.text();
    let parsedJson = null;
    try {
      parsedJson = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsedJson = null;
    }

    if (!upstreamRes.ok) {
      const upstreamErr =
        parsedJson?.error ??
        parsedJson?.message ??
        `My Ledger API ตอบกลับผิดพลาด (HTTP ${upstreamRes.status})`;
      return jsonResponse(
        { ok: false, error: upstreamErr },
        upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502
      );
    }

    externalCategories = extractMyLedgerCategories(parsedJson);
    incomingWithholdingTax = extractMyLedgerWithholdingTax(parsedJson);
  } catch (err) {
    console.error('My Ledger fetch error:', err);
    return jsonResponse(
      { ok: false, error: 'ไม่สามารถเชื่อมต่อ My Ledger API ได้ในขณะนี้' },
      502
    );
  }

  // 6. Read existing rows for (user_id, source='my-ledger', tax_year) to preserve `is_enabled`
  const restHeaders = {
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };

  let existingByCategory = new Map();
  let existingWhtRow = null;
  try {
    const dedQueryUrl =
      `${supabaseUrl}/rest/v1/external_tax_deductions` +
      `?select=id,tax_category,is_enabled` +
      `&user_id=eq.${encodeURIComponent(userId)}` +
      `&source=eq.${encodeURIComponent(SOURCE_NAME)}` +
      `&tax_year=eq.${encodeURIComponent(String(taxYear))}`;

    const whtQueryUrl =
      `${supabaseUrl}/rest/v1/external_withholding_tax` +
      `?select=id,is_enabled` +
      `&user_id=eq.${encodeURIComponent(userId)}` +
      `&source=eq.${encodeURIComponent(SOURCE_NAME)}` +
      `&tax_year=eq.${encodeURIComponent(String(taxYear))}`;

    const [existingRes, existingWhtRes] = await Promise.all([
      fetch(dedQueryUrl, { method: 'GET', headers: restHeaders }),
      fetch(whtQueryUrl, { method: 'GET', headers: restHeaders }),
    ]);

    if (!existingRes.ok) {
      const errBody = await existingRes.text();
      return jsonResponse(
        {
          ok: false,
          error: `ไม่สามารถอ่านข้อมูลเดิมจาก external_tax_deductions ได้: ${errBody || existingRes.status}`,
        },
        502
      );
    }

    if (!existingWhtRes.ok) {
      const errBody = await existingWhtRes.text();
      return jsonResponse(
        {
          ok: false,
          error: `ไม่สามารถอ่านข้อมูลเดิมจาก external_withholding_tax ได้: ${errBody || existingWhtRes.status}`,
        },
        502
      );
    }

    const existingRows = await existingRes.json().catch(() => []);
    if (Array.isArray(existingRows)) {
      for (const row of existingRows) {
        if (row?.tax_category) {
          existingByCategory.set(row.tax_category, row);
        }
      }
    }

    const existingWhtRows = await existingWhtRes.json().catch(() => []);
    if (Array.isArray(existingWhtRows) && existingWhtRows.length > 0) {
      existingWhtRow = existingWhtRows[0];
    }
  } catch (err) {
    console.error('Supabase existing rows query error:', err);
    return jsonResponse(
      { ok: false, error: 'ไม่สามารถอ่านข้อมูลเดิมจาก Supabase ได้' },
      502
    );
  }

  // 7. Build UPSERT rows: update net_amount, item_count, synced_at while strictly preserving is_enabled
  const nowIso = new Date().toISOString();
  const categoriesToUpsert = new Set([
    ...externalCategories.keys(),
    ...existingByCategory.keys(),
  ]);

  const rowsToUpsert = [];
  for (const cat of ALLOWED_CATEGORIES) {
    if (!categoriesToUpsert.has(cat)) continue;

    const incoming = externalCategories.get(cat) ?? { net_amount: 0, item_count: 0 };
    const existing = existingByCategory.get(cat);
    const preservedEnabled =
      existing !== undefined
        ? Boolean(existing.is_enabled)
        : Boolean(DEFAULT_ENABLED_BY_CATEGORY[cat]);

    rowsToUpsert.push({
      user_id: userId,
      source: SOURCE_NAME,
      tax_year: taxYear,
      tax_category: cat,
      net_amount: incoming.net_amount,
      item_count: incoming.item_count,
      is_enabled: preservedEnabled,
      synced_at: nowIso,
    });
  }

  // 8. UPSERT into external_tax_deductions (skip if nothing to upsert)
  let savedRows = [];
  if (rowsToUpsert.length > 0) {
    try {
      const upsertUrl =
        `${supabaseUrl}/rest/v1/external_tax_deductions` +
        `?on_conflict=user_id,source,tax_year,tax_category`;

      const upsertRes = await fetch(upsertUrl, {
        method: 'POST',
        headers: {
          ...restHeaders,
          Prefer: 'resolution=merge-duplicates,return=representation',
        },
        body: JSON.stringify(rowsToUpsert),
      });

      if (!upsertRes.ok) {
        const errBody = await upsertRes.text();
        return jsonResponse(
          {
            ok: false,
            error: `ไม่สามารถบันทึกยอดซิงก์ลง Supabase ได้: ${errBody || upsertRes.status}`,
          },
          502
        );
      }

      savedRows = await upsertRes.json().catch(() => rowsToUpsert);
    } catch (err) {
      console.error('Supabase upsert error:', err);
      return jsonResponse(
        { ok: false, error: 'เกิดข้อผิดพลาดระหว่างบันทึกยอดซิงก์ลง Supabase' },
        502
      );
    }
  }

  // 9. UPSERT into external_withholding_tax (update gross_income, wht_amount, item_count, synced_at while preserving is_enabled)
  let savedWithholdingTax = null;
  if (incomingWithholdingTax || existingWhtRow) {
    const whtData = incomingWithholdingTax ?? {
      gross_income: 0,
      wht_amount: 0,
      item_count: 0,
    };
    const preservedWhtEnabled =
      existingWhtRow !== null ? Boolean(existingWhtRow.is_enabled) : true;

    const whtPayload = {
      user_id: userId,
      source: SOURCE_NAME,
      tax_year: taxYear,
      gross_income: whtData.gross_income,
      wht_amount: whtData.wht_amount,
      item_count: whtData.item_count,
      is_enabled: preservedWhtEnabled,
      synced_at: nowIso,
    };

    try {
      const whtUpsertUrl =
        `${supabaseUrl}/rest/v1/external_withholding_tax` +
        `?on_conflict=user_id,source,tax_year`;

      const whtUpsertRes = await fetch(whtUpsertUrl, {
        method: 'POST',
        headers: {
          ...restHeaders,
          Prefer: 'resolution=merge-duplicates,return=representation',
        },
        body: JSON.stringify([whtPayload]),
      });

      if (!whtUpsertRes.ok) {
        const errBody = await whtUpsertRes.text();
        return jsonResponse(
          {
            ok: false,
            error: `ไม่สามารถบันทึกยอดหัก ณ ที่จ่ายลง Supabase ได้: ${errBody || whtUpsertRes.status}`,
          },
          502
        );
      }

      const whtResultRows = await whtUpsertRes.json().catch(() => [whtPayload]);
      savedWithholdingTax = Array.isArray(whtResultRows)
        ? whtResultRows[0] ?? whtPayload
        : whtPayload;
    } catch (err) {
      console.error('Supabase withholding_tax upsert error:', err);
      return jsonResponse(
        { ok: false, error: 'เกิดข้อผิดพลาดระหว่างบันทึกยอดหัก ณ ที่จ่ายลง Supabase' },
        502
      );
    }
  }

  // 10. Unified 1-Click Sync: also sync 4-category gross incomes into external_tax_incomes
  let savedTaxIncomes = [];
  let taxIncomesError = null;
  try {
    const incomeSyncRes = await syncTaxIncomesForYear({
      supabaseUrl,
      supabaseAnonKey,
      accessToken,
      myLedgerApiUrl,
      integrationApiKey: myLedgerApiKey,
      taxYear,
    });
    savedTaxIncomes = incomeSyncRes.categories;
  } catch (err) {
    console.error('Unified sync tax-incomes error:', err);
    taxIncomesError = err?.message ?? 'ไม่สามารถซิงก์เงินได้ 4 หมวดจาก My Ledger ได้';
    return jsonResponse(
      {
        ok: false,
        error: taxIncomesError,
        tax_year: taxYear,
        synced_at: nowIso,
        synced_count: savedRows.length,
        rows: savedRows,
        withholding_tax: savedWithholdingTax,
      },
      err?.status ?? 502
    );
  }

  return jsonResponse(
    {
      ok: true,
      tax_year: taxYear,
      synced_at: nowIso,
      synced_count: savedRows.length,
      rows: savedRows,
      withholding_tax: savedWithholdingTax,
      tax_incomes_count: savedTaxIncomes.length,
      tax_incomes: savedTaxIncomes,
    },
    200
  );
}
