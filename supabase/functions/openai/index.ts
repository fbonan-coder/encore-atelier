// Edge Function "openai": forwards the app's OpenAI calls with the server-side key.
// The browser never sees OPENAI_API_KEY. Only signed-in users can call it, and only these endpoints:
//   images/edits (try-on, photo clean-up), images/generations (AI pieces), chat/completions (photo analysis).
// Deploy:  via the Supabase MCP tool (deploy_edge_functions)
// Secret:  OPENAI_API_KEY, set through the same MCP tooling
import { createClient } from 'npm:@supabase/supabase-js@2';

const ALLOWED = new Set(['images/edits', 'images/generations', 'chat/completions']);
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, message: string) =>
  new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, 'Method not allowed');

  const path = new URL(req.url).pathname.replace(/^.*\/openai\/?/, '');
  if (!ALLOWED.has(path)) return json(404, 'Unknown endpoint: ' + path);

  // the caller must be signed in
  const auth = req.headers.get('Authorization') || '';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  });
  const { data, error } = await sb.auth.getUser();
  if (error || !data.user) return json(401, 'Please sign in again.');

  const key = Deno.env.get('OPENAI_API_KEY');
  if (!key) return json(500, 'OPENAI_API_KEY is not set on the server (supabase secrets set OPENAI_API_KEY=…).');

  // the body is forwarded untouched: JSON, or multipart/form-data with its boundary
  const headers: Record<string, string> = { Authorization: 'Bearer ' + key };
  const ct = req.headers.get('Content-Type');
  if (ct) headers['Content-Type'] = ct;
  const res = await fetch('https://api.openai.com/v1/' + path, { method: 'POST', headers, body: await req.arrayBuffer() });
  return new Response(res.body, {
    status: res.status,
    headers: { ...CORS, 'Content-Type': res.headers.get('Content-Type') || 'application/json' },
  });
});
