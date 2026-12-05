# HealthOps

**Simulate before you change.** HealthOps lets you test a habit change against your own sleep and day data before you commit to it. You ask "what if I stop coffee at 14:00?" and see two futures side by side, current you and changed you, as honest ranges instead of single numbers.

Meta Hackathon 2026 · Case A2, Health and wellbeing. Habits only: no drugs, no doses, no diagnosis.

HealthOps is a mobile app (iOS, Android and web, built with Expo) on a Firebase backend:

- **Today**: the what-if simulation, two futures, the bad-day reality check and a shareable "Future me" card.
- **Lab**: caffeine kinetics, the two-process sleep model, recovery and a 14-day n-of-1 experiment.
- **Snap**: photograph a meal or a drink and get its calories. The photo model is a placeholder for now.
- **Feed**: the app's own social feed. Post, like, share Future me cards.
- **Me**: points, badges, logged nights and the leaderboard. The scoring rules are placeholders for now.

`demo/index.html` is the original single-file concept demo. The app's formula engine reproduces it number for number (see [Engine tests](#engine-tests)).

## Run the mobile app

You need Node 20 or newer and the **Expo Go** app on your phone (App Store or Google Play, SDK 58).

```bash
cd mobile
npm install
cp .env.example .env      # then fill in the Firebase values, see "Firebase setup"
npx expo start
```

Scan the QR code with the camera (iOS) or the Expo Go app (Android). Press `w` in the terminal to open the web version.

- **The phone does not connect** (common on university and event Wi-Fi, which isolates devices): run `npx expo login` once (free Expo account), then `npx expo start --tunnel`.
- **You changed `.env`**: restart with `npx expo start -c`. Expo reads it only at start.
- **"Try with demo data"** on the sign-in screen opens an anonymous account filled with Ece's 30 synthetic nights, so every screen has data without typing anything.

## Firebase setup

The app uses the free Spark plan: Authentication and Cloud Firestore. Cloud Storage and Cloud Functions need the paid Blaze plan, so photos are shrunk and stored inside their Firestore documents (`mobile/src/services/media.ts`).

1. [Firebase console](https://console.firebase.google.com) → **Create a project** → turn Google Analytics off → **Create**.
2. **Build → Authentication → Get started → Sign-in method**: enable **Email/Password** and **Anonymous**.
3. **Build → Firestore Database → Create database** → Standard edition → a European location such as `europe-west3` (it cannot be changed later) → **production mode**.
4. **Firestore → Rules**: paste [`firestore.rules`](firestore.rules) and **Publish**. (Or `firebase deploy --only firestore:rules` with the Firebase CLI; `firebase.json` is ready.)
5. **Project Overview → `</>` (Web app)** → register → copy the `firebaseConfig` values into `mobile/.env`.

The web config identifies the project; it is not a secret, because the security rules protect the data. It still stays out of git (`.env` is ignored), so share it with teammates directly.

### Offline development

The Firebase emulators run the same rules locally, with no Firebase project or login (projects named `demo-*` need neither). They need Java 11 or newer.

```bash
npx firebase-tools emulators:start --only auth,firestore --project demo-healthops   # from the repo root
```

Then in `mobile/.env` use `EXPO_PUBLIC_FIREBASE_PROJECT_ID=demo-healthops`, any non-empty API key and app id, and `EXPO_PUBLIC_FIREBASE_EMULATOR_HOST=127.0.0.1` (or the laptop's LAN IP when testing from a phone). `npm run test:rules` in `mobile/` checks the security rules against the running emulators: who can read private data, post as whom, and how likes may change.

## Architecture

```
mobile/
  src/app/          screens (Expo Router): sign-in, sign-up, (tabs)/index|lab|snap|feed|me, post/new, night/new, leaderboard
  src/engine/       the formula engine, pure TypeScript, no React or Firebase
  src/data/         Firestore access per collection, types.ts is the data contract
  src/services/     ai.ts, scoring.ts, media.ts: the plug-in points for the team
  src/lib/          Firebase init and auth
  src/ui/           theme (colors from the demo), components, SVG charts
  test/             golden tests: engine vs demo/index.html
firestore.rules     who can read and write what
demo/index.html     the original concept demo
```

An orchestrator routes each question through specialist agents:

1. **Intake**: turns the free-text question into a structured intervention (lever, new value, horizon).
2. **Data**: cleans the nightly logs and fits the personal regression.
3. **Evidence**: retrieves a literature prior and checks every quote verbatim against its source.
4. **Simulation**: deterministic Bayesian and physiological models in code. The language model never produces the numbers.
5. **Safety and explainer**: refuses drug, dose and diagnosis questions and explains results as ranges.

In the app, the simulation is `mobile/src/engine`, and intake, explainer and the meal photo go through `mobile/src/services/ai.ts`.

### Data contract (Firestore)

| Path | Contents | Who can read |
| --- | --- | --- |
| `users/{uid}` | display name, avatar, points, badges | every signed-in user (feed, leaderboard) |
| `users/{uid}/settings/habits` | the person's usual day, the lab's current arm | owner |
| `users/{uid}/nights/{yyyy-mm-dd}` | last caffeine, screens off, lights out, sleep, focus, energy | owner |
| `users/{uid}/meals/{id}` | photo, items with kcal and macros, total, source (`mock`, `ai`, `manual`) | owner |
| `users/{uid}/events/{id}` | append-only activity log for scoring | owner |
| `posts/{id}` | author, text, photo, optional Future me card, like count | every signed-in user |
| `posts/{id}/likes/{uid}` | one like per person | every signed-in user |

Types: [`mobile/src/data/types.ts`](mobile/src/data/types.ts). Clock times are hours since the previous midnight, so 24.5 is 00:30. The rules keep each post's like count equal to its like documents.

### Server (AI and scoring)

[`server/`](server/README.md) is a Next.js app that only serves an API. Every route needs the signed-in user's Firebase ID token, which the app sends; model calls are capped at 20 a minute per user. Routes:

- `POST /api/meal-estimate`: the vision model picks foods and portions from a fixed food table, and the nutrition values come from the table, not the model. Location and device metadata are stripped from the photo first.
- `POST /api/whatif-parse` and `POST /api/explain`: intake and explanation for the Today simulation.
- `POST /api/log-parse`: a free-text daily note to sleep, activity, water, tobacco and alcohol, with personal identifiers masked first.
- `POST /api/score/initial` and `POST /api/score/day`: the health score engine in `lib/scoring`. The sign-up survey (body, tobacco, six lifestyle questions) gives the starting score out of 1000; each daily check-in (a free-text note read by `/api/log-parse`, plus the day's Snap meals and last night's sleep) gives a day score, and the overall score moves 7% of the way towards it. The weights stay on the server; only scores leave it.

```bash
cd server
cp .env.example .env.local   # model key (GROQ_API_KEY or OPENROUTER_API_KEY), FIREBASE_PROJECT_ID
npm install
npx next dev -p 8787 -H 0.0.0.0
```

Then set `EXPO_PUBLIC_AI_URL=http://<laptop IP>:8787` in `mobile/.env` and restart Expo with `npx expo start -c`. Without it, the app falls back to an offline mock. With the emulators, also set `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099` and `FIREBASE_PROJECT_ID=demo-healthops` in `server/.env.local`.

### For the AI team

Everything the app asks a language model goes through [`mobile/src/services/ai.ts`](mobile/src/services/ai.ts). It runs an offline mock until `EXPO_PUBLIC_AI_URL` is set in `mobile/.env`. Then the app calls the server with this JSON contract (plus `Authorization: Bearer <Firebase ID token>`), so the model and its API key stay on the server, never in the app:

| Endpoint | Request | Response |
| --- | --- | --- |
| `POST /api/meal-estimate` | `{ "image": "<base64 JPEG, under 300 KB>", "mimeType": "image/jpeg" }` | `{ "items": [{ "name", "kcal", "protein", "carbs", "fat" }], "totalKcal", "confidence": "low" \| "medium" \| "high", "model", "note"? }` |
| `POST /api/whatif-parse` | `{ "question": "What if I stop coffee at 14:00?", "current": { "c": 17.2, "s": 24.4, "r": 0.93, "h": 3650 } }` | `{ "lever": { "c", "s", "r", "h" }, "refused"?: "polite refusal for drug, dose or diagnosis questions" }` |
| `POST /api/explain` | `{ "question", "summary": { "perNightMin", "medianMin", "total", "focusHours", "energy" } }` | `{ "text": "one or two sentences, in ranges" }` |

Lever fields: `c` last caffeine and `s` screens off (clock hours), `r` bedtime spread (± hours), `h` horizon in days (14, 365 or 3650). Grams for macros. The Cloud Functions route needs the Blaze plan; any free host that can hold the key works (for example a small Node or Python service).

### Health score in the app

Me → **Get my health score** runs the survey (`mobile/src/app/health/setup.tsx`); **Daily check-in** closes the day (`health/checkin.tsx`). `mobile/src/services/health.ts` gathers the inputs and stores the result: the score on the public profile (the leaderboard ranks it), the survey in `users/{uid}/settings/health`, each closed day in `users/{uid}/days/{date}`.

### XP and badges

Screens call `recordActivity(uid, { type, meta })` from [`mobile/src/services/scoring.ts`](mobile/src/services/scoring.ts) when something happens: `simulation_run`, `night_logged`, `meal_logged`, `post_created`, `post_liked`, `card_shared`, `experiment_run`. It logs the event to `users/{uid}/events`, adds points to the profile and returns any badges earned just now. The `POINTS` table (XP) and the five `BADGES` from the demo live there: change that file, not the screens. Points are written by the client, which is fine for a demo; server-side scoring would need Cloud Functions.

## What the lab simulates

| Panel | Model | Source |
| --- | --- | --- |
| Caffeine in the body | One-compartment oral PK, ka 4/h, Vd 0.6 L/kg, half-life 5 h (adjustable 2 to 10 h) | Nehlig, Pharmacological Reviews, 2018 |
| Caffeine and sleep | Effective sleep pressure S − 0.011·C (assumed size) | Drake et al., J Clin Sleep Med, 2013 |
| Sleep pressure and body clock | Two-process model, τr 18.2 h, τd 4.2 h, H0 0.67, L0 0.17, amplitude 0.12 | Borbély, 1982; Daan, Beersma and Borbély, Am J Physiol, 1984 |
| Evening screens, morning light | Clock delay and advance (assumed sizes) | Chang et al., PNAS, 2015; Khalsa et al., J Physiol, 2003 |
| Focus and energy | Three-process alertness with sleep inertia | Åkerstedt and Folkard, Chronobiology International, 1997 |
| Recovery | Rolling sleep debt, resting heart rate, HRV (assumed sizes) | Direction from sleep-restriction studies |
| Experiment | Two arms × 14 nights with nightly noise, Welch 95% interval, Cohen's d | Standard n-of-1 analysis |

Links marked "assumed" use our own calibration: the direction comes from the literature, the size is a demo estimate. The what-if simulation uses a conjugate Normal Bayesian update (literature prior down-weighted with a power prior a0 = 0.3, plus a regression on the person's nights) and draws 400 posterior samples. Not medical advice.

## Engine tests

`mobile/scripts/golden.mjs` runs the demo page's own formulas, copied verbatim, and writes reference numbers to `mobile/test/golden.json`. The tests check that the app's engine reproduces them within 1e-9: Ece's nights, the regressions and posteriors, four what-if scenarios, the question parser, the two-process runs, the 14-day experiment and the ten-year projection.

```bash
cd mobile
npm test            # golden tests (Node 23.6 or newer runs the TypeScript engine directly)
npm run typecheck
npm run lint
```

## Model Usage

- **Model:** Meta Muse Glimmer 30B (open weights, Apache 2.0).
- **Role in the product:** the orchestrator, intake (question parsing), evidence retrieval and quote checking, the plain-language explainer, and the meal photo estimate (Glimmer reads images).
- **What it does not do:** it does not compute any simulation number. Every figure on Today and in the Lab comes from the code models listed above.
- **In this build:** we do not have Muse Glimmer access yet, so `server/` runs open-weight stand-ins on Groq: `qwen/qwen3.8-27b` reads the meal photos and `openai/gpt-oss-120b` parses questions and daily notes (strict JSON schema) and writes the explanation. The server already targets Glimmer on OpenRouter: an `sk-or-` key in `server/.env.local` switches to it. Without the service, the app uses the demo's rule-based parser and a fixed, labeled meal estimate.

## Repository layout

```
README.md               this file
mobile/                 the Expo app (see Architecture)
server/                 API server: meal photos, question intake, daily notes, health score engine
firestore.rules         Firestore security rules
firebase.json           Firebase CLI config (rules and indexes)
firestore.indexes.json  no composite indexes needed yet
demo/index.html         the original concept demo, one self-contained file
```
