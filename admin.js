// Edits content.json in your GitHub repository. Cloudflare then rebuilds the site.
const app = document.querySelector('#app');
let auth, data, sha, tab = 'Songs', dirty = false, timer;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
const say = (t, keep) => { const m = document.querySelector('#msg'); m.textContent = t; clearTimeout(timer); if (!keep) timer = setTimeout(() => m.textContent = '', 6000); };
const changed = () => { dirty = true; document.querySelector('#dirty').textContent = 'Unpublished changes'; };
onbeforeunload = e => { if (dirty) e.preventDefault(); };

const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
async function gh(path, opts = {}) {
  const r = await fetch(`https://api.github.com/repos/${auth.repo}/contents/${path}${opts.method ? '' : '?ref=' + auth.branch + '&t=' + Date.now()}`, { ...opts, headers: { authorization: 'Bearer ' + auth.token, accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(r.status === 401 ? 'The access token is wrong or has expired.' : r.status === 404 ? 'Repository or file not found. Check the repository name and token permissions.' : r.status === 409 ? 'The content changed elsewhere. Sign out, sign in again and redo your last edit.' : 'GitHub error ' + r.status);
  return r.json();
}
async function load() {
  const f = await gh('content.json');
  sha = f.sha;
  data = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(f.content.replace(/\n/g, '')), c => c.charCodeAt(0))));
}
async function publish() {
  const btn = document.querySelector('#publish'); btn.disabled = true; say('Publishing…', true);
  try {
    const r = await gh('content.json', { method: 'PUT', body: JSON.stringify({ message: 'Update website content', branch: auth.branch, sha, content: b64(new TextEncoder().encode(JSON.stringify(data, null, 1))) }) });
    sha = r.content.sha; dirty = false; document.querySelector('#dirty').textContent = '';
    say('Published. The website updates in about 1–2 minutes.');
  } catch (e) { say(e.message); }
  btn.disabled = false;
}

async function upload(file, isImage) {
  let blob = file, ext = file.name.split('.').pop().toLowerCase();
  if (isImage) { // shrink photos so pages stay fast
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const cv = el('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    blob = await new Promise(res => cv.toBlob(res, 'image/webp', .84)); ext = blob.type === 'image/webp' ? 'webp' : 'png';
  } else {
    if (!['mp3', 'm4a'].includes(ext)) throw new Error('Please choose an MP3 or M4A file.');
    if (file.size > 20e6) throw new Error('Audio must be under 20 MB.');
  }
  const name = `upload-${Date.now()}.${ext}`;
  await gh(name, { method: 'PUT', body: JSON.stringify({ message: 'Upload ' + name, branch: auth.branch, content: b64(new Uint8Array(await blob.arrayBuffer())) }) });
  return name;
}

// Form builders
function field(obj, key, label, type = 'text', help, options) {
  const wrap = el('label', {}, label, help ? el('small', {}, help) : null);
  if (type === 'bool') {
    const i = el('input', { type: 'checkbox', checked: !!obj[key], onchange: () => { obj[key] = i.checked; changed(); } });
    return el('label', {}, i, label, help ? el('small', {}, help) : null);
  }
  if (type === 'multi') {
    const box = el('fieldset', { className: 'checks' }, el('legend', {}, label));
    options.forEach(o => { const i = el('input', { type: 'checkbox', checked: (obj[key] || []).includes(o), onchange: () => { obj[key] = options.filter(x => x === o ? i.checked : (obj[key] || []).includes(x)); changed(); } }); box.append(el('label', {}, i, o)); });
    return box;
  }
  if (type === 'image' || type === 'audio') {
    const show = () => {
      wrap.querySelectorAll('.pv,.row').forEach(n => n.remove());
      if (obj[key]) wrap.append(el('div', { className: 'row pv' }, el('span', {}, 'Current file: ' + obj[key]), el('button', { type: 'button', className: 'sec', onclick: () => { obj[key] = ''; changed(); show(); } }, 'Remove')));
    };
    const i = el('input', { type: 'file', accept: type === 'image' ? 'image/*' : '.mp3,.m4a', onchange: async () => {
      if (!i.files[0]) return; say('Uploading…', true);
      try { obj[key] = await upload(i.files[0], type === 'image'); changed(); show(); say('Uploaded. Press "Publish changes" to show it on the site.'); } catch (e) { say(e.message); }
    } });
    wrap.append(i); show(); return wrap;
  }
  if (type === 'select') {
    const s = el('select', { onchange: () => { obj[key] = s.value; changed(); } }, ...['', ...options].map(o => el('option', { value: o, textContent: o || 'Choose…' })));
    s.value = obj[key] || ''; wrap.append(s); return wrap;
  }
  if (type === 'lines') { // list of category names
    const t = el('textarea', { value: (obj[key] || []).join('\n'), oninput: () => { obj[key] = t.value.split('\n').map(x => x.trim()).filter(Boolean); changed(); } });
    wrap.append(t); return wrap;
  }
  const t = el(type === 'area' ? 'textarea' : 'input', { value: obj[key] || '', oninput: () => { obj[key] = t.value; changed(); } });
  wrap.append(t); return wrap;
}
function list(arr, title, blank, fields, addLabel) {
  const box = el('div');
  const draw = openIndex => {
    box.replaceChildren(el('button', { type: 'button', onclick: () => { arr.unshift(blank()); changed(); draw(0); } }, addLabel));
    arr.forEach((item, i) => {
      const move = d => { arr.splice(i + d, 0, arr.splice(i, 1)[0]); changed(); draw(i + d); };
      const sum = el('summary', {}, title(item));
      const d = el('details', { open: i === openIndex }, sum, ...fields(item),
        el('div', { className: 'row' },
          el('button', { type: 'button', className: 'sec', disabled: i === 0, onclick: () => move(-1) }, 'Move up'),
          el('button', { type: 'button', className: 'sec', disabled: i === arr.length - 1, onclick: () => move(1) }, 'Move down'),
          el('button', { type: 'button', className: 'del', onclick: () => { if (confirm('Delete this item?')) { arr.splice(i, 1); changed(); draw(); } } }, 'Delete')));
      d.addEventListener('input', () => sum.textContent = title(item));
      box.append(d);
    });
  };
  draw(); return box;
}
const newSong = () => ({ title: '', genre: '', mood: [], style: '', tempo: '', description: '', tags: '', art: '', audio: '', youtube: '', spotify: '', lyrics: '', notes: '', featured: false, hidden: true });

async function importYouTube() {
  say('Checking YouTube…', true);
  try {
    const j = await (await fetch('/api/youtube')).json();
    if (!j.configured) return say('YouTube is not connected yet. See the README, "YouTube".');
    const have = data.songs.map(s => s.youtube || '').join(' ');
    const fresh = j.videos.filter(v => !have.includes(v.id));
    fresh.forEach(v => data.songs.push({ ...newSong(), title: v.title, youtube: 'https://youtu.be/' + v.id }));
    if (fresh.length) changed(); render();
    say(fresh.length ? `${fresh.length} videos added at the bottom as hidden drafts. Unhide only your original songs.` : 'No new videos found.');
  } catch { say('Could not reach YouTube.'); }
}

const tabs = {
  Songs: () => [
    el('p', {}, 'New songs start hidden. Untick "Hide from website" when ready, then press Publish changes.'),
    el('button', { type: 'button', className: 'sec', onclick: importYouTube }, 'Import videos from YouTube'),
    list(data.songs, s => (s.title || 'Untitled song') + (s.hidden ? '  (hidden)' : '') + (s.featured ? '  ★ featured' : ''), newSong, s => [
      field(s, 'title', 'Song title'), field(s, 'hidden', 'Hide from website', 'bool'), field(s, 'featured', 'Feature on the home page', 'bool'),
      field(s, 'genre', 'Genre', 'select', '', data.genres), field(s, 'mood', 'Mood', 'multi', '', data.moods), field(s, 'style', 'Style', 'select', '', data.styles),
      field(s, 'tempo', 'Tempo', 'text', 'For example: 92 BPM'), field(s, 'description', 'Short description', 'area'), field(s, 'tags', 'Extra tags', 'text', 'Separate with commas'),
      field(s, 'art', 'Cover artwork', 'image'), field(s, 'audio', 'Audio file (MP3 or M4A)', 'audio'), field(s, 'youtube', 'YouTube link'), field(s, 'spotify', 'Spotify link', 'text', 'Spotify: Share → Copy link'),
      field(s, 'lyrics', 'Lyrics (optional, public)', 'area'), field(s, 'notes', 'Songwriting notes (optional, public)', 'area')], '+ Add song')],
  'Home & About': () => [
    el('div', { className: 'box' }, field(data.hero, 'greeting', 'Line above your name'), field(data.hero, 'headline', 'One line about you'), field(data.hero, 'text', 'Home supporting text', 'area'), field(data, 'tagline', 'Tagline'), field(data, 'footerBio', 'Short bio in the footer', 'area'), field(data.hero, 'image', 'Home photo on the right (tall photos work best)', 'image')),
    el('div', { className: 'box' }, field(data.about, 'headline', 'About headline'), field(data.about, 'intro', 'Story page introduction', 'area'), field(data.about, 'preview', 'Home page preview of your story', 'area'), field(data.about, 'portrait', 'Portrait photo', 'image'), field(data.about, 'closing', 'Closing message', 'area')),
    el('h2', {}, 'Story chapters'), list(data.about.story, s => s.heading || 'New chapter', () => ({ heading: '', text: '' }), s => [field(s, 'heading', 'Heading'), field(s, 'text', 'Text', 'area', 'Leave a blank line between paragraphs'), field(s, 'image', 'Photo beside this chapter', 'image'), field(s, 'caption', 'Photo caption')], '+ Add chapter'),
    el('h2', {}, 'Timeline'), list(data.about.timeline, s => `${s.when} ${s.title}`.trim() || 'New step', () => ({ when: '', title: '', text: '' }), s => [field(s, 'when', 'When'), field(s, 'title', 'Title'), field(s, 'text', 'Text')], '+ Add step'),
    el('h2', {}, 'Photo gallery'), list(data.about.photos, p => p.alt || 'Photo', () => ({ file: '', alt: '' }), p => [field(p, 'file', 'Photo', 'image'), field(p, 'alt', 'Describe the photo', 'text', 'Used by screen readers and search engines')], '+ Add photo'),
    el('h2', {}, 'Things I try to remember'), list(data.philosophy, p => p.title || 'New idea', () => ({ title: '', text: '' }), p => [field(p, 'title', 'Title'), field(p, 'text', 'Text')], '+ Add idea')],
  Photos: () => [el('div', { className: 'box' }, field(data.hero, 'image', 'Home photo on the right (tall works best)', 'image'), field(data.images, 'story', 'Home: "Fifteen" photo', 'image'), field(data.images, 'songs', 'Home: "Now" photo', 'image'), field(data.images, 'about', 'Home and Story: wide photo', 'image'), field(data.images, 'collaborate', 'Collab photo', 'image'), field(data.images, 'contact', 'Beside the contact form', 'image'))],
  Credits: () => [el('p', {}, 'Releases, cuts, co-writes or collaborations. Nothing shows on the site until you add one.'), list(data.credits ||= [], k => k.title || 'New credit', () => ({ title: '', role: '', year: '', url: '' }), k => [field(k, 'title', 'Song, project or artist'), field(k, 'role', 'What you did', 'text', 'For example: co-writer, lyrics'), field(k, 'year', 'Year'), field(k, 'url', 'Link (https://)')], '+ Add credit')],
  'Links & contact': () => [
    el('div', { className: 'box' }, field(data, 'email', 'Contact email', 'text', 'Form messages go here. A new address needs activating again (see README).'),
      ...['youtube', 'soundcloud', 'soundcloud2', 'spotify', 'instagram', 'tiktok', 'facebook', 'bluesky', 'substack', 'linkedin'].map(k => field(data.socials, k, (k === 'soundcloud2' ? 'Second SoundCloud' : k[0].toUpperCase() + k.slice(1)) + ' profile link', 'text', 'Full link starting https://. Leave empty to hide.'))),
    el('div', { className: 'box' }, field(data.youtube, 'channel', 'YouTube channel', 'text', 'Channel link, @handle or channel ID'), field(data.youtube, 'showLatest', 'Show "Latest from YouTube" on the Music page', 'bool'), field(data.youtube, 'hiddenIds', 'Video IDs to keep off that list', 'area')),
    el('h2', {}, 'Spotify players on the Music page'), list(data.spotifyEmbeds, e => e.title || 'Spotify player', () => ({ title: '', url: '' }), e => [field(e, 'title', 'Name'), field(e, 'url', 'Spotify link (track, album, playlist or artist)')], '+ Add Spotify player')],
  Categories: () => [el('div', { className: 'box' }, field(data, 'genres', 'Genres (one per line)', 'lines'), field(data, 'moods', 'Moods (one per line)', 'lines'), field(data, 'styles', 'Styles (one per line)', 'lines'))],
  'SEO & settings': () => [
    ...Object.entries(data.seo).map(([k, v]) => el('div', { className: 'box' }, el('b', {}, k.toUpperCase() + ' page'), field(v, 'title', 'Search title'), field(v, 'description', 'Search description', 'area'))),
    el('div', { className: 'box' }, field(data, 'siteUrl', 'Your domain', 'text', 'For example https://www.yourdomain.com. Leave empty until connected.'), field(data, 'searchConsole', 'Google Search Console verification code'), field(data, 'analyticsId', 'Google Analytics ID', 'text', 'Starts with G-'), field(data, 'turnstileSiteKey', 'Cloudflare Turnstile site key (optional)', 'text', 'Only with Resend set up. See README.'))]
};

function render() {
  app.replaceChildren(el('nav', {}, ...Object.keys(tabs).map(t => el('button', { type: 'button', className: t === tab ? 'on' : '', onclick: () => { tab = t; render(); } }, t))), ...tabs[tab]());
}
function login() {
  document.querySelectorAll('header button').forEach(b => b.hidden = true);
  const v = { repo: '', branch: 'main', token: '', remember: false };
  try { Object.assign(v, JSON.parse(localStorage.getItem('admin') || '{}')); } catch {}
  app.replaceChildren(el('form', { className: 'box', onsubmit: async e => {
    e.preventDefault();
    auth = { ...v, repo: v.repo.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$|\.git$/g, ''), token: v.token.trim() };
    say('Signing in…', true);
    try {
      await load();
      try { (v.remember ? localStorage : sessionStorage).setItem('admin', JSON.stringify(auth)); } catch {}
      start();
    } catch (err) { say(err.message); }
  } }, el('h1', {}, 'Sign in'),
    field(v, 'repo', 'GitHub repository', 'text', 'yourname/julian-chua-website'), field(v, 'branch', 'Branch'),
    (() => { const l = field(v, 'token', 'GitHub access token', 'text', 'See README, "Admin access". It stays in this browser only.'); l.querySelector('input').type = 'password'; return l; })(),
    field(v, 'remember', 'Remember me on this device (your own computer only)', 'bool'),
    el('button', {}, 'Sign in')));
  dirty = false; document.querySelector('#dirty').textContent = '';
}
function start() { dirty = false; say(''); document.querySelector('#dirty').textContent = ''; document.querySelectorAll('header button').forEach(b => b.hidden = false); render(); }
document.querySelector('#publish').onclick = publish;
document.querySelector('#logout').onclick = () => { if (dirty && !confirm('Discard unpublished changes?')) return; try { localStorage.removeItem('admin'); sessionStorage.removeItem('admin'); } catch {} login(); };
(async () => {
  let saved; try { saved = JSON.parse(sessionStorage.getItem('admin') || localStorage.getItem('admin')); } catch {}
  if (saved) { auth = saved; try { await load(); return start(); } catch (e) { say(e.message); } }
  login();
})();
