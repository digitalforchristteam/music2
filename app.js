(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const dlg = $('#contact'), dock = $('#dock'), nav = $('#nav'), menu = $('.menu');

/* Player: lives outside <main>, so music keeps going between pages */
function play(type, src, title) {
  const body = $('#pbody'); body.innerHTML = '';
  dock.hidden = false; dock.dataset.type = type; $('#ptitle').textContent = title;
  const state = t => { $('#pstate').textContent = t; dock.classList.toggle('playing', t === 'Playing'); mark(); };
  if (type === 'audio') {
    const a = Object.assign(document.createElement('audio'), { src, controls: true });
    a.onplaying = () => state('Playing'); a.onpause = () => state('Paused'); a.onended = () => state('Finished');
    a.onerror = () => state('This track could not be loaded');
    body.append(a); a.play().catch(() => state('Press play'));
  } else {
    const f = document.createElement('iframe');
    f.title = title; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.src = type === 'youtube' ? `https://www.youtube-nocookie.com/embed/${src}?autoplay=1&playsinline=1&rel=0` : src;
    f.height = type === 'youtube' ? 202 : 152; body.append(f);
    state(type === 'youtube' ? 'Now showing · YouTube' : 'Press play · Spotify');
  }
  dock.dataset.src = src;
}
function mark() {
  $$('.song').forEach(s => s.classList.toggle('on', !dock.hidden && !!$(`.play[data-src="${CSS.escape(dock.dataset.src || '')}"]`, s)));
  $$('.song.on').forEach(s => s.classList.toggle('playing', dock.classList.contains('playing')));
  $$('.art .play').forEach(b => b.classList.toggle('pause', dock.classList.contains('playing') && b.dataset.src === dock.dataset.src));
}
$('#pclose').onclick = () => { $('#pbody').innerHTML = ''; dock.hidden = true; dock.classList.remove('playing'); mark(); };

/* Forms */
async function send(e) {
  e.preventDefault();
  const form = e.target, status = $('.status', form), btn = $('button[type=submit]', form);
  let bad;
  $$('input,textarea', form).forEach(i => {
    if (i.name === '_honey') return;
    const invalid = !i.checkValidity() || (i.required && i.type !== 'checkbox' && !i.value.trim()) || (i.type === 'email' && i.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.value));
    i.setAttribute('aria-invalid', invalid); if (invalid && !bad) bad = i;
  });
  const say = (t, cls) => { status.textContent = t; status.className = 'status ' + cls; };
  if (bad) { say('Please complete the highlighted fields.', 'err'); return bad.focus(); }
  const data = Object.fromEntries(new FormData(form)); const to = form.dataset.to;
  btn.disabled = true; say('Sending…', '');
  try {
    let r = await fetch('/api/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
    let j = await r.json();
    if (j.fallback) {
      if (data._honey) j = { ok: true };
      else {
        const { _honey, consent, ...rest } = data;
        r = await fetch('https://formsubmit.co/ajax/' + encodeURIComponent(to), { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ ...rest, consent: 'yes', _subject: `[${data.category}] ${data.subject}`, _replyto: data.email, _template: 'table', _captcha: 'false' }) });
        j = await r.json(); j.ok = String(j.success) === 'true';
      }
    }
    if (!j.ok) throw new Error(j.error);
    form.reset(); say('Thank you, that\'s landed safely. I\'ll write back by email.', 'ok');
  } catch (err) { say(`Sorry, your message was not sent. Please email ${to} directly.`, 'err'); }
  btn.disabled = false;
  if (window.turnstile) window.turnstile.reset();
}
function turnstile(root) {
  const boxes = $$('.turnstile:empty', root); if (!boxes.length) return;
  const draw = () => boxes.forEach(b => window.turnstile.render(b, { sitekey: b.dataset.key }));
  if (window.turnstile) return draw();
  const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.onload = draw; document.head.append(s);
}
function openContact(topic, subject) {
  const f = $('form', dlg); $('.status', f).textContent = '';
  f.category.value = topic || 'Just saying hello'; if (subject) f.subject.value = subject;
  dlg.showModal(); turnstile(dlg);
}

/* Song search and filters */
function filters() {
  const box = $('.filters'); if (!box) return;
  const q = $('#q'), params = new URLSearchParams(location.search);
  $$('[data-filter] button').forEach(b => {
    if (params.getAll(b.closest('fieldset').dataset.filter).includes(b.dataset.value)) b.setAttribute('aria-pressed', 'true');
    b.onclick = () => { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); apply(); };
  });
  q.value = params.get('q') || ''; q.oninput = apply;
  $('#clear').onclick = () => { q.value = ''; $$('[aria-pressed=true]', box).forEach(b => b.setAttribute('aria-pressed', 'false')); apply(); };
  if ((params.has('mood') || params.has('style')) && $('.morefilters')) $('.morefilters').open = true;
  function apply() {
    const sel = {}; $$('[data-filter]').forEach(f => sel[f.dataset.filter] = $$('[aria-pressed=true]', f).map(b => b.dataset.value));
    const words = q.value.toLowerCase().split(/\s+/).filter(Boolean);
    let n = 0;
    $$('#library .song').forEach(s => {
      // any choice within a group, all groups together
      const ok = Object.entries(sel).every(([k, v]) => !v.length || v.some(x => s.dataset[k].split('|').includes(x))) && words.every(w => s.dataset.search.includes(w));
      s.hidden = !ok; if (ok) n++;
    });
    const active = words.length || Object.values(sel).some(v => v.length);
    $('#count').textContent = `${n} song${n === 1 ? '' : 's'}`; $('#clear').hidden = !active; if ($$('#library .song').length) $('#none').hidden = n > 0;
    const p = new URLSearchParams(); Object.entries(sel).forEach(([k, v]) => v.forEach(x => p.append(k, x))); if (q.value) p.set('q', q.value);
    history.replaceState({}, '', location.pathname + (p.size ? '?' + p : ''));
  }
  apply();
}

async function latest() {
  const sec = $('#yt'); if (!sec) return;
  try {
    const { videos } = await (await fetch('/api/youtube')).json();
    if (!videos?.length) return;
    const grid = $('.ytgrid', sec);
    videos.forEach(v => {
      const b = document.createElement('button'); b.className = 'play ytcard'; b.dataset.type = 'youtube'; b.dataset.src = v.id; b.dataset.title = v.title;
      const img = Object.assign(new Image(), { src: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`, alt: '', loading: 'lazy' });
      const t = document.createElement('span'); t.textContent = v.title; b.append(img, t); grid.append(b);
    });
    sec.hidden = false;
  } catch {}
}

let io;
// Latest Bluesky posts, read from Bluesky's public feed.
async function bsky(box) {
  try {
    const r = await fetch(`https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(box.dataset.actor)}&filter=posts_no_replies&limit=10`);
    if (!r.ok) throw 0;
    const posts = (await r.json()).feed.filter(x => !x.reason).slice(0, 5).map(x => x.post);
    box.textContent = posts.length ? '' : 'No posts yet.';
    posts.forEach(p => {
      const item = document.createElement('div'), when = document.createElement('small'), text = document.createElement('p');
      when.textContent = new Date(p.record.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
      text.textContent = p.record.text || '';
      item.append(when, text);
      const pic = p.embed?.images?.[0];
      if (pic) { const im = new Image(); im.src = pic.thumb; im.alt = pic.alt || ''; im.loading = 'lazy'; item.append(im); }
      box.append(item);
    });
  } catch { box.textContent = 'Posts could not be loaded just now.'; }
}

// Latest Substack articles
let newsData;
async function loadNews(box) {
  const more = document.querySelector('a[href*="substack.com"]')?.href;
  try {
    newsData ||= fetch('/api/news').then(r => r.json());
    const posts = (await newsData).posts.slice(0, +box.dataset.news);
    if (!posts.length) throw 0;
    box.textContent = '';
    posts.forEach(p => {
      const link = () => Object.assign(document.createElement('a'), { href: p.link, target: '_blank', rel: 'noopener' });
      const item = document.createElement('article'), h = document.createElement('h3'), a = link(), when = document.createElement('small'), text = document.createElement('p'), read = link();
      if (p.image) { const pic = link(); pic.className = 'thumb'; pic.tabIndex = -1; pic.setAttribute('aria-hidden', 'true'); pic.append(Object.assign(new Image(), { src: p.image, alt: '', loading: 'lazy' })); item.append(pic); }
      const d = new Date(p.date); when.textContent = isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
      a.textContent = p.title; h.append(a); text.textContent = p.summary; read.textContent = 'Read on Substack'; read.className = 'read'; read.setAttribute('aria-label', 'Read on Substack: ' + p.title);
      const body = document.createElement('div'); body.append(when, h, text, read); item.append(body); box.append(item);
    });
  } catch {
    newsData = null; box.textContent = '';
    const p = document.createElement('p'); p.className = 'muted fallback'; p.textContent = 'My latest notes are on Substack. ';
    const a = Object.assign(document.createElement('a'), { href: more || 'https://substack.com/@judefymusic', target: '_blank', rel: 'noopener', textContent: 'Read them there' });
    p.append(a); box.append(p);
  }
}

// Rotating songwriter quotes
let quoteTimer;
function initQuotes() {
  clearInterval(quoteTimer);
  const root = document.querySelector('.quotes'); if (!root) return;
  const slides = [...root.querySelectorAll('.q')], dots = [...root.querySelectorAll('.qdots button')], pause = root.querySelector('.qpause');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let i = 0, paused = still, hover = false;
  const show = n => { i = (n + slides.length) % slides.length; slides.forEach((s, k) => { s.classList.toggle('on', k === i); s.setAttribute('aria-hidden', k !== i); }); dots.forEach((d, k) => k === i ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')); root.style.setProperty('--dur', '9s'); root.classList.remove('tick'); void root.offsetWidth; root.classList.add('tick'); };
  const label = () => { pause.textContent = paused ? 'Play' : 'Pause'; root.classList.toggle('paused', paused); };
  root.querySelector('.qprev').onclick = () => show(i - 1); root.querySelector('.qnext').onclick = () => show(i + 1);
  dots.forEach((d, k) => d.onclick = () => show(k));
  pause.onclick = () => { paused = !paused; label(); };
  root.onmouseenter = () => hover = true; root.onmouseleave = () => hover = false;
  quoteTimer = setInterval(() => { if (!paused && !hover && !root.contains(document.activeElement) && !document.hidden) show(i + 1); }, 9000);
  show(0); label();
}

function init() {
  document.querySelectorAll('[data-news]').forEach(loadNews);
  initQuotes();
  document.querySelectorAll('.bsky').forEach(bsky);
  io?.disconnect();
  io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -40px' });
  $$('.reveal').forEach(el => io.observe(el));
  $$('.clip video').forEach(v => {
    const b = v.nextElementSibling, label = () => b.textContent = v.paused ? 'Play' : 'Pause';
    v.onplay = v.onpause = label; b.onclick = () => v.paused ? v.play() : v.pause(); v.muted = true;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? v.play().catch(label) : v.pause())).observe(v); else label();
  });
  filters(); latest(); mark(); turnstile($('main'));
}

/* Smooth page changes without stopping the music */
async function go(href, push = true) {
  try {
    const r = await fetch(href); const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
    if (!doc.querySelector('main')) throw 0;
    const swap = () => {
      $('main').replaceWith(doc.querySelector('main')); nav.innerHTML = doc.querySelector('#nav').innerHTML; document.title = doc.title;
      ['meta[name=description]', 'link[rel=canonical]'].forEach(s => { const o = $(s), n = doc.querySelector(s); if (o && n) o.replaceWith(n); });
      if (push) history.pushState({}, '', href);
      const hash = new URL(href, location).hash; scrollTo({ top: 0, behavior: 'instant' }); init(); if (hash) $(hash)?.scrollIntoView(); $('main').focus({ preventScroll: true });
    };
    document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches ? document.startViewTransition(swap) : swap();
  } catch { location.href = href; }
}
let path = location.pathname;
addEventListener('popstate', () => { if (location.pathname !== path) { path = location.pathname; go(location.href, false); } });

const closeMenu = () => { document.body.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); };
menu.onclick = () => { const open = document.body.classList.toggle('open'); menu.setAttribute('aria-expanded', open); };
addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
document.addEventListener('submit', e => { if (e.target.matches('.cform')) send(e); });
document.addEventListener('click', e => {
  const t = e.target.closest('a,button'); if (e.target === dlg) return dlg.close(); if (!t) return;
  if (t.matches('.close')) return dlg.close();
  if (t.matches('.play')) {
    if (t.dataset.src === dock.dataset.src && !dock.hidden) { const a = $('#pbody audio'); if (a) a.paused ? a.play() : a.pause(); return; }
    return play(t.dataset.type, t.dataset.src, t.dataset.title);
  }
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  if (t.dataset.contact) { e.preventDefault(); closeMenu(); return openContact(t.dataset.contact, t.dataset.subject); }
  if (t.tagName === 'A' && t.origin === location.origin && !t.target && !t.hash && !t.pathname.startsWith('/admin') && !/\.\w+$/.test(t.pathname)) {
    e.preventDefault(); closeMenu(); if (dlg.open) dlg.close(); path = t.pathname; go(t.href);
  }
});

/* Hide the floating button once the footer is in view */
new IntersectionObserver(es => document.body.classList.toggle('footer-on', es[0].isIntersecting)).observe($('footer'));

/* Reading progress */
const bar = document.createElement('div'); bar.className = 'progress'; bar.setAttribute('aria-hidden', 'true'); document.body.append(bar);
addEventListener('scroll', () => { const h = document.documentElement; bar.style.transform = `scaleX(${h.scrollTop / Math.max(1, h.scrollHeight - innerHeight)})`; }, { passive: true });

/* Analytics only after consent */
const ga = document.body.dataset.ga;
if (ga) {
  const load = () => { const s = document.createElement('script'); s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ga); document.head.append(s); window.dataLayer = []; window.gtag = function () { dataLayer.push(arguments); }; gtag('js', new Date()); gtag('config', ga); };
  let ok; try { ok = localStorage.getItem('consent'); } catch {}
  if (ok === 'yes') load(); else if (ok !== 'no') {
    const b = document.createElement('div'); b.className = 'cookies'; b.innerHTML = '<p>May I use analytics cookies to see how visitors use this site?</p><button class="btn small">Accept</button><button class="btn small ghost">Decline</button>';
    b.onclick = e => { if (e.target.tagName !== 'BUTTON') return; const yes = !e.target.classList.contains('ghost'); try { localStorage.setItem('consent', yes ? 'yes' : 'no'); } catch {} if (yes) load(); b.remove(); };
    document.body.append(b);
  }
}
init();
})();
