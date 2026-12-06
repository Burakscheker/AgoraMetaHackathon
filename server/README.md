# Health score server

A Next.js server that runs the mobile app's score engine and model calls. It only serves an API and has no UI.

## Endpoints

| Endpoint | What it does |
|---|---|
| `POST /api/meal-estimate` | Reads the foods, portions and nutrients from a meal photo. The model only recognizes the food and the portion. Values come from the `lib/foods/data.ts` table; the calorie agent looks up foods the table does not have. |
| `POST /api/meal-text` | Reads the foods, portions and nutrients from a typed meal ("lentil soup and 2 slices of bread for lunch") using the same food table. The response is the same as `meal-estimate`. |
| `POST /api/food-lookup` | Looks up 1 to 4 foods by name without a meal: `{ foods: [{ name, unit?, amount? }], personal? }`. Each answer says where its values came from (`personal`, `table`, `cache` or `agent`) and how sure they are. |
| `POST /api/log-parse` | Reads sleep, steps, exercise, water, cigarettes, hookah and alcohol from a free-text daily note. Returns questions for missing or implausible values. |
| `POST /api/score/project` | "If you keep going like this": runs the score engine forward by drawing random days from the last closed days (1 month, 3 months or 1 year, 300 possible futures). It does the same again with one change (sleep, steps, water, smoking, alcohol). Both futures draw the same days in the same order, so the gap between them is only the effect of the change. Only score bands (10/25/50/75/90%) are returned, plus the gain from the change alone (same bands, path by path) and how much the change asks per day from the days that logged it (`effect`, e.g. hours of sleep or cigarettes); the weights stay on the server (`lib/scoring/project.ts`). Needs at least 3 closed days. |
| `POST /api/chat-reply` | Says what a chat message is: `food`, `manual` (sleep, water, steps, cigarettes, alcohol), `exercise`, `score`, `chat`, `medical` or `off_topic`. The model writes a reply of at most two sentences only for `chat` (greetings, small talk, questions about the app). Recipes, code and other off-topic requests get the app's fixed refusal text. A "chat" reply that turns into code, a list or a long text also counts as off topic (`lib/chat/reply.ts`). |
| `GET /api/health` | Status check. No sign-in needed. |

Every food goes through one lookup (`lib/foods/lookup.ts`): the person's own foods first (sent by the app with the request as `personal`, from `users/{uid}/myFoods`; the server stores none of it), then the food table, then the shared cache of checked findings (`foodCache`, written only by the server with a service account; this server's memory without one), then the calorie agent.

Before a meal is shown it passes two checks (`lib/foods/checks.ts`, `control.ts`). Rules mark each line `auto`, `confirm` (a guessed portion, values found online) or `ask` (over 1200 kcal, a meal over 2500 kcal, a portion far from the person's usual one). Only `ask` lines go to the control agent, a second model run of at most 3 steps and 8 seconds that confirms the line, corrects a portion guessed from a photo, or writes a question; a portion the person wrote is never changed, only asked about. `CONTROL_AGENT=off` turns it off and `CONTROL_AGENT_API_KEY` gives it its own key. Daily notes get the same marks from `lib/log/review.ts`. Nothing is saved by the server: the person confirms every meal and note in the app. Meal and daily-note responses carry `tools`, the steps behind the answer, which the chat shows under "Used N tools".

- **Sign-in:** The other endpoints need `Authorization: Bearer <Firebase ID token>`. In development, if `AUTH_DEV_UID` is set, `Bearer dev` is accepted too. This shortcut is off in production.
- **Limit:** Model calls are limited to 20 a minute per user.
- **Error format:** `{ "error": "<message>", "code": "<CODE>" }`

```jsonc
// POST /api/meal-estimate
{ "image": "<base64 JPEG or data URI>", "mimeType": "image/jpeg" }
// Response: matches the app's MealEstimate type, with a `totals` field added
{ "items": [{ "name": "Apple, 1 piece (180 g)", "kcal": 94, "protein": 0.5, "carbs": 25.2, "fat": 0.4,
              "foodId": "elma", "amount": 1, "unit": "piece", "grams": 180, "freeSugar": 0,
              "satFat": 0, "fiber": 4.3, "salt": 0, "fruitVegPortions": 2.3, "confidence": "high" }],
  "totalKcal": 94, "confidence": "high", "model": "qwen/qwen3.8-27b", "totals": { "kcal": 94 /* … */ } }

// POST /api/log-parse
{ "text": "Went to bed at 00:30, got up at 8. 6500 steps, 1.5 liters of water, 4 cigarettes.", "tracksTobacco": true }
// Response (bedtime is hours since the previous midnight, as in the app's NightDoc: 24.5 = 00:30)
{ "entry": { "sleep": { "hours": 7.5, "bedtime": 24.5 }, "steps": 6500, "waterMl": 1500, "cigarettes": 4 },
  "questions": ["Did you drink any alcohol today?"], "model": "openai/gpt-oss-120b" }
```

## Calorie agent

When the recognition model sees a food the table does not have (a branded snack, a chain restaurant item, a dish from another cuisine), `lib/foods/agent.ts` steps in:

1. **Gathering evidence (code):** It searches the table for similar names (the `search_food_table` logic) and Open Food Facts for products. Products without a serving weight are dropped: they are usually a different product under the same name (the ice cream version of a bar, for example).
2. **Agent (model + tools):** The model weighs the evidence. If needed it uses its own tools, then sends the values per 100 g and the weight of one unit with `submit_foods`.
   - `browser_search`: Groq's built-in web search; it also opens and reads the page.
   - `lookup_packaged_food`: another Open Food Facts search with a different query.
   - `calculate`: basic arithmetic to turn per-serving values into per-100 g values.
3. **Validation (code, `lib/foods/research.ts`):** Are the values within physical limits, do the parts exceed the whole, is the energy consistent with the macros (alcohol aside)? Is one unit actually a multipack weight? Is the table id also found by a name search? A food that fails stays "not found in the list" as before.

A food that is found goes into the meal with a `web:` id, and the portion buttons work with it too. The note line names the source ("found online: Ülker Albeni (Open Food Facts)").

- **Time:** Adds at most 20 seconds to a meal. Typically 1–3 seconds without web search and 4–6 seconds with it. Found foods are kept in memory for 6 hours, foods not found for 1 hour.
- **Token budget:** Groq's free tier counts 8,000 tokens a minute per model. One web search can read 10–20 thousand tokens.
  - The agent uses `gpt-oss-120b` first, and `gpt-oss-20b` if that one is busy.
  - The meal and note models also move to the next model in a busy minute (`lib/llm/client.ts`).
  - If both are busy, the search is skipped for that meal.
- **On another provider:** `browser_search` only exists on Groq's gpt-oss models. On OpenRouter the agent works without web search, with Open Food Facts and the calculator tool.

## Running

```bash
cd server
npm install
cp .env.example .env.local   # fill in the values
npm run dev -- --port 3001
```

To connect the app to this server, set `EXPO_PUBLIC_AI_URL=http://<your-computer's-local-IP>:3001/api` in `mobile/.env`. Having the app send its Firebase ID token is the next step. Until that step is done, the server answers the app's requests with 401.

## Environment variables

| Variable | Description |
|---|---|
| `OPENROUTER_API_KEY` | Model key. If it starts with `gsk_`, Groq is used, otherwise OpenRouter. `LLM_API_KEY` works too. |
| `LLM_PROVIDER`, `LLM_MODEL`, `LLM_VISION_MODEL` | Optional. Pin the provider or the model. |
| `FIREBASE_PROJECT_ID` | Enough to verify ID tokens. |
| `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Service account. Needed for later steps that write to Firestore. |
| `FIREBASE_AUTH_EMULATOR_HOST` | Accepts ID tokens from the Auth emulator. |
| `SCORING_CONFIG_JSON` | The real score weights. If empty, the example config in the repo is used. |
| `ALLOWED_ORIGINS` | Origins allowed by CORS for the web build, comma-separated. |
| `FOOD_AGENT`, `LLM_AGENT_MODEL`, `FOOD_AGENT_DEBUG` | Optional. `FOOD_AGENT=off` turns off the calorie agent; `LLM_AGENT_MODEL` pins its model; `FOOD_AGENT_DEBUG=1` logs its raw answer. |
| `AUTH_DEV_UID` | In development only, ties `Bearer dev` requests to this user. |

## Tests

```bash
npm test            # score engine, food table, calorie agent validation, redaction, photo cleanup, daily notes
npm run typecheck
npm run lint
npm run build
```

The tests run TypeScript files directly with Node 24's test runner. That is why files imported by tests use relative paths and the `.ts` extension.

## Privacy

- **Photos:**
  - Location, device and date data are removed before the photo goes to the model: EXIF, XMP, IPTC, comments and embedded thumbnails.
  - The image data is not re-encoded.
  - Photos are not stored.
- **Text:** Email addresses, Turkish national ID numbers (verified by their check digits), phone numbers and IBANs are masked before the text goes to the model.
- **Calorie agent:** Only the name of the recognized food goes out (to Open Food Facts and Groq web search); the photo and the user's text do not.
- **Storage:** The server stores nothing. The app saves the entry after the user confirms the result.
- **Prompt protection:** Text in the photo or the note is never given to the model as instructions.
- **Score weights:**
  - The real values live in the `SCORING_CONFIG_JSON` environment variable. The repo only has example values.
  - The points breakdown is sent to neither the app nor the model.
  - `lib/scoring` cannot be imported into client code (`server-only`).

## Score engine (`lib/scoring/`)

- **Starting score (up to 1,000):**
  - Body: 300. Body fat is estimated with the Deurenberg formula and compared with the healthy range for age and sex.
  - Tobacco: 250.
  - Lifestyle survey: 450.
  - Optional blood test bonus: 0 to +50, never negative.
- **Day score (1,000):** Nutrition 250, activity 250, tobacco 200, sleep 200, water 50, alcohol 50. An item that was not logged counts as neutral.
- **Update:** `score = 0.93 × yesterday's score + 0.07 × day score`.
- **Proposed values:** Values the team has not settled yet are marked with a "Proposal" note in `config.ts`.

## Known limits

- **Groq free tier:** `qwen/qwen3.8-27b` allows 7,000 input tokens a minute. A meal photo uses about 4,000 tokens, so about one photo a minute can be processed. Past the limit the app gets a 429 with the `MODEL_BUSY` code. The production target is OpenRouter.
- **Food table:** Values are approximate. They should be checked against TürKomp before launch.
- **Request limit:** The counter is kept in memory and only holds for a single server.
- **Body score:** The estimate from height and weight overstates body fat in muscular people.

## Not done yet

Closing the day, Firestore rules, mobile screens, the app sending its ID token, the coach and blood test upload.
