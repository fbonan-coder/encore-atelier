// Edge Function "openai": forwards the app's OpenAI calls with the server-side key.
// The browser never sees OPENAI_API_KEY. Only signed-in users can call it, within a daily limit, and only these endpoints:
//   images/edits (try-on, photo clean-up), images/generations (AI pieces), chat/completions (photo analysis).
// Deploy:  via the Supabase MCP tool (deploy_edge_functions)
// Secret:  OPENAI_API_KEY, set through the same MCP tooling
import { createClient } from 'npm:@supabase/supabase-js@2';

const ALLOWED = new Set(['images/edits', 'images/generations', 'chat/completions']);
const MAX_BODY = 30 * 1024 * 1024;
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

  const headers: Record<string, string> = { Authorization: 'Bearer ' + key };
  const ct = req.headers.get('Content-Type') || '';
  if (ct) headers['Content-Type'] = ct;
  const body = await req.arrayBuffer();
  if (body.byteLength > MAX_BODY) return json(413, 'Image trop lourde.');

  // how many images are asked for (JSON or multipart/form-data)
  const isImage = path.startsWith('images/');
  let n = 1;
  try {
    if (isImage) {
      const parsed = ct.includes('json')
        ? JSON.parse(new TextDecoder().decode(body)).n
        : (await new Response(body, { headers: { 'Content-Type': ct } }).formData()).get('n');
      n = Math.floor(Number(parsed ?? 1));
    } else if (Number(JSON.parse(new TextDecoder().decode(body)).n ?? 1) !== 1) return json(400, 'Demande refusée.');
  } catch (_) {
    return json(400, 'Demande illisible.');
  }
  if (!(n >= 1 && n <= 4)) return json(400, 'Demande refusée.');

  // daily limits (migration 20261223150000_securite.sql); without them, no call is made
  const quota = await sb.rpc('ai_take', { p_kind: isImage ? 'image' : 'analyse', p_n: n });
  if (quota.error) return json(500, 'Limites d’utilisation indisponibles : appliquez la migration « securite ».');
  if (quota.data) return json(402, quota.data);

  // the body is forwarded untouched
  const res = await fetch('https://api.openai.com/v1/' + path, { method: 'POST', headers, body });
  return new Response(res.body, {
    status: res.status,
    headers: { ...CORS, 'Content-Type': res.headers.get('Content-Type') || 'application/json' },
  });
});
