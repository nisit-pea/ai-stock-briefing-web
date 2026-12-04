function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function handleAddTransaction(request, env) {
  const supabaseUrl = String(env?.VITE_SUPABASE_URL ?? env?.SUPABASE_URL ?? '')
    .trim()
    .replace(/\/+$/, '');
  const supabaseAnonKey = String(
    env?.VITE_SUPABASE_ANON_KEY ?? env?.SUPABASE_ANON_KEY ?? ''
  ).trim();
  const gasWebAppUrl = String(env?.GAS_WEBAPP_URL ?? '').trim();
  const apiSecretToken = String(env?.API_SECRET_TOKEN ?? '').trim();

  // 1. Validate Authorization Bearer header
  const authHeader = request.headers.get('Authorization') ?? '';
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const accessToken = bearerMatch?.[1]?.trim() ?? '';

  if (!accessToken) {
    return jsonResponse(
      { ok: false, error: 'Unauthorized: missing Bearer access token' },
      401
    );
  }

  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse(
      {
        ok: false,
        error:
          'Server configuration error: missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY',
      },
      500
    );
  }

  // 2. Verify Supabase session token via /auth/v1/user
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
        { ok: false, error: 'Unauthorized: invalid or expired session token' },
        401
      );
    }

    const userData = await authRes.json().catch(() => null);
    if (!userData?.id) {
      return jsonResponse(
        { ok: false, error: 'Unauthorized: unable to verify user identity' },
        401
      );
    }
  } catch (authErr) {
    console.error('Supabase Auth verification error:', authErr);
    return jsonResponse(
      { ok: false, error: 'Failed to verify authentication with Supabase' },
      502
    );
  }

  // 3. Validate Google Apps Script proxy secrets from Cloudflare Worker env
  if (!gasWebAppUrl || !apiSecretToken) {
    return jsonResponse(
      {
        ok: false,
        error:
          'Server configuration error: missing GAS_WEBAPP_URL or API_SECRET_TOKEN',
      },
      500
    );
  }

  // 4. Parse incoming JSON body safely
  let requestBody;
  try {
    requestBody = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON request body' }, 400);
  }

  if (
    !requestBody ||
    typeof requestBody !== 'object' ||
    Array.isArray(requestBody)
  ) {
    return jsonResponse(
      { ok: false, error: 'Request body must be a JSON object' },
      400
    );
  }

  // 5. Attach server-side API_SECRET_TOKEN and forward to Google Apps Script (supports 302 redirects)
  const upstreamPayload = {
    ...requestBody,
    token: apiSecretToken,
  };

  try {
    const gasRes = await fetch(gasWebAppUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(upstreamPayload),
      redirect: 'follow',
    });

    const rawText = await gasRes.text();
    let parsedData = null;
    try {
      parsedData = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsedData = null;
    }

    if (!gasRes.ok) {
      return jsonResponse(
        {
          ok: false,
          error:
            parsedData?.error ??
            parsedData?.message ??
            `Google Apps Script request failed (HTTP ${gasRes.status})`,
        },
        gasRes.status >= 400 && gasRes.status < 600 ? gasRes.status : 502
      );
    }

    if (!parsedData || typeof parsedData !== 'object') {
      return jsonResponse(
        {
          ok: false,
          error: 'Google Apps Script returned a non-JSON response',
        },
        502
      );
    }

    const upstreamFailed =
      parsedData?.ok === false ||
      parsedData?.success === false ||
      String(parsedData?.status ?? '').toLowerCase() === 'error';

    if (upstreamFailed) {
      return jsonResponse(
        {
          ok: false,
          ...parsedData,
          error:
            parsedData?.error ??
            parsedData?.message ??
            'ไม่สามารถบันทึกข้อมูลเข้า Google Sheets ได้',
        },
        400
      );
    }

    return jsonResponse({ ok: true, ...parsedData }, 200);
  } catch (upstreamErr) {
    console.error('GAS proxy fetch error:', upstreamErr);
    return jsonResponse(
      {
        ok: false,
        error: 'ไม่สามารถเชื่อมต่อ Google Apps Script Web App ได้ในขณะนี้',
      },
      502
    );
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/add-transaction') {
      if (request.method === 'POST') {
        return handleAddTransaction(request, env);
      }
      return jsonResponse({ ok: false, error: 'Method Not Allowed' }, 405);
    }

    return env.ASSETS.fetch(request);
  },
};
