// Turns content.json into the finished website in ./dist. Cloudflare runs this automatically.
const fs = require('fs');
const c = JSON.parse(fs.readFileSync('content.json', 'utf8'));
const out = 'dist';
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);

const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const paras = t => String(t || '').split(/\n\s*\n/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
const url = c.siteUrl ? c.siteUrl.replace(/\/+$/, '') : '__ORIGIN__';
const safeUrl = u => /^https:\/\//i.test(u || '') ? u : '';
const slug = s => String(s).toLowerCase().replace(/&/g, 'n').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const songs = (c.songs || []).filter(s => !s.hidden && s.title);

const ytId = u => (String(u || '').match(/(?:youtu\.be\/|v=|shorts\/|embed\/|live\/)([\w-]{11})/) || [])[1] || (/^[\w-]{11}$/.test(u) ? u : '');
const spotify = u => { const m = String(u || '').match(/open\.spotify\.com\/(?:intl-\w+\/)?(?:embed\/)?(track|album|playlist|artist|episode)\/(\w+)/); return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}` : ''; };

// Deterministic waveform artwork for songs without a cover
function wave(seed, n = 36) {
  let h = 7; for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) % 100003;
  let bars = '';
  for (let i = 0; i < n; i++) {
    h = (h * 137 + 29) % 100003;
    const v = 10 + (h % 70) * Math.sin(Math.PI * (i + 1) / (n + 1));
    bars += `<rect x="${i * 10}" y="${50 - v / 2}" width="5" height="${v}" rx="2.5"/>`;
  }
  return `<svg class="wave" viewBox="0 0 ${n * 10} 100" preserveAspectRatio="none" aria-hidden="true">${bars}</svg>`;
}

const names = { youtube: 'YouTube', soundcloud: 'SoundCloud', soundcloud2: 'SoundCloud (Julian Chua)', spotify: 'Spotify', instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', bluesky: 'Bluesky', substack: 'Substack', linkedin: 'LinkedIn' };
const icons = JSON.parse(fs.readFileSync('icons.json', 'utf8'));
const icon = (key = '') => { const k = key.replace(/2$/, ''); return icons[k] ? `<svg class="ico" viewBox="0 0 ${icons[k].w} ${icons[k].h}" aria-hidden="true" fill="currentColor"><path d="${icons[k].d}"/></svg>` : ''; };
const socials = () => Object.entries(names).filter(([k]) => safeUrl(c.socials?.[k]))
  .map(([k, n]) => `<a href="${esc(c.socials[k])}" target="_blank" rel="noopener me" aria-label="${n}" title="${n}">${icon(k)}${k === 'soundcloud2' ? '<sup aria-hidden="true">2</sup>' : ''}</a>`).join('');
// Turns a profile address into something that can be shown inside the page.
const profileEmbed = (k, link) => {
  const u = new URL(link), [first = '', second = ''] = u.pathname.split('/').filter(Boolean);
  if (k === 'youtube') {
    const id = [second, c.youtube?.channel].find(x => /^UC[\w-]{22}$/.test(x || ''));
    return id ? `https://www.youtube-nocookie.com/embed/videoseries?list=UU${id.slice(2)}` : '';
  }
  if (k === 'spotify') { const m = u.pathname.match(/(artist|playlist|album|track)\/([A-Za-z0-9]+)/); return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}` : ''; }
  if (k.startsWith('soundcloud')) return `https://w.soundcloud.com/player/?url=${encodeURIComponent(link)}&color=%23d8431c&visual=false`;
  if (k === 'substack') { const handle = first.match(/^@([\w-]+)$/); return handle ? `https://${handle[1]}.substack.com/embed` : ''; }
  if (k === 'instagram') return first ? `https://www.instagram.com/${encodeURIComponent(first)}/embed` : '';
  if (k === 'tiktok') return first.startsWith('@') ? `https://www.tiktok.com/embed/${first}` : '';
  if (k === 'facebook') return `https://www.facebook.com/plugins/page.php?href=${encodeURIComponent(link)}&tabs=timeline&width=500&height=600`;
  return '';
};
// Content shown directly in the page.
const feed = (k, heading) => {
  const link = safeUrl(c.socials?.[k]) && c.socials[k];
  if (!link) return '';
  const head = `<h2>${icon(k)} ${esc(heading || names[k])}</h2>`;
  if (k === 'bluesky') {
    const actor = new URL(link).pathname.split('/').filter(Boolean)[1];
    return actor ? `<article class="feed bluesky">${head}<div class="bsky" data-actor="${esc(actor)}"><p>Loading posts…</p></div></article>` : '';
  }
  const src = profileEmbed(k, link), kind = k.replace(/2$/, '');
  return src ? `<article class="feed ${kind}">${head}<iframe title="${esc(heading || names[k])}" src="${esc(src)}" loading="lazy" allow="encrypted-media; clipboard-write; picture-in-picture; fullscreen" allowfullscreen></iframe></article>` : '';
};
const contactBtn = (label, topic = 'Just saying hello', cls = 'btn') => `<a class="${cls}" href="/contact" data-contact="${esc(topic)}">${esc(label)}</a>`;

const topics = ['Song placement enquiry', 'Songwriting collaboration', 'Music production', 'Artist collaboration', 'A&R / record label enquiry', 'Music publishing', 'Just saying hello'];
function form(id) {
  const f = (name, label, attrs = '', opt) => `<label>${label}${opt ? ' <small>optional</small>' : ''}<input name="${name}" ${attrs}></label>`;
  return `<form class="cform" novalidate data-to="${esc(c.email)}">
  <label class="full">What's it about?<select name="category">${topics.map(t => `<option${t === 'Just saying hello' ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
  ${f('name', 'Your name', 'required autocomplete="name" maxlength="100"')}
  ${f('email', 'Email address', 'type="email" required autocomplete="email" maxlength="150"')}
  ${f('subject', 'Subject', 'required maxlength="150"')}
  <label class="full">Your message<textarea name="message" rows="5" required maxlength="5000"></textarea></label>
  <details class="full extra"><summary>Tell me a bit more about you (optional)</summary><div>
  ${f('company', 'Company or organisation', 'autocomplete="organization" maxlength="120"', 1)}
  ${f('role', 'Professional role', 'autocomplete="organization-title" maxlength="100"', 1)}
  ${f('country', 'Country', 'autocomplete="country-name" maxlength="80"', 1)}
  </div></details>
  <input class="hp" name="_honey" tabindex="-1" autocomplete="off" aria-hidden="true">
  ${c.turnstileSiteKey ? `<div class="full turnstile" data-key="${esc(c.turnstileSiteKey)}"></div>` : ''}
  <label class="full check"><input type="checkbox" name="consent" required> <span>I agree that my details may be used to reply to this enquiry, as described in the <a href="/privacy">privacy policy</a>.</span></label>
  <div class="full"><button class="btn" type="submit">Send it over</button>
  <p class="status" role="status" aria-live="polite"></p>
  <p class="alt">Rather just email? <a href="mailto:${esc(c.email)}">${esc(c.email)}</a></p></div>
</form>`;
}

function card(s) {
  const yt = ytId(s.youtube), sp = spotify(s.spotify), au = s.audio ? '/' + s.audio : '';
  const src = au ? ['audio', au] : yt ? ['youtube', yt] : sp ? ['spotify', sp] : null;
  const art = s.art ? `<img src="/${esc(s.art)}" alt="Cover artwork for ${esc(s.title)}" loading="lazy">`
    : yt ? `<img src="https://i.ytimg.com/vi/${yt}/hqdefault.jpg" alt="" loading="lazy">` : wave(s.title);
  const moods = s.mood || [];
  const platforms = [yt && 'YouTube', sp && 'Spotify'].filter(Boolean);
  const hay = [s.title, s.genre, s.style, s.tempo, s.description, s.tags, moods.join(' '), platforms.join(' '), s.lyrics, s.notes].join(' ').toLowerCase();
  const more = (label, text) => text ? `<details><summary>${label}</summary><div class="more">${paras(text)}</div></details>` : '';
  const stream = (type, value, label) => `<button type="button" class="chip play" data-type="${type}" data-src="${esc(value)}" data-title="${esc(s.title)}">${label}</button>`;
  return `<article class="song" data-genre="${esc(s.genre)}" data-mood="${esc(moods.join('|'))}" data-style="${esc(s.style)}" data-platform="${platforms.join('|')}" data-search="${esc(hay)}">
  <div class="art">${art}${src ? `<button type="button" class="play" data-type="${src[0]}" data-src="${esc(src[1])}" data-title="${esc(s.title)}" aria-label="Play ${esc(s.title)}"></button>` : ''}<span class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span></div>
  <h3>${esc(s.title)}</h3><p class="meta">${esc([s.genre, s.style, ...moods, s.tempo].filter(Boolean).join(' · '))}</p>
  ${s.description ? `<p>${esc(s.description)}</p>` : ''}
  <div class="stream">${yt ? stream('youtube', yt, 'Play on YouTube') : ''}${sp ? stream('spotify', sp, 'Play on Spotify') : ''}</div>
  ${more('Lyrics', s.lyrics)}${more('Behind the song', s.notes)}
  ${contactBtn('Ask about this song', 'Song placement enquiry', 'link').replace('data-contact', `data-subject="Song enquiry: ${esc(s.title)}" data-contact`)}
</article>`;
}

const sizes = JSON.parse(fs.readFileSync('sizes.json', 'utf8'));
// Images: real dimensions (no layout jumps) and a lighter copy for phones.
function img(file, alt, eager, wide = '(max-width: 800px) 100vw, 50vw') {
  if (!file) return '';
  const s = sizes[file], small = file.replace(/\.webp$/, '-sm.webp');
  const set = s && fs.existsSync(small) && small !== file ? ` srcset="/${esc(small)} 840w, /${esc(file)} ${s[0]}w" sizes="${wide}"` : '';
  return `<img src="/${esc(file)}"${set} alt="${esc(alt)}"${s ? ` width="${s[0]}" height="${s[1]}"` : ''} ${eager ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"'}>`;
}
const shot = (file, caption, cls = '') => file ? `<figure class="shot reveal ${cls}">${img(file, caption || c.name + ', songwriter')}${caption ? `<figcaption>${esc(caption)}</figcaption>` : ''}</figure>` : '';
// The last sentence of a headline is set in italic.
const accent = t => esc(t).replace(/(eighty-eight keys\.)/i, '<em>$1</em>');
const clip = v => v ? `<figure class="clip reveal"><video src="/${esc(v.file)}" poster="/${esc(v.poster)}" muted loop playsinline preload="none" aria-label="${esc(v.caption)}"></video><button type="button" class="vtoggle">Pause</button><figcaption>${esc(v.caption)}</figcaption></figure>` : '';
const eyebrow = t => `<p class="eyebrow">${esc(t)}</p>`;
const title = (kicker, h, text) => `<section class="wrap title">${eyebrow(kicker)}<h1>${h}</h1>${text ? `<p class="lead">${text}</p>` : ''}</section>`;
const closing = (h = 'Got half an idea? That is plenty.', text = 'A line, a feeling, a voice you can hear it in. Send it over and we will see where it goes.') => `<section class="closing reveal"><div class="wrap"><h2>${h}</h2><p>${text}</p><div class="actions">${contactBtn('Say hello', 'Just saying hello', 'btn light')}<a class="btn outline" href="/music">Hear the music</a></div></div></section>`;
const credits = () => (c.credits || []).length ? `<section class="wrap block reveal"><h2>Credits</h2><ul class="rows">${c.credits.map(k => `<li><h3>${safeUrl(k.url) ? `<a href="${esc(k.url)}" target="_blank" rel="noopener">${esc(k.title)}</a>` : esc(k.title)}</h3><p>${esc(k.role)}</p><span>${esc(k.year)}</span></li>`).join('')}</ul></section>` : '';
const substack = () => safeUrl(c.socials?.substack);
const substackHost = () => { const m = String(substack()).match(/substack\.com\/@([\w-]+)/) || String(substack()).match(/\/\/([\w-]+)\.substack\.com/); return m ? `https://${m[1]}.substack.com` : ''; };

const pages = {};

pages.home = () => {
  const tiles = [
    ['/music', 'Music', 'Press play and find a song that sounds like you.', c.images.songs],
    ['/story', 'Story', 'Piano at ten, a church song at fifteen, and the long way back.', c.images.story],
    ['/collab', 'Collab', 'Co-writes, and songs looking for the right voice.', c.images.collaborate],
    ['/news', 'News', 'Notes from the piano stool, straight from my Substack.', 'photo-bench.webp']];
  return `<section class="hero"><div class="wrap">
  <div class="hero-text">${eyebrow('Julian Chua · Songwriter · UK & US')}<h1>${accent(c.hero.headline)}</h1>
  <p class="lead">${esc(c.hero.text)}</p>
  <div class="actions"><a class="btn" href="/music">Hear the music</a><a class="btn ghost" href="/story">Read my story</a></div><p class="socials hero-soc">${socials()}</p></div>
  <figure class="hero-img">${img(c.hero.image, c.name + ', songwriter, smiling among pianos', true, '(max-width: 860px) 100vw, 46vw')}<span class="sticker s1" aria-hidden="true">♪ Piano since ten</span><span class="sticker s2" aria-hidden="true">First song at fifteen</span></figure></div></section>
  <div class="band qband" role="region" aria-label="Songwriters on songwriting, quotes with sources"><div class="track">${[0, 1].map(k => `<ul class="set"${k ? ' aria-hidden="true"' : ''}>${(c.quotes || []).map(q => `<li><i>♪</i><q>${esc(q.text)}</q><span class="by"><b>${esc(q.who)}</b>${safeUrl(q.url) ? `, <a href="${esc(q.url)}" target="_blank" rel="noopener"${k ? ' tabindex="-1"' : ''}>${esc(q.source)}</a>` : ''}</span></li>`).join('')}</ul>`).join('')}</div></div>
  <section class="wrap block"><ul class="tiles">${tiles.map(t => `<li class="reveal"><a href="${t[0]}">${img(t[3], t[1], false, '(max-width: 700px) 100vw, 25vw')}<span class="tt"><strong>${t[1]}</strong><small>${esc(t[2])}</small></span><b aria-hidden="true">→</b></a></li>`).join('')}</ul></section>`;
};

const labels = ['Age 10', 'Age 15', 'Then', 'Later', 'Full circle', 'Today'];
const chapters = (from, to) => `<div class="wrap story">${c.about.story.slice(from, to).map((s, i) => `<section class="chapter reveal${s.image && s.image !== c.images.about ? ' with-img' : ''}"><p class="when">${esc(s.when || labels[from + i] || '')}</p><div class="words"><h2>${esc(s.heading)}</h2>${paras(s.text)}</div>${s.image && s.image !== c.images.about ? shot(s.image, s.caption) : ''}</section>`).join('')}</div>`;
pages.story = () => `${title('My story', esc(c.about.headline), esc(c.about.intro || ''))}
<div class="wrap"><figure class="cover">${img(c.images.about, c.name + ' at a grand piano', true, '100vw')}</figure></div>
<section class="wrap numbers reveal" aria-label="At a glance"><dl>${[['10', 'the age I met the piano'], ['15', 'my first song, written for church'], ['5', 'genres I write in'], ['UK + US', 'the two markets I write for']].map(n => `<div><dt>${n[0]}</dt><dd>${n[1]}</dd></div>`).join('')}</dl></section>
${chapters(0, 3)}
<p class="next wrap"><a class="btn" href="/way-back">Keep reading: the way back</a></p>`;

pages['way-back'] = () => `${title('My story, part two', 'The way <em>back.</em>', 'Some detours, one big realisation, and a piano waiting exactly where I left it.')}
${chapters(3, 6)}
<section class="wrap block reveal"><header class="head"><div>${eyebrow('Along the way')}<h2>Slow afternoons and long walks</h2></div></header><div class="pair">${(c.clips || []).map(clip).join('')}</div><div class="trio">${(c.about.photos || []).map(p => shot(p.file, '')).join('')}</div></section>
${credits()}
<section class="wrap block reveal"><header class="head"><div>${eyebrow('How I write')}<h2>Things I try to remember</h2></div></header><ul class="notes">${c.philosophy.map(p => `<li><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p></li>`).join('')}</ul></section>
${closing(esc(c.about.closing), 'Tell me your version of the long way round. I would like to hear it.')}`;

const genreText = {
  Country: 'Stories first. A plain-spoken line, a real place, a chorus a whole room can sing back.',
  Pop: 'A melody that will not leave you alone, with something honest underneath the shine.',
  Rock: 'Big choruses and a bit of grit. Written at the piano, built to be played loud.',
  Alternative: 'The slightly sideways take. Odd corners, unexpected chords, feeling that is never too tidy.',
  'R&B': 'Groove, space and a vocal with room to breathe. Warm, close and a little bit vulnerable.' };
pages.music = () => {
  const players = [feed('youtube'), feed('soundcloud', 'SoundCloud: judefymusic'), feed('soundcloud2', 'SoundCloud: Julian Chua'), feed('spotify')].join('');
  const listen = players ? `<section class="wrap block tight"><h2 class="sr">Listen now</h2><div class="feeds">${players}</div></section>` : '';
  const chips = (key, label, list) => `<fieldset data-filter="${key}"><legend>${label}</legend>${list.map(v => `<button type="button" aria-pressed="false" data-value="${esc(v)}">${esc(v)}</button>`).join('')}</fieldset>`;
  const embeds = (c.spotifyEmbeds || []).map(e => ({ t: e.title, u: spotify(e.url) })).filter(e => e.u);
  return `${title('Music', 'Songs looking for <em>their voice.</em>', 'Press play. If one of these sounds like something you, or someone you know, should be singing, tell me.')}
${songs.length ? '' : listen}
<section class="wrap block tight"><header class="head"><div>${eyebrow('What I write')}<h2>Five sounds, one habit</h2></div></header><div class="sounds">${c.genres.map(g => { const t = genreText[g]; return t ? `<details class="reveal"><summary><span>${esc(g)}</span></summary><p>${esc(t)}</p><a href="/music?genre=${encodeURIComponent(g)}#song-library">See ${esc(g)} songs</a></details>` : ''; }).join('')}</div></section>
<section class="wrap block tight" id="song-library"><header class="head"><div><h2>Find a song</h2></div></header>
<div class="filters"><label class="search"><span class="sr">Search songs</span><input type="search" id="q" placeholder="Search by title, mood or lyric"></label>
${chips('platform', 'Listen on', ['YouTube', 'Spotify'])}${chips('genre', 'Genre', c.genres)}
<details class="morefilters"><summary>Mood and style</summary>${chips('mood', 'Mood', c.moods)}${chips('style', 'Style', c.styles)}</details>
<p class="count"><span id="count" role="status">${songs.length} songs</span> <button type="button" class="link" id="clear" hidden>Clear all filters</button></p></div>
<div class="grid" id="library">${songs.map(card).join('')}</div>
<div class="empty" id="none"${songs.length ? ' hidden' : ''}><h3>${songs.length ? 'Nothing matches that yet.' : 'The song shelf is being filled.'}</h3><p>Tell me the voice and the feeling you have in mind and I will see what I have.</p>${contactBtn('Tell me', 'Song placement enquiry')}</div></section>
${songs.length ? listen : ''}
${embeds.length ? `<section class="wrap block"><h2>On Spotify</h2><div class="embeds">${embeds.map(e => `<iframe title="${esc(e.t || 'Spotify')}" src="${e.u}" height="352" loading="lazy" allow="encrypted-media; clipboard-write"></iframe>`).join('')}</div></section>` : ''}
${c.youtube?.showLatest ? `<section class="wrap block" id="yt" hidden><h2>Latest on YouTube</h2><p>Recent uploads from my channel. Not every video is an original song.</p><div class="ytgrid"></div></section>` : ''}
${closing('Did one of these stick with you?', 'I would love to know which, and why.')}`;
};

const faqs = [
  ['Do you write for other artists or for yourself?', 'For other artists. I am a songwriter, not a performer, and the songs are written with other voices in mind.'],
  ['Which genres do you write?', 'Country, pop, rock, alternative and R&B, mostly for the UK and US.'],
  ['Can we co-write remotely?', 'Yes. A video call, a voice note and a shared lyric document is a perfectly good writing room.'],
  ['I am a singer. How do I hear what is available?', 'Start on the Music page, then tell me what you are looking for and I will see what fits.'],
  ['What should I put in my first message?', 'A line or two on who you are and what you have in mind is plenty. Links to your music help if you have them.']];
pages.collab = () => {
  const ways = [
    ['For singers', 'A song for your voice', 'If something of mine already feels like you, or nearly does, let us talk about it.', 'Song placement enquiry'],
    ['For songwriters', 'Two heads, one chorus', 'Bring your half-finished verse. I will bring mine. One of us will have the bridge.', 'Songwriting collaboration'],
    ['For artists', 'Writing towards you', 'Tell me who you are when nobody is watching, and we can write from there.', 'Artist collaboration'],
    ['For producers', 'A track looking for words', 'Send me a note about what you are building and the mood you are chasing.', 'Music production'],
    ['For publishers, labels and A&R', 'An open door', 'I am independent. Introductions, briefs and honest advice are all welcome.', 'A&R / record label enquiry']];
  const steps = [['You say hello', 'A few lines is enough. No pitch deck, no formalities.'], ['We swap ideas', 'Influences, stories, the song you wish you had written.'], ['We try something', 'A verse, a hook, a voice note. If it sparks, we carry on.']];
  return `<section class="hero compact"><div class="wrap"><div class="hero-text">${eyebrow('Collab')}<h1>Bring the story. <em>I will bring a piano.</em></h1><p class="lead">I write across country, pop, rock, alternative and R&amp;B, and I enjoy it most when someone else is in the room, even if the room is a video call.</p><div class="actions">${contactBtn('Start a conversation', 'Songwriting collaboration')}</div></div>
<figure class="hero-img">${img(c.images.collaborate, c.name + ' in a room full of pianos', true)}</figure></div></section>
<section class="wrap block"><ul class="ways">${ways.map(w => `<li class="reveal">${eyebrow(w[0])}<h3>${w[1]}</h3><p>${w[2]}</p>${contactBtn('Get in touch', w[3], 'link')}</li>`).join('')}</ul></section>
<section class="wrap block duo"><div><h2>How it tends to go</h2><ol class="steps">${steps.map(s => `<li class="reveal"><h3>${s[0]}</h3><p>${s[1]}</p></li>`).join('')}</ol></div>
<div>${eyebrow('Good to know')}<h2>Questions people ask</h2><div class="faq">${faqs.map(f => `<details class="reveal"><summary>${esc(f[0])}</summary><p>${esc(f[1])}</p></details>`).join('')}</div></div></section>
${closing()}`;
};

pages.news = () => {
  const host = substackHost();
  return `${title('News', 'Notes from <em>the piano stool.</em>', 'What I am writing, hearing and thinking about. The longer versions live on my Substack.')}
<section class="wrap block tight"><h2 class="sr">Latest articles</h2><div class="posts feature" data-news="6"><p class="muted">Fetching the latest…</p></div>
${substack() ? `<p class="center"><a class="btn" href="${esc(substack())}" target="_blank" rel="noopener">Visit my Substack</a></p>` : ''}</section>
${host ? `<section class="paper block"><div class="wrap split"><div>${eyebrow('By email')}<h2>Have the next one sent to you</h2><p>Subscribe through Substack and new notes land in your inbox.</p></div><iframe class="subscribe" title="Subscribe on Substack" src="${esc(host)}/embed" loading="lazy"></iframe></div></section>` : ''}
<section class="wrap block"><div class="more-link"><p>Clips, photos and day-to-day posts live on my socials.</p><a class="btn ghost" href="/elsewhere">See clips and socials</a></div></section>`;
};

pages.elsewhere = () => `${title('Elsewhere', 'Clips and <em>day to day.</em>', 'The bits in between the songs.')}
<section class="wrap block tight"><div class="feeds">${[feed('tiktok'), feed('instagram'), feed('facebook'), feed('bluesky')].join('')}</div></section>`;

pages.contact = () => `${title('Contact', 'Say hello. <em>I read every one.</em>', 'A song, a co-write or just a friendly note. It comes straight to me.')}
<section class="wrap contact"><div class="contact-side">${shot(c.images.contact, '')}<p>Email me at<br><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></p></div><div class="panel">${form('page')}</div></section>`;

pages.privacy = () => `<section class="wrap narrow legal"><h1>Privacy policy</h1>
<p>This website is run by ${esc(c.name)}, an independent songwriter based in the United Kingdom, who is the data controller. Contact: <a href="mailto:${esc(c.email)}">${esc(c.email)}</a>.</p>
<h2>What is collected</h2><p>When you use the contact form: your name, email address, subject, message and any optional details you add (company, role, country). Our hosting provider, Cloudflare, also processes technical data such as IP addresses to deliver and protect the site.</p>
<h2>Why, and the legal basis</h2><p>To read and reply to your enquiry, based on your consent and on our legitimate interest in responding to professional enquiries. Your details are not sold, not shared for advertising and not added to a mailing list.</p>
<h2>Who processes it</h2><p>Cloudflare (hosting and spam protection), an email delivery service (Resend or FormSubmit) and Google (the Gmail inbox). Some of these process data outside the UK, including in the United States, under their own safeguards.</p>
<h2>Embedded players and social feeds</h2><p>The Music and News pages show content from YouTube, SoundCloud, Spotify, TikTok, Instagram, Facebook, Bluesky and Substack. Opening those pages connects your browser to those companies, which may set cookies under their own policies. Article images and video thumbnails elsewhere on the site may be loaded from Substack and YouTube.</p>
<h2>Analytics</h2><p>${c.analyticsId ? 'Google Analytics runs only if you accept it in the cookie banner.' : 'No analytics cookies are used.'}</p>
<h2>How long it is kept</h2><p>Enquiries are kept for up to 24 months after the last contact, unless a working relationship or agreement requires longer.</p>
<h2>Your rights</h2><p>Under UK GDPR you can ask to access, correct, delete or restrict your data, object to its use, withdraw consent, or complain to the Information Commissioner's Office (ico.org.uk). Residents of California and other US states may ask to know, correct or delete their personal information; we do not sell or share it for targeted advertising. Email the address above to make a request.</p></section>`;

pages.terms = () => `<section class="wrap narrow legal"><h1>Terms and conditions</h1>
<h2>Ownership of the music</h2><p>All songs, lyrics, recordings, artwork and text on this site belong to ${esc(c.name)} or the credited owners and are protected by copyright.</p>
<h2>No licence without agreement</h2><p>You may listen for personal use and professional consideration. You may not record, copy, perform, release, adapt, sample, use for training AI systems or otherwise exploit any material without prior written permission. Listing a song as available does not guarantee it is still available or grant any rights.</p>
<h2>Unsolicited material</h2><p>Please do not send lyrics, recordings or other creative work through this site unless we have agreed to it first.</p>
<h2>Liability</h2><p>The site is provided as is. Third-party services and links are governed by their own terms.</p>
<h2>Law</h2><p>These terms are governed by the law of England and Wales.</p></section>`;

pages['404'] = () => `<section class="wrap narrow center legal"><h1>That page is off key.</h1><p><a class="btn" href="/">Back to the home page</a></p></section>`;

const nav = [['/', 'Home', 'home'], ['/music', 'Music', 'music'], ['/story', 'Story', 'story'], ['/collab', 'Collab', 'collab'], ['/news', 'News', 'news'], ['/contact', 'Contact', 'contact']];
const legalSeo = { privacy: 'Privacy policy', terms: 'Terms and conditions', '404': 'Page not found' };

function page(key) {
  const path = key === 'home' ? '/' : '/' + key;
  const seo = c.seo[key] || { title: `${legalSeo[key]} | ${c.name}`, description: `${legalSeo[key]} for ${c.name}, songwriter.` };
  const social = key === 'home' ? { t: `${c.name} | Original Songs & Songwriting Collaborations`, d: seo.description } : { t: seo.title, d: seo.description };
  const person = { '@type': 'Person', '@id': url + '/#person', name: c.name, jobTitle: 'Songwriter', url: url + '/', image: url + '/' + c.hero.image, description: c.about.intro, brand: { '@type': 'Brand', name: 'JC Music', logo: url + '/logo.png' }, email: 'mailto:' + c.email, knowsAbout: c.genres, sameAs: Object.values(c.socials || {}).filter(safeUrl) };
  const graph = [person, ...(key === 'collab' ? [{ '@type': 'FAQPage', mainEntity: faqs.map(f => ({ '@type': 'Question', name: f[0], acceptedAnswer: { '@type': 'Answer', text: f[1] } })) }] : []), { '@type': 'WebSite', '@id': url + '/#site', name: c.name, url: url + '/', publisher: { '@id': person['@id'] } }];
  if (key !== 'home') graph.push({ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: url + '/' }, { '@type': 'ListItem', position: 2, name: seo.title.split('|')[0].trim(), item: url + path }] });
  if (key === 'music') songs.forEach(s => graph.push({ '@type': 'MusicComposition', name: s.title, genre: s.genre, composer: { '@id': person['@id'] } }));
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(seo.title)}</title><meta name="description" content="${esc(seo.description)}">
${key === '404' ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}${path}">`}
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(c.name)}"><meta property="og:title" content="${esc(social.t)}"><meta property="og:description" content="${esc(social.d)}"><meta property="og:url" content="${url}${path}"><meta property="og:image" content="${url}/og-image.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:locale" content="en_GB">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(social.t)}"><meta name="twitter:description" content="${esc(social.d)}"><meta name="twitter:image" content="${url}/og-image.png">
<meta name="theme-color" content="#ffffff">${c.searchConsole ? `<meta name="google-site-verification" content="${esc(c.searchConsole)}">` : ''}
<link rel="icon" href="/favicon.ico" sizes="32x32"><link rel="icon" href="/favicon.png" type="image/png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/font-body.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/font-head.woff2" as="font" type="font/woff2" crossorigin><link rel="alternate" type="application/rss+xml" title="Julian Chua on Substack" href="${esc(substackHost())}/feed">
<link rel="stylesheet" href="/styles.css">
<script type="application/ld+json">${ld}</script>
<script>document.documentElement.className='js'</script><script src="/app.js" defer></script></head>
<body data-ga="${esc(c.analyticsId)}">
<a class="skip" href="#main">Skip to content</a>
<header class="top"><a class="logo" href="/"><img src="/logo-mark.png" alt="JC Music logo" width="133" height="132"><span>${esc(c.name)}</span></a>
<button class="menu" aria-expanded="false" aria-controls="nav"><span class="sr">Menu</span><i></i></button>
<nav id="nav" aria-label="Main">${nav.map(n => `<a href="${n[0]}"${n[2] === ({ 'way-back': 'story', elsewhere: 'news' }[key] || key) ? ' aria-current="page"' : ''}>${n[1]}</a>`).join('')}</nav></header>
<main id="main" tabindex="-1">${pages[key]()}</main>
<footer><div class="wrap foot">
<div class="bio"><a href="/" aria-label="JC Music, home"><img src="/logo.png" alt="JC Music" width="293" height="360" loading="lazy"></a><p>${esc(c.footerBio)}</p></div>
<nav aria-label="Footer"><h2>Explore</h2>${nav.map(n => `<a href="${n[0]}">${n[1]}</a>`).join('')}</nav>
<div><h2>Find me</h2><p class="socials">${socials()}</p><a class="mail" href="mailto:${esc(c.email)}">${esc(c.email)}</a></div></div>
<p class="wrap legalline">© ${new Date().getFullYear()} ${esc(c.name)} · JC Music. All rights reserved. <a href="/privacy">Privacy policy</a> <a href="/terms">Terms and conditions</a></p></footer>
<button type="button" class="fab" data-contact="Just saying hello">Say hello</button>
<dialog id="contact" aria-labelledby="dlg-title"><button class="close" aria-label="Close">×</button><h2 id="dlg-title">Say hello</h2>${form('modal')}</dialog>
<aside id="dock" hidden aria-label="Music player"><div class="bar"><span class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span><p><small id="pstate">Ready</small><strong id="ptitle"></strong></p><button id="pclose" aria-label="Close player">×</button></div><div id="pbody"></div></aside>
</body></html>`;
}

for (const key of Object.keys(pages)) fs.writeFileSync(`${out}/${key === 'home' ? 'index' : key}.html`, page(key));

// Static files. Uploads are published only if something visible uses them.
const used = new Set([c.hero.image, ...Object.values(c.images || {}), ...(c.about.story || []).map(x => x.image), ...(c.clips || []).flatMap(x => [x.file, x.poster]), c.about.portrait, ...(c.about.photos || []).map(p => p.file), ...songs.flatMap(s => [s.art, s.audio])].flatMap(f => f ? [f, f.replace(/\.webp$/, '-sm.webp')] : [f]).filter(Boolean));
for (const f of fs.readdirSync('.')) {
  const isAsset = /\.(css|woff2|png|ico|svg|jpe?g|webp|mp3|mp4|m4a|webmanifest)$/i.test(f) || ['app.js', 'admin.js', 'admin.html'].includes(f);
  if (isAsset && (!f.startsWith('upload-') || used.has(f))) fs.copyFileSync(f, `${out}/${f}`);
}
fs.writeFileSync(`${out}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', '/music', '/story', '/way-back', '/collab', '/news', '/elsewhere', '/contact', '/privacy', '/terms'].map(p => `<url><loc>${url}${p}</loc></url>`).join('')}</urlset>`);
fs.writeFileSync(`${out}/robots.txt`, `User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${url}/sitemap.xml\n`);
// Public settings the server needs
fs.writeFileSync(`${out}/_config.json`, JSON.stringify({ email: c.email, youtube: c.youtube, substack: substackHost() }));
console.log(`Built ${Object.keys(pages).length} pages, ${songs.length} published songs.`);
