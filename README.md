# Doyer 🐤

A cute, pushy little bird (Doy) that bugs you until you do the things you said you'd do. Streaks, XP, gems, streak freezes, buddies who can see your streaks and poke you, and nags that get louder as your deadline gets closer.

- `app/`: Expo (React Native) app. Web first, and the same code builds for iOS and Android.
- `api/`: Cloudflare Worker (Hono) with D1 (data), R2 (photo/video proof), Cron (the nag engine, every 5 min), Web Push. The worker also serves the web app, so it's all one deploy on one URL.

## Deploy your own (one command)

```sh
npm install
npm run setup
```

This logs you into Cloudflare (if needed), creates the D1 database and R2 bucket, generates push keys, runs migrations, builds the web app and deploys it. Run `npm run deploy` after changes (same script: it skips whatever is already set up).

On iPhone, web push only works after "Add to Home Screen" (the app tells people this).

## Develop

```sh
npm start         # builds the web app and serves app + API on http://localhost:8787
npm run dev:app   # optional: Expo hot reload on :8081, talking to the API on :8787
npm test          # streak / nag / freeze logic tests
npm run fmt
```

Local dev uses the **real** Cloudflare database and proof bucket (`"remote": true` in `api/wrangler.jsonc`), so you see the same users, goals and buddies as the deployed app. Migrations run against it on `npm start`, and the first `npm start` on a fresh clone runs setup. Push keys live in `api/.dev.vars` and are shared with prod by `npm run deploy`. Keep that file, and copy it to any other machine you develop on.

Live-update sockets (Durable Objects) are always local in dev, so the dev server and the deployed app don't see each other's live toasts. Push notifications and data are shared.

Run the nag cron by hand: `curl "http://localhost:8787/__scheduled?cron=*/5+*+*+*+*"`. Careful: this sends real nags to real users, though the deployed cron won't send them twice.

## How the nagging works

Each goal has days of the week and an optional deadline. Nags start 6 hours before the deadline (a 10 PM deadline starts at 4 PM) and get denser and more dramatic: every hour, then every 30 min, then 15, 10 and 5 minutes before. Doy's face goes from happy to worried to angry to panicked. Messages name a random buddy ("Don't let Josh down!"). Goals with no deadline are nagged as if due at 9:30 PM and must be done by midnight. Goals can instead be set to **Just once**: a single friendly heads-up 5–60 minutes before the time, which suits things like bedtime, a retainer or meds (those presets default to it). All of this is in `api/src/logic.ts`.

### Team-ups

On the Buddies tab, tap **🤝 Team up** on a buddy's goal. You pick a 7, 14 or 30-day challenge or no end, and either get your own copy of their goal or link one you already have. Once they say yes, every scheduled day you **both** check in is a team day: +5 💎 each, and the team streak grows. Nags name your partner and know whether they've already done theirs ("Josh already did theirs ✅ Your turn!"). Your partner hears right away when you finish your part. Missing a day resets the team streak, and a time-boxed challenge fails. Finishing a challenge pays 5 💎 per day each, plus a big treasure chest.

### Treasure chests

Every 5 check-ins earns a treasure chest you tap to open. The prize is random: usually 10–30 💎, sometimes a streak freeze, rarely 50 or a 150 💎 jackpot. Big chests from finished team challenges have better odds. Prizes are rolled on the server (`rollChest` in `api/src/logic.ts`), so the odds are easy to tweak.

### Live updates

The app keeps a WebSocket open to `/api/live`. Each user has an `Inbox` Durable Object (`api/src/live.ts`) that holds their connections (hibernating, so idle sockets cost nothing). New buddies, cheers, pokes, friends checking in, nags and streak changes show up instantly as a Doy toast, and your other devices refresh when you change something. Push notifications still cover the times the app is closed.

## Rewards

- XP per check-in (more for longer streaks), levels, and milestones at 3, 7, 14, 30, 50, 100… days.
- 💎 Gems: +5 per check-in, +2 for proof, +25 per milestone, +20 per level up.
- 🧊 Streak Freeze (50 gems, hold up to 2): used automatically when you miss a day.
- 🩹 Streak Repair (100 gems): buy back a broken streak until the end of your next scheduled day.

## Adding activities

Built-in activities (and their animated Doy scenes) live in `app/src/lib/activities.ts`. Each entry has an emoji prop and an animation preset (`bounce`, `drum`, `strum`, `run`, `float`, `lift`, `read`, `wiggle`, `wear`, `clean`, `cook`). Optional extras:

- `ideas`: quick picks in the goal editor (e.g. Wear device → Retainer / Glasses / Hand brace, Diet → 5:2 fast day). An idea can swap the prop (and where Doy wears it), and preset the wording, days, deadline and checklist. Goals remember the variant as `activity:idea`.
- `steps`: checklist suggestions. Any goal can have a checklist. It shows as checkboxes on the Today card, ticking the last box checks the goal in, and nags list what's still left.

New presets go in `app/src/components/Character.tsx`, hand-drawn props in `Instruments.tsx`. Props that have to be held a certain way (instruments at the beak, bikes ridden, yoga mat) are in `POSES` in `Character.tsx` and apply to custom activities too. Open `/gallery` to see every scene at once. Users can also make their own activities in the app.

## Native apps later

The app already uses Expo push tokens on native, and the worker sends them through Expo's push service. To ship to the stores: `npx eas-cli@latest init`, set `EXPO_PUBLIC_API_URL` to your worker URL, then `eas build`.
