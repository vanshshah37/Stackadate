# Stackadate

Group scheduling workbench built with Next.js, React, and Supabase. Pick candidate dates, share one link, see everyone's availability merge in real time, vote on time slots, and chat in one place.

## Features

- **Zero-account rooms** — silent anonymous Supabase auth stored per browser.
- **Unique color per person** — vivid dark-mode hues carried across calendars, ribbons, dots, slots, and chat.
- **Range Lines & Slot Dots** — continuous overlapping bars, click-and-drag range painting, and availability dots for both full-day and time-slot votes.
- **Hover popovers & Top-3 dates** — instant per-day availability breakdown and ranked leading options.
- **Time slots & live chat** — vote on exact times, quote slots in chat, delete slots (owner), and export locked dates as `.ics`.
- **Single-frame desktop & mobile tabs** — fits cleanly on desktop with a sticky `Calendar / Slots / Chat` bottom bar on phones.
- **Auto-expiring rooms** — server-enforced retention window (`10`–`180` days) with hourly `pg_cron` cleanup.
- **Private recovery link** — move your identity/ownership to another browser via `#key=...`.

## Setup

1. Create a [Supabase](https://supabase.com) project and run [`supabase/schema.sql`](supabase/schema.sql) in the SQL Editor.
2. In **Authentication → Sign In / Providers**, enable **Allow anonymous sign-ins** and click **Save changes**.
3. Copy `.env.example` to `.env.local` and fill in your project URL and publishable key:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_KEY=your-publishable-key
   ```
4. Install and start locally:
   ```bash
   npm install
   npm run dev
   ```

## Deploy (Vercel)

1. Push this repository to GitHub.
2. Import it in [Vercel](https://vercel.com).
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_KEY` in Environment Variables and deploy.
