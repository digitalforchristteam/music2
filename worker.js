// Small server: contact email, YouTube feed, security headers.
const json = (d, status = 200, h = {}) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json', ...h } });
const config = async (env, origin) => (await env.ASSETS.fetch(new Request(origin + '/_config.json'))).json();

async function contact(req, env, origin) {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (req.headers.get('origin') !== origin) return json({ error: 'Not allowed' }, 403);
  if (!env.RESEND_API_KEY) return json({ fallback: true }); // browser uses FormSubmit instead
  const d = await req.json().catch(() => null);
  if (!d) return json({ error: 'Invalid request' }, 400);
  if (d._honey) return json({ ok: true });
  const get = (k, n) => String(d[k] || '').trim().slice(0, n);
  const f = { Category: get('category', 80), Name: get('name', 100), Email: get('email', 150), Company: get('company', 120), Role: get('role', 100), Country: get('country', 80), Subject: get('subject', 150), Message: get('message', 5000) };
  if (!f.Name || !f.Subject || !f.Message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.Email) || !d.consent) return json({ error: 'Please complete the required fields.' }, 400);
  if (env.TURNSTILE_SECRET_KEY) {
    const body = new FormData();
    body.append('secret', env.TURNSTILE_SECRET_KEY);
    body.append('response', d['cf-turnstile-response'] || '');
    const v = await (await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body })).json();
    if (!v.success) return json({ error: 'Spam check failed. Please try again.' }, 400);
  }
  const { email } = await config(env, origin);
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: env.FROM_EMAIL || 'Website enquiry <onboarding@resend.dev>', to: [email], reply_to: f.Email,
      subject: `[${f.Category}] ${f.Subject}`.replace(/[\r\n]/g, ' '),
      text: Object.entries(f).map(([k, v]) => `${k}: ${v || '-'}`).join('\n\n') + '\n\nConsent to be contacted: yes'
    })
  });
  return r.ok ? json({ ok: true }) : json({ error: 'The message could not be sent.' }, 502);
}

let memo = { at: 0, key: '', videos: [] };
async function youtube(env, origin) {
  const { youtube: y = {} } = await config(env, origin);
  if (!env.YOUTUBE_API_KEY || !y.channel) return json({ configured: false, videos: [] });
  const hidden = String(y.hiddenIds || '').split(/[\s,]+/);
  if (memo.key !== y.channel || Date.now() - memo.at > 3600e3) {
    const get = async u => (await fetch(u + '&key=' + env.YOUTUBE_API_KEY, { cf: { cacheTtl: 3600, cacheEverything: true } })).json();
    const api = 'https://www.googleapis.com/youtube/v3/';
    let id = (y.channel.match(/UC[\w-]{22}/) || [])[0];
    if (!id) {
      const handle = (y.channel.match(/@[\w.-]+/) || [y.channel])[0];
      id = (await get(`${api}channels?part=id&forHandle=${encodeURIComponent(handle)}`)).items?.[0]?.id;
    }
    if (!id) return json({ configured: true, videos: [], error: 'Channel not found' });
    const list = await get(`${api}playlistItems?part=snippet,status&maxResults=24&playlistId=UU${id.slice(2)}`);
    if (!list.items) return json({ configured: true, videos: [], error: list.error?.message || 'YouTube unavailable' });
    memo = { at: Date.now(), key: y.channel, videos: list.items.filter(i => i.status?.privacyStatus === 'public').map(i => ({ id: i.snippet.resourceId.videoId, title: i.snippet.title })) };
  }
  return json({ configured: true, videos: memo.videos.filter(v => !hidden.includes(v.id)) }, 200, { 'cache-control': 'public, max-age=900' });
}

// Latest articles from the Substack feed, cached for an hour.
let news = { at: 0, key: '', posts: [] };
const decode = t => String(t || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&#(x?)([0-9a-f]+);/gi, (m, x, n) => { const code = parseInt(n, x ? 16 : 10); return code <= 0x10ffff ? String.fromCodePoint(code) : m; })
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
export function parseFeed(xml) {
  return (xml.match(/<item>[\s\S]*?<\/item>/g) || []).map(item => {
    const tag = n => decode((item.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`)) || [])[1]);
    const image = decode((item.match(/<enclosure[^>]*url="([^"]+)"[^>]*type="image/) || item.match(/<img[^>]*src="([^"]+)"/) || [])[1]);
    return { title: tag('title'), link: tag('link'), date: tag('pubDate'), summary: tag('description').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 220), image: /^https:\/\//.test(image) ? image : '' };
  }).filter(p => p.title && /^https:\/\//.test(p.link));
}
async function latestNews(env, origin) {
  const { substack } = await config(env, origin);
  if (!substack) return json({ posts: [] });
  if (news.key !== substack || Date.now() - news.at > 3600e3) {
    const r = await fetch(substack + '/feed', { headers: { 'user-agent': 'Mozilla/5.0 (compatible; website news reader)', accept: 'application/rss+xml, application/xml' }, cf: { cacheTtl: 3600, cacheEverything: true } });
    if (!r.ok) return json({ posts: news.posts, error: 'Feed returned ' + r.status });
    news = { at: Date.now(), key: substack, posts: parseFeed(await r.text()).slice(0, 9) };
  }
  return json({ posts: news.posts }, 200, { 'cache-control': 'public, max-age=900' });
}

const moved = { '/songs': '/music', '/about': '/story', '/collaborate': '/collab', '/links': '/news' };

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    try {
      if (u.pathname === '/api/contact') return await contact(req, env, u.origin);
      if (u.pathname === '/api/youtube') return await youtube(env, u.origin);
      if (u.pathname === '/api/news') return await latestNews(env, u.origin).catch(() => json({ posts: news.posts, error: 'Feed unavailable' }));
    } catch (e) {
      console.error(e);
      return json({ error: 'Something went wrong.' }, 500);
    }
    const to = moved[u.pathname.replace(/\/$/, '')];
    if (to) return Response.redirect(u.origin + to + u.search, 301);
    let res = await env.ASSETS.fetch(req);
    const type = res.headers.get('content-type') || '';
    const h = new Headers(res.headers);
    h.set('x-content-type-options', 'nosniff');
    h.set('referrer-policy', 'strict-origin-when-cross-origin');
    h.set('x-frame-options', 'DENY');
    h.set('strict-transport-security', 'max-age=31536000');
    if (/\.(webp|png|mp4)$/.test(u.pathname)) h.set('cache-control', 'public, max-age=86400');
    if (/\.(woff2)$/.test(u.pathname) || /\/upload-/.test(u.pathname)) h.set('cache-control', 'public, max-age=31536000, immutable');
    let body = res.body;
    if (/html|xml|text\/plain/.test(type) && res.status !== 304 && req.method !== 'HEAD') {
      body = (await res.text()).replaceAll('__ORIGIN__', u.origin);
      h.delete('content-length'); h.delete('etag');
    }
    return new Response(body, { status: res.status, headers: h });
  }
};
