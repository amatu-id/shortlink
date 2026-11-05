// amatu-short — asks the short-link services that block browsers (no CORS) on behalf of the page.
//   GET ?s=isgd|vgd|tinyurl&url=<long url>[&alias=<code>]
// Header x-amatu = portal session token, checked with amt_status. Only the hosts below are ever called.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-amatu',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};
const SB = Deno.env.get('SUPABASE_URL')!, ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const OPEN = Deno.env.get('AMATU_SHORT_OPEN') === '1'; // test copy only
const out = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';

const q = encodeURIComponent;
const SERVICES: Record<string, { host: string; api: (u: string, a: string) => string }> = {
  isgd: { host: 'is.gd', api: (u, a) => `https://is.gd/create.php?format=simple&url=${q(u)}${a ? '&shorturl=' + q(a) : ''}` },
  vgd: { host: 'v.gd', api: (u, a) => `https://v.gd/create.php?format=simple&url=${q(u)}${a ? '&shorturl=' + q(a) : ''}` },
  tinyurl: { host: 'tinyurl.com', api: (u) => `https://tinyurl.com/api-create.php?url=${q(u)}` },
};

const sessions = new Map<string, number>();
async function signedIn(tok: string) {
  if (OPEN) return true;
  if (!tok) return false;
  if ((sessions.get(tok) || 0) > Date.now()) return true;
  const r = await fetch(`${SB}/rest/v1/rpc/amt_status`, {
    method: 'POST', headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_token: tok }),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.user) return false;
  sessions.set(tok, Date.now() + 10 * 60e3);
  return true;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const p = new URL(req.url).searchParams;
  if (!await signedIn(req.headers.get('x-amatu') || '')) return out({ error: 'Silakan masuk ke Portal AMATU dulu.' }, 401);
  const svc = SERVICES[p.get('s') || ''];
  const url = p.get('url') || '', alias = p.get('alias') || '';
  if (!svc) return out({ error: 'Layanan tidak dikenal.' }, 400);
  if (!/^https?:\/\/\S+$/i.test(url) || url.length > 4096) return out({ error: 'Link tidak valid.' }, 400);
  if (alias && !/^[A-Za-z0-9]{1,30}$/.test(alias)) return out({ error: 'Kode tidak valid.' }, 400);
  try {
    const r = await fetch(svc.api(url, alias), { headers: { 'User-Agent': UA, Accept: 'text/plain,*/*' }, signal: AbortSignal.timeout(10000) });
    const t = (await r.text()).trim();
    const m = t.match(/^https?:\/\/([^\/\s]+)\/([A-Za-z0-9_-]+)$/);
    if (r.ok && m && m[1] === svc.host) return out({ short: `https://${m[1]}/${m[2]}` });
    return out({ error: `${svc.host}: ${t.slice(0, 120).replace(/<[^>]*>/g, ' ').trim() || r.status}` }, 502);
  } catch (e) {
    return out({ error: `${svc.host}: ${(e as Error).message}` }, 502);
  }
});
