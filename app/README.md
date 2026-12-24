# Clinical entity extraction app

The Next.js app for the [Clinical Entity Extraction Kit](../README.md).

## Setup

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open http://localhost:3000. Without a Sully key the app runs in **demo mode**: the 10 samples use saved answers of Sully M1 and RxNav from a live run, and nothing is sent. A note of your own needs keys. In demo mode the page says "Not checked, a person must read it" for it, and you can still add items by hand.

| Variable | What it does |
|---|---|
| `SULLY_ACCOUNT_ID`, `SULLY_API_KEY` | Your Sully API credentials from [dashboard.api.sully.ai](https://dashboard.api.sully.ai). Leave the key empty for demo mode. |
| `SULLY_API_BASE_URL` | `https://api.sully.ai` |
| `SESSION_SECRET` | Signs the session cookie. Use `openssl rand -hex 32`. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The admin account created on first run. |

Names of medicines go to [RxNav](https://lhncbc.nlm.nih.gov/RxNav/), a free public service with no key. The rest of the note does not. LOINC codes come from `config/loinc.json`, with no request. Keep `config/LOINC_short_license.txt` next to that file.

Run **one server process**. The store has one lock in that process, and the app uses the process to see that a reading stopped because the server restarted.

## Logins

| Role | Default login | Can do |
|---|---|---|
| Admin | `admin@example.com` / `change-me` | Manage people, read every note, export |
| Reviewer | `moreau@example.com`, `bell@example.com` / `change-me` | Add, change and delete notes, decide on items, export |
| Reader | `fischer@example.com` / `change-me` | Read every note, export |

Every login sees every note, and the bodies of the requests to Sully in the "API calls" panel.

Change these passwords before anyone else can reach the app.

## Test it

```bash
npm test
```

Offline, with no keys and no cost: lines and changed notes (`tests/lines.ts`), quoted words to places (`tests/place.ts`), the saved replies of the last kept-back run read again (`tests/read.ts`), codes (`tests/codes.ts`), decisions, changed notes and the export (`tests/notes.ts`), the store with saves at the same time (`tests/store.ts`), every kind of failure with a made-up Sully (`tests/sully.ts`), every sample from start to export with the network switched off (`tests/samples.ts`), and every fault that two later tests found (`tests/review.ts`). 285 checks in all.

```bash
npx tsx scripts/eval.ts --set practice --name practice-8 --replay   # saved replies, $0
npx tsx scripts/eval.ts --set practice --name my-run                # live M1, about 14 cents
npx tsx scripts/save-samples.ts my-run                              # use the replies of that run in demo mode
```

The live eval reads the keys from the environment. A replay writes the tables of that run again.

## Change the prompts

The requests are in `lib/read.ts`. Saved replies are found by a hash of the whole request, so **any change to a prompt, to how lines are cut or to a sample breaks the demo**. Run the practice set live, save its replies, and write the run in `../docs/TESTING.md`. Both kept-back sets have been used, so write new notes if you change the prompts.

## Where things are

| Path | What it is |
|---|---|
| `lib/sully.ts` | The Sully M1 client. No automatic retries |
| `lib/lines.ts` | A note as numbered lines. `cleanText()` keeps every character except control characters |
| `lib/place.ts` | Quoted words to a place in a line, or nothing |
| `lib/read.ts` | The M1 requests, the two readings, the look at the whole note |
| `lib/codes.ts` | RxNorm and LOINC: one, choose, similar, none, or failed |
| `lib/decide.ts` | Everything that a person can do to a note. All of it runs inside the store's lock |
| `lib/remap.ts` | A changed note: which words are still the same ones, and where |
| `lib/pipeline.ts` | One run, and how its answers join what people decided |
| `lib/export.ts` | JSON and CSV of confirmed items |
| `lib/store.ts` | JSON files with one lock and atomic writes. Swap this for your database |
| `lib/live.ts` | A page never shows "confirmed" before the server has said so |
| `components/note/` | The note with its marks, the rows with questions and their keys (`ItemRow`, `OtherRows`, `RowParts`), the full cards, the forms |
| `examples/extract.mjs` | One plain request, with no package |
