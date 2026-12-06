# HealthOps

**Your health in one number.** HealthOps gives you a health score out of 1000 from a short survey (body, tobacco, lifestyle), then moves it a little every day with what you actually do: meals you photograph, sleep, steps, water, cigarettes and alcohol. One good or bad day never swings it much; habits do.

Meta Hackathon 2026 · Case A2, Health and wellbeing. A habit score, not a diagnosis.

HealthOps is a mobile app (iOS, Android and web, built with Expo) on Firebase, with a small API server that holds the scoring engine and the model calls:

- **Score:** the score, its two-week trend, today's status and the last day's breakdown.
- **Meal:** photograph a meal or a drink; the server recognizes the foods and takes the nutrition from a food table.
- **Feed:** the app's own social feed. Post, like.
- **Profile:** badges, sleep log, leaderboard (ranked by health score).
- **Close the day:** describe your day in your own words; the server reads it, adds the day's meals and last night's sleep, and scores the day.

The app's interface is in English.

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
- **"Try the demo"** on the sign-in screen opens an anonymous account with two weeks of nights and closed days, scored by the server, so the home screen opens with a score and a trend. Today stays open for a live check-in. It needs the server running.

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
  src/app/          screens (Expo Router): sign-in, sign-up, (tabs)/index|snap|feed|me, health/setup, health/checkin, post/new, night/new, leaderboard
  src/data/         Firestore access per collection; types.ts is the data contract
  src/services/     health.ts (score), ai.ts (meal photo), scoring.ts (XP, badges), media.ts (photos), api.ts (server calls)
  src/lib/          Firebase init, auth, en-US formatting
  src/ui/           theme, components, SVG charts
  test/             security-rule checks against the emulators
server/             Next.js API: scoring engine, meal photos, daily notes
firestore.rules     who can read and write what
```

The language model only reads: it recognizes foods in a photo and pulls numbers out of a free-text note. Every calorie value comes from the server's food table and every score from the scoring engine, whose weights never leave the server.

### Data contract (Firestore)

| Path | Contents | Who can read |
| --- | --- | --- |
| `users/{uid}` | display name, avatar, health score, XP, badges | every signed-in user (feed, leaderboard) |
| `users/{uid}/settings/health` | survey answers, daily targets | owner |
| `users/{uid}/days/{yyyy-mm-dd}` | one closed day: inputs, day score, score before and after | owner |
| `users/{uid}/nights/{yyyy-mm-dd}` | last caffeine, screens off, lights out, sleep, focus, energy | owner |
| `users/{uid}/meals/{id}` | photo, items with kcal and macros, total, source (`mock`, `ai`, `manual`) | owner |
| `users/{uid}/events/{id}` | append-only activity log for scoring | owner |
| `posts/{id}` | author, text, photo, like count | every signed-in user |
| `posts/{id}/likes/{uid}` | one like per person | every signed-in user |

Types: [`mobile/src/data/types.ts`](mobile/src/data/types.ts). Clock times are hours since the previous midnight, so 24.5 is 00:30. The rules keep each post's like count equal to its like documents.

### Server (AI and scoring)

[`server/`](server/README.md) is a Next.js app that only serves an API. Every route needs the signed-in user's Firebase ID token, which the app sends; model calls are capped at 20 a minute per user. Routes:

- `POST /api/meal-estimate`: the vision model picks foods and portions from a fixed food table, and the nutrition values come from the table, not the model. Location and device metadata are stripped from the photo first.
- `POST /api/meal-text`: the same for a typed meal.
- **One food lookup** (`lib/foods/lookup.ts`, also `POST /api/food-lookup`): a food's values come from the person's own foods, then the food table, then a shared cache of checked findings, and only then the calorie agent. Foods found online and portions the person corrected are remembered per person once they save the meal (`users/{uid}/myFoods`).
- **Checks before saving** (`lib/foods/checks.ts`, `control.ts`): rules mark each meal line as fine, worth a look, or in need of a question; a control agent looks only at the last kind. The person still confirms every meal.
- **Calorie agent** (`lib/foods/agent.ts`): foods the table lacks (branded snacks, chain-restaurant items) are looked up by a model with tools: Groq's built-in web search, Open Food Facts and a calculator. The code then checks every value it returns (physical limits, energy against macros, single-unit weight) before it reaches the meal; whatever fails stays "not in the list".
- `POST /api/log-parse`: a free-text daily note to sleep, activity, water, tobacco and alcohol, with personal identifiers masked first.
- `POST /api/score/project`: the score projection behind the app's "If you keep this up" screen (from the HealthOps demo's two-futures idea, rebuilt on the health score). It runs the real engine forward over days drawn from the person's recent closed days, with and without one change of habit, and returns only score ranges (10th to 90th percentile). Under the two charts the app shows the demo's result cards: the change per day, its total over the horizon, the points it gains and the score it leads to.
- `POST /api/chat-reply`: sorts a chat message into a meal, a manual entry (sleep, water, steps, tobacco, alcohol are entered by hand on the app's Daily log screen), exercise, a score question, small talk, a medical question or off topic. The model writes a reply only for small talk, two sentences at most; recipes, code and anything else off topic get the app's fixed refusal.
- `POST /api/score/initial` and `POST /api/score/day`: the health score engine in `lib/scoring`. The sign-up survey (body, tobacco, six lifestyle questions) gives the starting score out of 1000; each daily check-in (a free-text note read by `/api/log-parse`, plus the day's photographed meals and last night's sleep) gives a day score, and the overall score moves 7% of the way towards it. The weights stay on the server; only scores leave it.

```bash
cd server
cp .env.example .env.local   # model key (GROQ_API_KEY or OPENROUTER_API_KEY), FIREBASE_PROJECT_ID
npm install
npx next dev -p 8787 -H 0.0.0.0
```

Then set `EXPO_PUBLIC_AI_URL=http://<laptop IP>:8787` in `mobile/.env` and restart Expo with `npx expo start -c`. Without it, the app falls back to an offline mock. With the emulators, also set `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099` and `FIREBASE_PROJECT_ID=demo-healthops` in `server/.env.local`.

### Health score in the app

Me → **Get my health score** runs the survey (`mobile/src/app/health/setup.tsx`); **Daily check-in** closes the day (`health/checkin.tsx`). `mobile/src/services/health.ts` gathers the inputs and stores the result: the score on the public profile (the leaderboard ranks it), the survey in `users/{uid}/settings/health`, each closed day in `users/{uid}/days/{date}`.

### XP and badges

Screens call `recordActivity(uid, { type, meta })` from [`mobile/src/services/scoring.ts`](mobile/src/services/scoring.ts) when something happens: `survey_done`, `checkin_done`, `night_logged`, `meal_logged`, `post_created`, `post_liked`. It logs the event to `users/{uid}/events`, adds points to the profile and returns any badges earned just now. The `POINTS` table (XP) and the `BADGES` live there: change that file, not the screens. Points are written by the client, which is fine for a demo; server-side scoring would need Cloud Functions.

## Model Usage

- **Model:** Meta Muse Glimmer 30B (open weights) is the target, through OpenRouter.
- **Role in the product:** reading. It recognizes foods and portions in a meal photo (Glimmer reads images) or a typed meal, and sorts chat messages, answering small talk in a sentence or two. Sleep, water, steps, tobacco and alcohol are entered by hand.
- **What it does not do:** it produces no number the user sees as a result. Nutrition values come from the food table in `server/lib/foods`, and the health score from the engine in `server/lib/scoring`. Personal identifiers are masked and photo metadata is stripped before anything reaches the model.
- **The one exception, checked:** the calorie agent brings values from labels and the web for foods missing from the table. They pass code checks first, and the meal shows their source.
- **In this build:**
  - We do not have Glimmer access yet, so the server runs open-weight stand-ins on Groq: `qwen/qwen3.8-27b` for photos and `openai/gpt-oss-120b` for notes, both with a strict JSON schema.
  - The calorie agent uses `openai/gpt-oss-120b`, with `gpt-oss-20b` behind it, for Groq's `browser_search`.
  - An `sk-or-` key in `server/.env.local` switches to Glimmer.

## Repository layout

```
README.md               this file
mobile/                 the Expo app (see Architecture)
server/                 API server: health score engine, meal photos, daily notes
firestore.rules         Firestore security rules
firebase.json           Firebase CLI config (rules and indexes)
firestore.indexes.json  no composite indexes needed yet
demo/index.html         an earlier concept (sleep simulation), not part of the app
```
