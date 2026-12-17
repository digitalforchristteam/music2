# Julian Chua – songwriter website

## 1. Put it on GitHub (5 minutes)
1. Unzip the download on your computer.
2. On github.com press **+ → New repository**. Name it `julian-chua-website`, choose **Private**, press **Create repository**.
   Private matters: hidden songs and unfinished lyrics are stored in this repository.
3. Click **uploading an existing file**, open the unzipped folder, select **all the files**, drag them in and press **Commit changes**.

## 2. Publish with Cloudflare
1. Sign in at dash.cloudflare.com → **Workers & Pages → Create application** → import / connect a **GitHub** repository.
2. Allow access to `julian-chua-website` and select it.
3. Project name: `music1` (it must match the `name` in wrangler.jsonc exactly). Leave **Build command** empty. Deploy command: `npx wrangler deploy`.
4. Press **Save and Deploy**. After a minute or two you get an address ending `workers.dev`.

## 3. Switch on the contact form (do this straight away)
1. On your live site, send yourself a test message from the Say hello page. The first one shows an error. That is expected.
2. FormSubmit (a free service) emails **julian.chua.music@gmail.com** an activation link. Check spam. Click it.
3. Send another test and confirm it arrives. Activation is per website address, so repeat this after adding your own domain.

### Optional upgrade: Resend and Turnstile (more reliable, with CAPTCHA)
1. Sign up at resend.com **using julian.chua.music@gmail.com** and create an API key.
2. Cloudflare → your project → **Settings → Variables and Secrets** → add a **Secret** named `RESEND_API_KEY`.
3. Once you own a domain and verify it in Resend, add `FROM_EMAIL`, for example `Website <hello@yourdomain.com>`.
4. For CAPTCHA: Cloudflare → **Turnstile** → add your site. Add the secret as `TURNSTILE_SECRET_KEY`, and paste the site key into Admin → SEO & settings. Do both together.

## 4. Admin access (adding songs, no code)
Create your key once: github.com → your photo → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
- Repository access: **Only select repositories** → `julian-chua-website`
- Permissions: **Contents → Read and write**
- Choose an expiry date, generate, and copy the token. Keep it in a password manager and never share it.

Then open `yoursite/admin`, enter `yourname/julian-chua-website`, branch `main`, and the token.

## News page
Articles come from your Substack feed automatically and refresh about hourly. Publish on Substack; nothing to do here. Social profile addresses (Admin → Links & contact) appear as footer icons.

## Everyday tasks (all in /admin)
| To do this | Go to |
|---|---|
| Add a song | Songs → + Add song → fill in → untick **Hide from website** → Publish changes |
| Feature or reorder | Songs → tick **Feature**, or **Move up / Move down** |
| Change biography or photos | Home & About tabs |
| Swap the photos on each page | Photos tab; chapter photos are in Home & About → Story chapters |
| Add a release or collaboration | Credits → + Add credit (the section appears once there is one) |
| Social links, email, YouTube, Spotify | Links & contact |
| Genres, moods, styles | Categories (after renaming one, re-select it on affected songs) |
| Page titles, descriptions, domain | SEO & settings |

Always press **Publish changes**, then wait 1–2 minutes and refresh.
For the persistent music bar across pages, upload an MP3/M4A (under 20 MB). YouTube and Spotify links work too.
Never re-upload the original `content.json` to GitHub: it would replace your edits.

Your two video clips (`clip-*.mp4`) play silently on the home and Story pages.

## YouTube (optional automatic feed)
1. At console.cloud.google.com create a project → **APIs & Services → Library** → enable **YouTube Data API v3** → **Credentials → Create API key**. Restrict it to that API.
2. Cloudflare → project → Settings → Variables and Secrets → add secret `YOUTUBE_API_KEY`.
3. Admin → Links & contact: paste your channel link, tick **Show Latest from YouTube**, publish.

New videos appear within about an hour in a separate "Latest from YouTube" list (24 newest public uploads). They are never added to your song catalogue unless you use **Import videos from YouTube** and unhide them.

## Spotify
Spotify has no automatic sync here. In Spotify choose **Share → Copy link** and paste it into a song, or into Links & contact → Spotify players. Visitors may only hear previews unless signed in to Spotify.

## Your own domain
Buy one (Cloudflare → Domain Registration is simplest) → project → **Settings → Domains & Routes → Add → Custom domain**. Then put it in Admin → SEO & settings → Your domain.
Then add it at search.google.com/search-console, submit `/sitemap.xml`, and paste the verification code into Admin.
Google Analytics: paste your `G-` ID into Admin; visitors are asked for consent first.

## Costs
GitHub, Cloudflare, FormSubmit, Resend and the YouTube API all have free tiers that should cover a portfolio site (check current limits). A domain is a yearly fee.

## Maintenance and backups
GitHub keeps every past version (open `content.json` → **History**). Every few months: play each song, send a test message, check links, renew the GitHub token when it expires.

## After launch, check
- [ ] Contact form arrives in Gmail
- [ ] Every song plays on your phone
- [ ] Share the link to yourself on WhatsApp: the preview image shows
- [ ] pagespeed.web.dev scores (not yet measured)

## Before pitching
- Register your songs (for example with PRS for Music in the UK) and keep dated copies before publishing lyrics.
- Lead with your three strongest songs and tick them as Featured.
- In outreach emails, link straight to a genre: `yoursite/songs?genre=Country`.
- Have the privacy policy and terms checked by a professional; they are a starting template.
