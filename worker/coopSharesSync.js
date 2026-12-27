const MIN_COOP_SYNC_DATE = '2026-12-01';
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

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

function extractRawItems(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];

  const candidates = [
    payload.items,
    payload.transactions,
    payload.records,
    payload.data?.items,
    payload.data?.transactions,
    payload.data?.records,
    payload.data,
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate;
  }

  return [];
}

function normalizeAndValidateItems(rawItems) {
  const seenIds = new Set();
  const validItems = [];

  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;

    const rawId = item.id ?? item.external_ref_id ?? item.ref_id ?? '';
    const id = String(rawId).trim();
    if (!id || seenIds.has(id)) continue;

    const rawDate = item.tx_date ?? item.date ?? item.transaction_date ?? '';
    const txDate = String(rawDate).trim().slice(0, 10);
    if (!ISO_DATE_RE.test(txDate) || txDate < MIN_COOP_SYNC_DATE) continue;

    const amountThb = toPositiveAmount(
      item.amount_thb ?? item.amount ?? item.net_amount ?? item.total_amount_thb
    );
    if (amountThb === null) continue;

    const rawNote = item.note ?? item.description ?? item.memo ?? '';
    const note = String(rawNote).trim() || 'ซิงก์จาก My Ledger';

    seenIds.add(id);
    validItems.push({
      id,
      tx_date: txDate,
      amount_thb: amountThb,
      note,
    });
  }

  return validItems.sort((a, b) => a.tx_date.localeCompare(b.tx_date));
}

export async function handleSyncCoopShares(request, env) {
  const supabaseUrl = String(env?.SUPABASE_URL ?? env?.VITE_SUPABASE_URL ?? '')
    .trim()
    .replace(/\/+$/, '');
  const supabaseAnonKey = String(
    env?.SUPABASE_ANON_KEY ?? env?.VITE_SUPABASE_ANON_KEY ?? ''
  ).trim();
  const myLedgerApiUrl = String(env?.MY_LEDGER_API_URL ?? '')
    .trim()
    .replace(/\/+$/, '');
  // Support both INTEGRATION_API_KEY and existing MY_LEDGER_API_KEY server-side secrets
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
    console.error('Supabase Auth verification error (coop-shares):', err);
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

  // 4. Fetch coop shares transactions from My Ledger Integration API (server-to-server)
  try {
    const upstreamUrl = `${myLedgerApiUrl}/api/integration/coop-shares?from=${encodeURIComponent(
      MIN_COOP_SYNC_DATE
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
        `My Ledger API ตอบกลับผิดพลาด (HTTP ${upstreamRes.status})`;
      return jsonResponse(
        { ok: false, error: upstreamErr },
        upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502
      );
    }

    const rawItems = extractRawItems(parsedJson);
    const items = normalizeAndValidateItems(rawItems);

    return jsonResponse(
      {
        ok: true,
        from: MIN_COOP_SYNC_DATE,
        synced_at: new Date().toISOString(),
        count: items.length,
        items,
      },
      200
    );
  } catch (err) {
    console.error('My Ledger coop-shares fetch error:', err);
    return jsonResponse(
      { ok: false, error: 'ไม่สามารถเชื่อมต่อ My Ledger API ได้ในขณะนี้' },
      502
    );
  }
}
