# WishMD

Pakistan’s professional network for healthcare (v2). A LinkedIn-style social platform: anyone joins as a member;
healthcare professionals verify their licence to earn a badge, unlock HCP-only content and filter their feed.
Built to run on one Hostinger VPS with Docker. Requirements: see the SRS v2 document.

```
apps/
  api/   NestJS + Drizzle ORM + PostgreSQL  (REST API, Socket.IO realtime)
  web/   Next.js 15 + Tailwind 4             (landing page, social app, admin console)
deploy/  Caddyfile (HTTPS + routing), backup script
docker-compose.yml       production stack: Postgres, MinIO, API, Web, Caddy
docker-compose.dev.yml   Postgres for local development
```

## What is built

**Accounts**
- Sign-up: email → 6-digit code (only once, to confirm the email) → name, password, headline, city → signed in
- Log in with email + password; forgot password with an emailed code; change password; sign out of all devices
- Passwords hashed with scrypt; httpOnly cookies, refresh-token rotation, rate limits on every auth route

**Profiles (LinkedIn style)**
- Public profile at `/in/<handle>`: photo, cover, headline, about, city, experience, education, activity
- Verified credential card (profession, specialty, council, date). Email and registration number are never shown
- Profile editor, custom profile link, optional phone shown only to signed-in members

**Verification**
- Any member applies: profession, council (PMDC, PNMC, PCP, AHPC, college), registration number, specialty,
  licence + CNIC + selfie (students: student ID). Human review in the admin console
- Approval sets role (Doctor / HCP / Student), adds the badge and joins the official specialty group

**Feed and posts**
- Post audience: Everyone, Verified HCPs only, My specialty only (HCPs only can choose the last two)
- Feed filters for verified HCPs: All, General, My specialty, HCPs only, Following; members get All / Following.
  The choice and Top/Latest sort are remembered. “My specialty” also covers specialties you follow (Settings)
- One audience rule (`apps/api/src/common/visibility.ts`) applied to feed, profile, search, single post links,
  comments and media files
- Posts with photos, one video (up to 200 MB, converted to 720p), documents; #tags; clinical case template with
  consent check; edit, delete, repost (public posts), save; reactions (Like, Insightful, Support); threaded comments
- Trending tags

**Network, groups, messages**
- Connections (request / accept / ignore / remove), follow, block, “People you may know”
- Groups: Public, HCP-only, Private (admins add members); an official HCP-only group for every specialty
- Real-time messages; people who are not connected arrive as message requests
- Notifications for connections, comments, reactions, reposts, messages, verification

**Admin console (Admin, Verifier, Moderator)**
- Stats, verification queue, reports (remove content, suspend user, delete group), articles, users, specialties, audit log

## Run locally (VS Code)

Requirements: Node 22, pnpm 10, Docker Desktop (for Postgres).

```bash
pnpm install
docker compose -f docker-compose.dev.yml up -d
cp .env.example .env
```

Edit `.env` for local use:

```
DATABASE_URL=postgresql://wishmd:wishmd@localhost:5432/wishmd
JWT_SECRET=any-long-random-string
OTP_SECRET=another-long-random-string
APP_URL=http://localhost:3000
COOKIE_SECURE=false
DEV_LOG_OTP=true          # prints login codes in the API terminal
ADMIN_EMAILS=you@example.com
SEED_DEMO=true            # demo members and posts for testing (never on the live server)
UPLOAD_DIR=./uploads
```

Also copy `apps/web/.env.example` to `apps/web/.env.local` (the web app reads its own env file).

Then:

```bash
pnpm --filter @wishmd/api build
pnpm db:migrate
pnpm db:seed
pnpm dev          # API on :4000, web on :3000
```

Log in at http://localhost:3000/login with your `ADMIN_EMAILS` address; the code appears in the API terminal.
Demo members log in with password `Demo12345`: `demo.ayesha-khan@wishmd.test` (dermatologist), `demo.bilal-ahmed@wishmd.test` (cardiologist), `demo.nadia-hussain@wishmd.test` (nurse), `demo.fatima-noor@wishmd.test` (member) and others. To become admin, sign up with an email listed in `ADMIN_EMAILS`.

For a fuller fictional community with portraits, covers, groups, posts and messages, run this after the local seed:

```bash
(cd apps/api && node --env-file=../../.env dist/src/db/seed-community.js)
```

Set `COMMUNITY_DOCTOR_EMAIL` and `COMMUNITY_MEMBER_EMAIL` in your local environment to connect the
two featured profiles to existing local accounts with the corresponding roles. Their handles are
`dr-dani-ahmed` and `dani-ahmed-patient`.

**Changing the database:** edit `apps/api/src/db/schema.ts`, then run `pnpm db:generate` to create a migration
in `apps/api/drizzle/`, then `pnpm db:migrate`.

## Deploy to a Hostinger VPS

1. **Buy a VPS** (KVM 4 is a good start: 4 vCPU, 16 GB RAM). Choose the Ubuntu 24.04 with Docker template.
2. **Point your domain**: in DNS add an `A` record for `wishmd.pk` (and `www`) to the VPS IP.
3. **SSH in** and get the code:
   ```bash
   ssh root@YOUR_VPS_IP
   mkdir -p /opt && cd /opt
   git clone https://github.com/YOUR_ACCOUNT/wishmd.git && cd wishmd
   cp .env.example .env && nano .env
   ```
   Fill `DOMAIN`, `JWT_SECRET`, `OTP_SECRET`, `POSTGRES_PASSWORD`, `S3_SECRET_KEY` (each from `openssl rand -hex 32`),
   your SMTP details and `ADMIN_EMAILS`.
4. **Start everything**:
   ```bash
   docker compose up -d --build
   docker compose logs -f api      # watch the first start: migrations + seed
   ```
   Caddy fetches the HTTPS certificate automatically. Open https://wishmd.pk.
5. **Firewall**: in hPanel → VPS → Firewall, allow only 22, 80 and 443.
6. **Backups**: `crontab -e` and add
   `0 3 * * * cd /opt/wishmd && sh deploy/backup.sh >> /var/log/wishmd-backup.log 2>&1`.
   Also copy the `backups/` folder off the server regularly.

**Updating the live site** after you push changes from VS Code:

```bash
cd /opt/wishmd && git pull && docker compose up -d --build
```

Prefer a dashboard? Install Coolify on the VPS and point it at this repository’s `docker-compose.yml`;
it will rebuild on every git push.

## Media storage

Videos fill disks quickly. A 720p minute is roughly 10–20 MB after conversion. Watch disk space with `df -h`
on the VPS; when it grows, point `S3_ENDPOINT` at Cloudflare R2 or another S3 service instead of the local MinIO
(no code change). Install ffmpeg locally (`brew install ffmpeg` / `choco install ffmpeg`) to process videos in
development; the Docker image already includes it.

## Email (sign-up and reset codes)

Any SMTP service works. Resend: create an account, verify your domain (adds SPF/DKIM records), create an API key,
then set `SMTP_HOST=smtp.resend.com`, `SMTP_USER=resend`, `SMTP_PASS=<api key>`, `MAIL_FROM=WishMD <no-reply@wishmd.pk>`.

## Not built yet (next phases)

- Mobile apps (React Native / Expo) on this same API, with push notifications. Note: the Edylinn Google Play
  account is terminated, so publish Android under a new WishMD developer account
- Polls, @mentions, articles editor for HCPs, weekly email digest, per-type email notification settings UI
- WishMD for Business portal (pharma surveys and sponsored content)
- Google sign-in, Urdu interface, Meilisearch once search volume grows

## Before launch checklist

- [ ] Legal review of PMDC rules and of the terms, privacy policy and community guidelines
- [ ] Terms of use, privacy policy and medical disclaimer pages (English and Urdu)
- [ ] `SEED_DEMO=false` and `DEV_LOG_OTP=false` on the server
- [ ] Real SMTP with SPF/DKIM so codes reach inboxes
- [ ] Backups running and a restore tested once
- [ ] Penetration test of the live site
