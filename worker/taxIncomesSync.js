const SOURCE_NAME = 'my-ledger';

export const TAX_INCOME_CATEGORIES = [
  'เงินเดือน',
  'เงินช่วยเหลือค่าไฟ',
  'ค่าช่วยเหลือบุตร',
  'โบนัสประจำปี',
];

const CATEGORY_ALIAS_MAP = new Map([
  ['เงินเดือน', 'เงินเดือน'],
  ['salary', 'เงินเดือน'],
  ['เงินช่วยเหลือค่าไฟ', 'เงินช่วยเหลือค่าไฟ'],
  ['ค่าไฟ', 'เงินช่วยเหลือค่าไฟ'],
  ['electricity_allowance', 'เงินช่วยเหลือค่าไฟ'],
  ['utility_allowance', 'เงินช่วยเหลือค่าไฟ'],
  ['ค่าช่วยเหลือบุตร', 'ค่าช่วยเหลือบุตร'],
  ['child_allowance', 'ค่าช่วยเหลือบุตร'],
  ['โบนัสประจำปี', 'โบนัสประจำปี'],
  ['โบนัส', 'โบนัสประจำปี'],
  ['annual_bonus', 'โบนัสประจำปี'],
  ['bonus', 'โบนัสประจำปี'],
]);

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function toSafeAmount(val, fallback = 0) {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Number(num.toFixed(2));
}

function toSafeCount(val, fallback = 0) {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.floor(num);
}

function resolveCategoryName(rawName) {
  const cleaned = String(rawName ?? '').trim();
  if (!cleaned) return null;
  if (CATEGORY_ALIAS_MAP.has(cleaned)) return CATEGORY_ALIAS_MAP.get(cleaned);
  const lower = cleaned.toLowerCase().replace(/[\s-]+/g, '_');
  return CATEGORY_ALIAS_MAP.get(lower) ?? null;
}

function parseMonthNumber(rawMonth) {
  if (rawMonth === null || rawMonth === undefined) return null;
  if (typeof rawMonth === 'number') {
    const m = Math.floor(rawMonth);
    return m >= 1 && m <= 12 ? m : null;
  }
  const str = String(rawMonth).trim();
  if (!str) return null;
  // Support "2026-03" or "03" or "3"
  const ymMatch = str.match(/^\d{4}-(\d{1,2})/);
  if (ymMatch) {
    const m = Number(ymMatch[1]);
    return m >= 1 && m <= 12 ? m : null;
  }
  const num = Number(str);
  if (Number.isFinite(num)) {
    const m = Math.floor(num);
    return m >= 1 && m <= 12 ? m : null;
  }
  return null;
}

function normalizeMonthlyBreakdown(rawBreakdown) {
  const byMonth = new Map();

  const addMonthEntry = (monthNum, entry) => {
    if (!monthNum || monthNum < 1 || monthNum > 12) return;
    const gross = toSafeAmount(
      entry?.gross_income_thb ??
        entry?.grossIncomeThb ??
        entry?.gross_income ??
        entry?.grossIncome ??
        entry?.gross ??
        entry?.amount_thb ??
        entry?.amount ??
        0,
      0
    );
    const wht = toSafeAmount(
      entry?.wht_amount_thb ??
        entry?.whtAmountThb ??
        entry?.wht_amount ??
        entry?.whtAmount ??
        entry?.wht ??
        0,
      0
    );
    const count = toSafeCount(
      entry?.item_count ?? entry?.itemCount ?? entry?.count ?? 0,
      0
    );

    const prev = byMonth.get(monthNum) ?? {
      month: monthNum,
      gross_income_thb: 0,
      wht_amount_thb: 0,
      item_count: 0,
    };
    byMonth.set(monthNum, {
      month: monthNum,
      gross_income_thb: Number((prev.gross_income_thb + gross).toFixed(2)),
      wht_amount_thb: Number((prev.wht_amount_thb + wht).toFixed(2)),
      item_count: prev.item_count + count,
    });
  };

  if (Array.isArray(rawBreakdown)) {
    for (const item of rawBreakdown) {
      if (!item || typeof item !== 'object') continue;
      const monthNum = parseMonthNumber(item.month ?? item.month_num ?? item.ym ?? item.period);
      addMonthEntry(monthNum, item);
    }
  } else if (rawBreakdown && typeof rawBreakdown === 'object') {
    for (const [key, val] of Object.entries(rawBreakdown)) {
      const monthNum = parseMonthNumber(key);
      if (!monthNum) continue;
      if (val && typeof val === 'object') {
        addMonthEntry(monthNum, val);
      } else {
        addMonthEntry(monthNum, { gross_income_thb: val });
      }
    }
  }

  return Array.from(byMonth.values()).sort((a, b) => a.month - b.month);
}

function extractIncomeCategories(payload) {
  const byCategory = new Map();

  const recordCategory = (rawName, entry) => {
    const canonical = resolveCategoryName(rawName);
    if (!canonical) return;

    const monthly = normalizeMonthlyBreakdown(
      entry?.monthly_breakdown ?? entry?.monthlyBreakdown ?? entry?.months ?? entry?.monthly ?? []
    );

    const rawGross =
      entry?.gross_income_thb ??
      entry?.grossIncomeThb ??
      entry?.gross_income ??
      entry?.grossIncome ??
      entry?.total_gross_thb ??
      entry?.total_amount_thb ??
      entry?.amount_thb ??
      entry?.amount;

    const rawWht =
      entry?.wht_amount_thb ??
      entry?.whtAmountThb ??
      entry?.wht_amount ??
      entry?.whtAmount ??
      entry?.total_wht_thb ??
      entry?.wht;

    const rawCount =
      entry?.item_count ?? entry?.itemCount ?? entry?.count ?? entry?.transactions_count;

    const grossFromMonthly = monthly.reduce((acc, m) => acc + m.gross_income_thb, 0);
    const whtFromMonthly = monthly.reduce((acc, m) => acc + m.wht_amount_thb, 0);
    const countFromMonthly = monthly.reduce((acc, m) => acc + m.item_count, 0);

    const grossIncomeThb =
      rawGross !== undefined && rawGross !== null
        ? toSafeAmount(rawGross, 0)
        : Number(grossFromMonthly.toFixed(2));
    const whtAmountThb =
      rawWht !== undefined && rawWht !== null
        ? toSafeAmount(rawWht, 0)
        : Number(whtFromMonthly.toFixed(2));
    const itemCount =
      rawCount !== undefined && rawCount !== null
        ? toSafeCount(rawCount, 0)
        : countFromMonthly;

    byCategory.set(canonical, {
      category_name: canonical,
      gross_income_thb: grossIncomeThb,
      wht_amount_thb: whtAmountThb,
      item_count: itemCount,
      monthly_breakdown: monthly,
    });
  };

  const processArray = (arr) => {
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const rawName =
        item.category_name ??
        item.categoryName ??
        item.name ??
        item.category ??
        item.label ??
        item.key;
      recordCategory(rawName, item);
    }
  };

  const processMap = (obj) => {
    for (const [key, val] of Object.entries(obj)) {
      if (!resolveCategoryName(key)) continue;
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        recordCategory(key, val);
      } else {
        recordCategory(key, { gross_income_thb: val });
      }
    }
  };

  if (Array.isArray(payload)) {
    processArray(payload);
    return byCategory;
  }

  if (payload && typeof payload === 'object') {
    const candidateArrays = [
      payload.categories,
      payload.incomes,
      payload.items,
      payload.data?.categories,
      payload.data?.incomes,
      payload.data?.items,
      payload.data,
    ];
    for (const candidate of candidateArrays) {
      if (Array.isArray(candidate)) {
        processArray(candidate);
        return byCategory;
      }
    }

    const candidateMaps = [
      payload.categories,
      payload.by_category,
      payload.incomes,
      payload.data?.categories,
      payload.data?.by_category,
      payload.data,
      payload,
    ];
    for (const candidate of candidateMaps) {
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        const keys = Object.keys(candidate);
        if (keys.some((k) => Boolean(resolveCategoryName(k)))) {
          processMap(candidate);
          return byCategory;
        }
      }
    }
  }

  return byCategory;
}

/**
 * Shared server-side routine that fetches annual 4-category gross incomes from My Ledger
 * and upserts YTD values into `external_tax_incomes` while strictly preserving `is_enabled`.
 */
export async function syncTaxIncomesForYear({
  supabaseUrl,
  supabaseAnonKey,
  accessToken,
  myLedgerApiUrl,
  integrationApiKey,
  taxYear,
}) {
  // 1. Fetch 4-category tax incomes from My Ledger Integration API
  const upstreamUrl = `${myLedgerApiUrl}/api/integration/tax-incomes?year=${encodeURIComponent(
    String(taxYear)
  )}`;
  const upstreamRes = await fetch(upstreamUrl, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${integrationApiKey}`,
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
      `My Ledger Tax Incomes API ตอบกลับผิดพลาด (HTTP ${upstreamRes.status})`;
    const err = new Error(upstreamErr);
    err.status =
      upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502;
    throw err;
  }

  const incomingByCategory = extractIncomeCategories(parsedJson);

  // 2. Read existing rows for (tax_year, source='my-ledger') to preserve `is_enabled`
  const restHeaders = {
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };

  const queryUrl =
    `${supabaseUrl}/rest/v1/external_tax_incomes` +
    `?select=id,category_name,is_enabled` +
    `&tax_year=eq.${encodeURIComponent(String(taxYear))}` +
    `&source=eq.${encodeURIComponent(SOURCE_NAME)}`;

  const existingRes = await fetch(queryUrl, { method: 'GET', headers: restHeaders });
  if (!existingRes.ok) {
    const errBody = await existingRes.text();
    const err = new Error(
      `ไม่สามารถอ่านข้อมูลเดิมจาก external_tax_incomes ได้: ${errBody || existingRes.status}`
    );
    err.status = 502;
    throw err;
  }

  const existingByCategory = new Map();
  const existingRows = await existingRes.json().catch(() => []);
  if (Array.isArray(existingRows)) {
    for (const row of existingRows) {
      if (row?.category_name) {
        existingByCategory.set(row.category_name, row);
      }
    }
  }

  // 3. Build UPSERT payload for all 4 categories (overwrite YTD latest values, preserve is_enabled)
  const nowIso = new Date().toISOString();
  const rowsToUpsert = TAX_INCOME_CATEGORIES.map((categoryName) => {
    const incoming = incomingByCategory.get(categoryName) ?? {
      category_name: categoryName,
      gross_income_thb: 0,
      wht_amount_thb: 0,
      item_count: 0,
      monthly_breakdown: [],
    };
    const existing = existingByCategory.get(categoryName);
    const preservedEnabled = existing !== undefined ? Boolean(existing.is_enabled) : true;

    return {
      tax_year: taxYear,
      source: SOURCE_NAME,
      category_name: categoryName,
      gross_income_thb: incoming.gross_income_thb,
      wht_amount_thb: incoming.wht_amount_thb,
      item_count: incoming.item_count,
      monthly_breakdown: incoming.monthly_breakdown,
      is_enabled: preservedEnabled,
      synced_at: nowIso,
      updated_at: nowIso,
    };
  });

  const upsertUrl =
    `${supabaseUrl}/rest/v1/external_tax_incomes` +
    `?on_conflict=tax_year,source,category_name`;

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
    const err = new Error(
      `ไม่สามารถบันทึกข้อมูลเงินได้ 4 หมวดลง external_tax_incomes ได้: ${errBody || upsertRes.status}`
    );
    err.status = 502;
    throw err;
  }

  const savedRows = await upsertRes.json().catch(() => rowsToUpsert);
  return {
    synced_at: nowIso,
    categories: Array.isArray(savedRows) ? savedRows : rowsToUpsert,
  };
}

export async function handleSyncTaxIncomes(request, env) {
  const supabaseUrl = String(env?.SUPABASE_URL ?? env?.VITE_SUPABASE_URL ?? '')
    .trim()
    .replace(/\/+$/, '');
  const supabaseAnonKey = String(
    env?.SUPABASE_ANON_KEY ?? env?.VITE_SUPABASE_ANON_KEY ?? ''
  ).trim();
  const myLedgerApiUrl = String(env?.MY_LEDGER_API_URL ?? '')
    .trim()
    .replace(/\/+$/, '');
  const integrationApiKey = String(
    env?.INTEGRATION_API_KEY ?? env?.MY_LEDGER_API_KEY ?? ''
  ).trim();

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
    if (!userData?.id) {
      return jsonResponse({ ok: false, error: 'Unauthorized: unable to verify user identity' }, 401);
    }
  } catch (err) {
    console.error('Supabase Auth verification error (tax-incomes):', err);
    return jsonResponse({ ok: false, error: 'ไม่สามารถตรวจสอบสิทธิ์ Supabase Auth ได้' }, 502);
  }

  if (!myLedgerApiUrl || !integrationApiKey) {
    return jsonResponse(
      {
        ok: false,
        error:
          'Server configuration error: กรุณาตั้งค่า MY_LEDGER_API_URL และ INTEGRATION_API_KEY (หรือ MY_LEDGER_API_KEY) ในฝั่ง Server',
      },
      500
    );
  }

  const reqUrl = new URL(request.url);
  let rawYear = reqUrl.searchParams.get('year') ?? reqUrl.searchParams.get('tax_year');
  if (!rawYear) {
    const body = await request.json().catch(() => null);
    rawYear = body?.tax_year ?? body?.year ?? null;
  }

  const taxYear = Math.floor(Number(rawYear));
  if (!Number.isFinite(taxYear) || taxYear < 2000 || taxYear > 2100) {
    return jsonResponse({ ok: false, error: 'กรุณาระบุปีภาษี (tax_year) ให้ถูกต้อง เช่น 2026' }, 400);
  }

  try {
    const result = await syncTaxIncomesForYear({
      supabaseUrl,
      supabaseAnonKey,
      accessToken,
      myLedgerApiUrl,
      integrationApiKey,
      taxYear,
    });
    return jsonResponse(
      {
        ok: true,
        tax_year: taxYear,
        synced_at: result.synced_at,
        count: result.categories.length,
        categories: result.categories,
      },
      200
    );
  } catch (err) {
    console.error('My Ledger tax-incomes sync error:', err);
    return jsonResponse(
      { ok: false, error: err?.message ?? 'ไม่สามารถซิงก์เงินได้ 4 หมวดจาก My Ledger ได้' },
      err?.status ?? 502
    );
  }
}
