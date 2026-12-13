import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { handleSyncMyLedger } from './worker/myLedgerSync.js';

function devMyLedgerApiPlugin(env) {
  return {
    name: 'dev-my-ledger-api',
    configureServer(server) {
      server.middlewares.use('/api/tax/sync-my-ledger', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: 'Method Not Allowed' }));
          return;
        }

        try {
          const chunks = [];
          for await (const chunk of req) {
            chunks.push(chunk);
          }
          const rawBody = Buffer.concat(chunks).toString('utf8');
          const host = req.headers.host || 'localhost:5173';
          const fullUrl = `http://${host}${req.originalUrl || req.url || '/api/tax/sync-my-ledger'}`;

          const webRequest = new Request(fullUrl, {
            method: 'POST',
            headers: {
              Authorization: req.headers.authorization || '',
              'Content-Type': req.headers['content-type'] || 'application/json',
            },
            body: rawBody || '{}',
          });

          const webResponse = await handleSyncMyLedger(webRequest, env);
          res.statusCode = webResponse.status;
          webResponse.headers.forEach((value, key) => {
            res.setHeader(key, value);
          });
          res.end(await webResponse.text());
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              ok: false,
              error: err?.message || 'Internal Server Error',
            })
          );
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Server-only env (includes MY_LEDGER_API_URL & MY_LEDGER_API_KEY without exposing to client bundle)
  const serverEnv = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react(), tailwindcss(), devMyLedgerApiPlugin(serverEnv)],
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-supabase': ['@supabase/supabase-js'],
            'vendor-recharts': ['recharts'],
            'vendor-icons': ['lucide-react'],
          },
        },
      },
    },
  };
});
