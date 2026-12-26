<div align="center">

<img src="app/icon.svg" width="72" height="72" alt="Stackadate icon showing stacked availability bars" />

# Stackadate

**A real-time group scheduling workbench where everyone gets a distinct color, votes on dates or time slots, and chats in one place — no accounts required.**

[![Live Demo](https://img.shields.io/badge/Live-stackadate.vercel.app-10B981?style=flat-square&logo=vercel&logoColor=white)](https://stackadate.vercel.app/)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js&logoColor=white)](#tech-stack)
[![React](https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react&logoColor=61DAFB)](#tech-stack)
[![Supabase](https://img.shields.io/badge/Supabase-Auth%20%2B%20Realtime-3ECF8E?style=flat-square&logo=supabase&logoColor=white)](#database-and-security)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=flat-square&logo=typescript&logoColor=white)](#tech-stack)

[How it works](#how-it-works) · [Features](#features) · [Architecture](#architecture) · [Database & Security](#database-and-security) · [Getting Started](#getting-started) · [Deployment](#deployment)

</div>

---

## Overview

**Stackadate** is a fast, dark-mode scheduling room built with Next.js, React, and Supabase. Create a room with a candidate date window (1–62 days), share a single link, and watch everyone's availability merge live on a seamless hairline calendar.

There are no passwords, sign-up walls, or permanent data trails. Every browser receives a silent anonymous Supabase session, rooms auto-delete after the retention window you choose (`10` to `180` days), and a private `#key=` link lets you move your identity to another device whenever you need to.

> **Live app:** [stackadate.vercel.app](https://stackadate.vercel.app/)

---

## How it works

| In the app | What happens underneath |
| --- | --- |
| **Create a room** | Silent anonymous sign-in (`db.auth.signInAnonymously()`) provisions a session in `localStorage`. The room is inserted with a server-enforced `expires_at` timestamp and you are added as its first member and owner. |
| **Share one link** | Guests open `/r/[id]`, enter a display name, and join the room immediately. A PostgreSQL trigger generates a private recovery key in `keys` so anyone can reclaim their identity on another browser via `claim(k)`. |
| **Click or drag dates** | Optimistic local refs (`myDaysRef` / `mySlotsRef`) update the UI immediately. A serialized write queue (`flushMemberUpdates`) batches rapid taps into the latest array so overlapping requests never overwrite each other. |
| **Switch Range Lines ↔ Slot Dots** | Range Lines renders continuous colored ribbons across consecutive days (plus outlined bars for time-slot-only votes). Slot Dots shows colored dots for every person free on that date or any slot on it. |
| **Vote on time slots & lock** | Owners add or delete candidate times per day and can lock the winning date. Guests export the confirmed date as an `.ics` calendar file. |
| **Discuss in real time** | Supabase Realtime (`postgres_changes`) pushes updates across `rooms`, `members`, and `messages` to every connected client. Time slots can be quoted directly inside chat messages. |

---

## Features

- **Void Black macOS-inspired workbench** — crisp `1px` hairline calendar grid with a single-frame desktop layout (`100vh`) and internal scrolling in **Time slots** and **Discussion**.
- **Unique color per member** — distinct dark-mode hues carried across avatars, roster counts, range ribbons, slot dots, vote progress bars, and chat names.
- **Click-and-drag range painting** — press and swipe across days to select or erase an entire stretch in one smooth motion.
- **Instant optimistic syncing** — serialized write queue with refresh/Realtime sequence guards eliminates stale-click race conditions during fast toggling.
- **Hover popovers** — per-day tooltips show who is available (distinguishing full-day vs. `(slot)` votes) and who is still pending, auto-positioning near viewport edges.
- **Top-3 dates strip & quick actions** — ranked leading dates in the left inspector with one-click jump, owner lock/unlock, **Add weekends**, and **Clear my dates**.
- **Time slots & live chat** — add/delete slots (owner), vote with progress meters, quote a slot inside chat messages, and jump straight back to that date from the message chip.
- **Mobile-first tab bar** — sticky bottom `Calendar / Slots / Chat` switcher on narrow screens (`<= 820px`).
- **Auto-expiring rooms** — choose `10`, `15`, `30`, `90`, or `180` days; expired rooms, votes, keys, and chat are purged hourly via `pg_cron`.
- **Technical SEO & privacy** — sitemap, robots rules (`Disallow: /r/`), `noindex` on private room routes, JSON-LD `WebApplication` schema, web manifest, SVG favicon, and dynamic `1200×630` Open Graph preview card.

---

## Architecture

```mermaid
sequenceDiagram
    participant U as Browser (Next.js App)
    participant Q as Optimistic Ref & Queue
    participant S as Supabase (Auth + Postgres + RLS)
    participant R as Supabase Realtime

    U->>S: signInAnonymously() (if no session)
    U->>Q: Rapid date / slot taps
    Q-->>U: Instant UI update (0ms)
    Q->>S: Serialized UPDATE members (latest array)
    S-->>R: postgres_changes broadcast
    R-->>U: Sync other members, slots, lock & chat
    Note over Q,U: Local pending edits are never overwritten by stale reads
```

---

## Tech Stack

- **Framework:** [Next.js 16](https://nextjs.org/) (App Router, Turbopack)
- **UI:** [React 19](https://react.dev/) + custom CSS design system (`Inter` & `JetBrains Mono` via `next/font/google`)
- **Backend & Realtime:** [Supabase](https://supabase.com/) (PostgreSQL, Anonymous Auth, Row Level Security, Realtime, `pg_cron`)
- **Language:** TypeScript 7
- **CI/CD:** GitHub Actions (`npx tsc --noEmit` + `npm run build`) & [Vercel](https://vercel.com/)

---

## Database and Security

All tables and policies live in [`supabase/schema.sql`](supabase/schema.sql):

- **Tables:** `rooms`, `members`, `messages`, and `keys` — all protected with **Row Level Security (RLS)**.
- **Public key safety:** Only `NEXT_PUBLIC_SUPABASE_URL` and the publishable key (`sb_publishable_...`) are used in the browser; no `service_role` key is required or exposed.
- **Immutable expiry:** A `before insert or update` trigger (`set_expiry`) enforces `created_at`, `keep_days`, and `expires_at` on the server so clients cannot extend or bypass room deletion.
- **Private recovery keys:** Each member row gets a unique UUID in `keys` readable only by that user (`auth.uid()`). Opening `/r/[id]#key=<uuid>` strips the hash from the URL and invokes `claim(k)`.
- **Unlisted rooms:** Room routes carry `robots: { index: false, follow: false }` and `/r/` is disallowed in `robots.txt` so group rooms are never indexed by search engines.
- **Automatic cleanup:** An hourly `pg_cron` job (`delete-expired-rooms`) removes expired rooms; cascading foreign keys remove their members, keys, and chat.

---

## Project Structure

```text
Stackadate/
├── app/
│   ├── globals.css              # Void Black design system & responsive layouts
│   ├── layout.tsx               # Fonts, SEO metadata, and JSON-LD schema
│   ├── page.tsx                 # Workbench homepage & room creation
│   ├── icon.svg                 # Brand favicon
│   ├── manifest.ts              # Web app manifest
│   ├── opengraph-image.tsx      # Dynamic 1200×630 social preview card
│   ├── robots.ts                # Crawler rules (allows /, disallows /r/)
│   ├── sitemap.ts               # Dynamic sitemap.xml
│   └── r/[id]/
│       ├── layout.tsx           # noindex metadata for private rooms
│       └── page.tsx             # Live room: calendar, slots, chat & mobile tabs
├── components/
│   └── BrandMark.tsx            # Stackadate geometric logo mark
├── lib/
│   ├── db.ts                    # Supabase client & anonymous session helper
│   └── site.ts                  # Central canonical site URL & metadata config
├── supabase/
│   └── schema.sql               # Tables, triggers, RLS, RPCs, realtime & pg_cron
├── public/
│   └── google5d61af72812b70ed.html  # Google Search Console verification
├── .github/workflows/ci.yml     # Typecheck and production build workflow
├── .env.example                 # Environment variable template
└── package.json
```

---

## Getting Started

1. **Clone the repository**
   ```bash
   git clone https://github.com/vanshshah37/Stackadate.git
   cd Stackadate
   ```
2. **Set up Supabase**
   - Create a project at [supabase.com](https://supabase.com).
   - Open **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql).
   - *(If `pg_cron` isn't enabled yet, turn it on under **Database → Extensions** and re-run the last two lines.)*
   - Go to **Authentication → Sign In / Providers**, enable **Allow anonymous sign-ins**, and click **Save changes**.
3. **Configure environment variables**
   Copy `.env.example` to `.env.local` and fill in your credentials from **Project Settings → API Keys**:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_KEY=your-publishable-key
   # Optional: override canonical URL for custom domains
   # NEXT_PUBLIC_SITE_URL=https://stackadate.vercel.app
   ```
4. **Install and run locally**
   ```bash
   npm install
   npm run dev
   ```
   Open `http://localhost:3000`. To test real-time sync, copy a room link and open it in an incognito window.

---

## Deployment

1. Import **`vanshshah37/Stackadate`** in [Vercel](https://vercel.com/new).
2. Add the environment variables (set type to **Config**):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_KEY`
   - *(Optional)* `NEXT_PUBLIC_SITE_URL` if attaching a custom domain
3. Click **Deploy**. Every push to `main` builds and deploys automatically.
4. Submit `https://stackadate.vercel.app/sitemap.xml` in [Google Search Console](https://search.google.com/search-console).

---

## Verification

Run the same checks configured in GitHub Actions:

```bash
npx tsc --noEmit
npm run build
```

---

<div align="center">
  <sub>Built with Next.js, React, and Supabase · <a href="https://stackadate.vercel.app/">stackadate.vercel.app</a></sub>
</div>
