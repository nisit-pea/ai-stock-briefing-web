import { handleSyncMyLedger } from './myLedgerSync.js';
import { handleSyncCoopShares } from './coopSharesSync.js';
import { handleSyncTaxIncomes } from './taxIncomesSync.js';
import { handleSyncDividendsToLedger } from './dividendLedgerSync.js';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Server-side My Ledger unified tax sync endpoint (deductions + WHT + 4-category incomes)
    if (url.pathname === '/api/tax/sync-my-ledger') {
      if (request.method === 'POST') {
        return handleSyncMyLedger(request, env);
      }
      return jsonResponse({ ok: false, error: 'Method Not Allowed' }, 405);
    }

    // Server-side My Ledger 4-category tax incomes sync endpoint
    if (url.pathname === '/api/sync-tax-incomes') {
      if (request.method === 'POST') {
        return handleSyncTaxIncomes(request, env);
      }
      return jsonResponse({ ok: false, error: 'Method Not Allowed' }, 405);
    }

    // Server-side My Ledger coop shares sync endpoint
    if (url.pathname === '/api/sync-coop-shares') {
      if (request.method === 'POST') {
        return handleSyncCoopShares(request, env);
      }
      return jsonResponse({ ok: false, error: 'Method Not Allowed' }, 405);
    }

    // Server-side push Thai stock dividends to My Ledger endpoint
    if (url.pathname === '/api/sync-dividends-to-ledger') {
      if (request.method === 'POST') {
        return handleSyncDividendsToLedger(request, env);
      }
      return jsonResponse({ ok: false, error: 'Method Not Allowed' }, 405);
    }

    // Deprecated legacy endpoint: all Stock Portfolio CRUD writes now go directly to Supabase + RPC
    if (url.pathname === '/api/add-transaction') {
      return jsonResponse(
        {
          ok: false,
          error:
            'Endpoint /api/add-transaction has been retired. Portfolio writes now run directly against Supabase.',
        },
        410
      );
    }

    return env.ASSETS.fetch(request);
  },
};
