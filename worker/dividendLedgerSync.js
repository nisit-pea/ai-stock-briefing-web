const MIN_DIVIDEND_SYNC_DATE = '2026-01-01';
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_BANKS = new Set(['ไทยพานิชย์ สาขาพะเยา', 'กสิกรไทย']);

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function toPositiveAmount(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Number(num.toFixed(2));
}

function validateAndNormalizeItems(rawItems) {
  const validItems = [];
  const rejectedItems = [];
  const seenRefs = new Set();

  for (const item of Array.isArray(rawItems) ? rawItems : []) {
    if (!item || typeof item !== 'object') continue;

    const externalRefId = String(item.external_ref_id ?? item.id ?? '').trim();
    const symbol = String(item.symbol ?? '').trim().toUpperCase();
    const payDate = String(item.pay_date ?? item.payment_date ?? '').trim().slice(0, 10);
    const netAmountThb = toPositiveAmount(item.net_amount_thb ?? item.net_dividend_thb);
    const bankAccountName = String(item.bank_account_name ?? item.receive_bank ?? '').trim();
    const note = String(item.note ?? '').trim() || `ปันผลหุ้นไทย ${symbol}`;

    if (!externalRefId) {
      rejectedItems.push({ external_ref_id: '', status: 'failed', error: 'ไม่พบรหัสอ้างอิงรายการ (external_ref_id)' });
      continue;
    }
    if (seenRefs.has(externalRefId)) {
      continue;
    }
    if (!symbol) {
      rejectedItems.push({ external_ref_id: externalRefId, status: 'failed', error: 'ไม่พบชื่อหุ้น (symbol)' });
      continue;
    }
    if (!ISO_DATE_RE.test(payDate) || payDate < MIN_DIVIDEND_SYNC_DATE) {
      rejectedItems.push({
        external_ref_id: externalRefId,
        status: 'failed',
        error: `วันจ่าย (${payDate || '-'}) ต้องตั้งแต่ ${MIN_DIVIDEND_SYNC_DATE} เป็นต้นไป`,
      });
      continue;
    }
    if (netAmountThb === null) {
      rejectedItems.push({
        external_ref_id: externalRefId,
        status: 'failed',
        error: 'ยอดปันผลสุทธิ (net_amount_thb) ต้องมากกว่า 0',
      });
      continue;
    }
    if (!ALLOWED_BANKS.has(bankAccountName)) {
      rejectedItems.push({
        external_ref_id: externalRefId,
        status: 'failed',
        error: `บัญชีรับเงิน "${bankAccountName || '-'}" ไม่อยู่ในรายการที่รองรับ`,
      });
      continue;
    }

    seenRefs.add(externalRefId);
    validItems.push({
      external_ref_id: externalRefId,
      symbol,
      pay_date: payDate,
      net_amount_thb: netAmountThb,
      bank_account_name: bankAccountName,
      note,
    });
  }

  return { validItems, rejectedItems };
}

export async function handleSyncDividendsToLedger(request, env) {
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
  const integrationApiKey = String(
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
    console.error('Supabase Auth verification error (dividends-to-ledger):', err);
    return jsonResponse({ ok: false, error: 'ไม่สามารถตรวจสอบสิทธิ์ Supabase Auth ได้' }, 502);
  }

  // 3. Validate My Ledger server-side secrets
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

  // 4. Parse & validate incoming items
  const body = await request.json().catch(() => null);
  const rawItems = Array.isArray(body?.items)
    ? body.items
    : Array.isArray(body)
      ? body
      : body && typeof body === 'object' && body.external_ref_id
        ? [body]
        : [];

  if (rawItems.length === 0) {
    return jsonResponse({ ok: false, error: 'ไม่พบรายการปันผล (items) สำหรับส่งซิงก์' }, 400);
  }

  const { validItems, rejectedItems } = validateAndNormalizeItems(rawItems);
  if (validItems.length === 0) {
    return jsonResponse(
      {
        ok: false,
        error:
          rejectedItems[0]?.error ??
          'ไม่มีรายการปันผลที่ผ่านเงื่อนไข (ต้องเป็นวันจ่ายตั้งแต่ 2026-01-01, ยอดสุทธิ > 0 และเลือกบัญชีที่รองรับ)',
        summary: {
          inserted: 0,
          updated: 0,
          skipped: 0,
          failed: rejectedItems.length,
        },
        results: rejectedItems,
      },
      400
    );
  }

  // 5. Forward validated batch to My Ledger Integration API (server-to-server)
  try {
    const upstreamUrl = `${myLedgerApiUrl}/api/integration/dividends/upsert`;
    const upstreamRes = await fetch(upstreamUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${integrationApiKey}`,
        Accept: 'application/json',
      },
      body: JSON.stringify({ items: validItems }),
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
        `My Ledger Dividends API ตอบกลับผิดพลาด (HTTP ${upstreamRes.status})`;
      return jsonResponse(
        {
          ok: false,
          error: upstreamErr,
        },
        upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502
      );
    }

    const upstreamResults = Array.isArray(parsedJson?.results)
      ? parsedJson.results
      : Array.isArray(parsedJson?.data?.results)
        ? parsedJson.data.results
        : Array.isArray(parsedJson?.items)
          ? parsedJson.items
          : [];

    const combinedResults = [...upstreamResults, ...rejectedItems];

    const rawSummary = parsedJson?.summary ?? parsedJson?.data?.summary ?? null;
    let inserted = Number(rawSummary?.inserted ?? rawSummary?.created ?? 0);
    let updated = Number(rawSummary?.updated ?? 0);
    let skipped = Number(rawSummary?.skipped ?? rawSummary?.unchanged ?? 0);
    let failed = Number(rawSummary?.failed ?? rawSummary?.errors ?? 0) + rejectedItems.length;

    if (!rawSummary && combinedResults.length > 0) {
      inserted = 0;
      updated = 0;
      skipped = 0;
      failed = 0;
      for (const r of combinedResults) {
        const st = String(r?.status ?? '').trim().toLowerCase();
        if (st === 'inserted' || st === 'created') inserted += 1;
        else if (st === 'updated') updated += 1;
        else if (st === 'skipped' || st === 'unchanged') skipped += 1;
        else if (st === 'failed' || st === 'error' || r?.error) failed += 1;
      }
    }

    return jsonResponse(
      {
        ok: true,
        synced_at: new Date().toISOString(),
        summary: {
          inserted: Number.isFinite(inserted) ? inserted : 0,
          updated: Number.isFinite(updated) ? updated : 0,
          skipped: Number.isFinite(skipped) ? skipped : 0,
          failed: Number.isFinite(failed) ? failed : 0,
        },
        results: combinedResults,
      },
      200
    );
  } catch (err) {
    console.error('My Ledger dividends upsert fetch error:', err);
    return jsonResponse(
      { ok: false, error: 'ไม่สามารถเชื่อมต่อ My Ledger API ได้ในขณะนี้' },
      502
    );
  }
}
