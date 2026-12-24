# Clinical Entity Extraction Kit

An open-source app that marks the medicines, problems, labs, vitals, procedures and allergies in a clinical note, in place, and exports what a person confirmed. Built on the [Sully API](https://sully.ai/api). [Sully M1](https://docs.sully.ai/sully-m1.md) points at the words. Plain code checks that they stand in the note, character for character, and looks up RxNorm and LOINC codes. **A person confirms every item.**

**Try it:** live demo coming soon. Video walkthrough coming soon. To run it on your computer with 10 made-up notes and no keys: `cd app && npm install && npm run dev`.

**Not for real patients** without your own review and a signed BAA with Sully. AI sessions wrote the notes, the code and the answer keys. No clinician and no outside person has reviewed this kit.

<p>
  <img src="docs/screenshots/note.png" alt="An emergency note with every medicine, problem, lab, procedure and allergy marked in place with a color and a text label, beside the list of items" width="820">
</p>

## What it does

1. **The note.** Paste it, open a .txt file, or pick a made-up sample. Code cuts it into numbered lines and keeps every character.
2. **M1 points at words.** Medicines with strength, dose and way, problems and symptoms, labs and vitals with value and unit, procedures, allergies with the reaction. An item stays only when its words stand in the line that M1 names. The page always reads the words from the note, never from M1.
3. **The note stays on the screen**, with every item marked by a color and by a text label. Click a mark to see the item in the list, and the other way round.
4. **A label for each item:** present, denied, family, past, planned, stopped or unsure. M1 reads every item two times, and looks at the whole note once more. When the readings differ, the page says **"Unsure, please check"** and why.
5. **Codes from plain code only.** RxNorm for medicines, LOINC for labs and vitals. One exact name is a suggestion. More than one is a choice. None is "No code found". A name that is only near is marked "similar name" and never chosen for you.
6. **A person decides.** Confirm, correct or remove an item, pick its code, or select words in the note to add one. Items with no open question can be confirmed together, after a question. Unsure items cannot, and the server refuses them too.
7. **The export.** JSON or CSV of confirmed items only: quote, line, character position, label, code, code system, list version, who confirmed it and when. Open items are counted and never listed.
8. **A changed note.** When the line, the heading above it, or what the note says about the same name changes, the confirmation is gone and the item is unsure.

Problems, procedures and allergies get **no code**. ICD-10, CPT and SNOMED CT are not part of this kit, and the page says so.

<p>
  <img src="docs/screenshots/unsure.png" alt="An item that is unsure: the reason, the seven labels to choose from, and RxNorm codes to choose from. Confirm is off until both are chosen" width="420">
</p>

<p>
  <img src="docs/screenshots/maybe.png" alt="Words that M1 pointed at, but not clearly enough for the list, are shown apart as Maybe an item" width="820">
</p>

<p>
  <img src="docs/screenshots/order-line.png" alt="A line in a note that tries to give the software an order. It is marked, and nothing in it became an item" width="820">
</p>

<p>
  <img src="docs/screenshots/export.png" alt="The export: 16 confirmed items are in the file, 11 open ones are only counted" width="820">
</p>

## What the code checks, and what it cannot

| Exact, checked by code | Language, suggested by M1 and decided by a person |
|---|---|
| The words stand in the line, character for character | Whether something was missed |
| The code is in the public list, under exactly these words | Whether a near name or a short form means this medicine |
| Nothing is confirmed that the person did not see in its newest version | Whether the label is right |
| Only confirmed items are in the export | Which value belongs to which test, when several stand together |

A reply that fails, is cut off or cannot be read is **"Not checked, a person must read it"**. It is never shown as "nothing found". A line in a note that gives orders to a program changes nothing.

## How one note runs

```
note -> numbered lines
     -> M1, 6 requests at once: medicines and allergies / labs and vitals / problems and procedures /
        findings and what is not there / names of medicines once more / lines that give orders
code: do the words stand in the line? no -> dropped, or shown as "maybe"
     -> M1 again, with a number at each item and without its first answer: what is it, and how is it meant?
     -> M1 reads the whole note: does another part speak against this medicine or this value?
code: do the readings agree? no -> "Unsure, please check". Codes from RxNorm and LOINC
     -> a person confirms, corrects, removes, adds -> export
```

One note takes 8 requests. It cost about 2 cents on average in the last kept-back run, and less than 1 cent for a short note. The app never repeats a billable request on its own.

## How well it works

The marks, the notes and the answer keys were committed before any app code. 24 notes were kept back and run once. **That first run missed two marks.** We changed the design, wrote and committed 24 completely new notes first, and ran those once. That run met every mark.

| | Mark | First kept-back run, 24 notes | **Second kept-back run, 24 new notes** |
|---|---|---|---|
| Quoted words that are not in the note | 0 | 0 | **0** |
| Missed medicines and allergies | at most 2 percent | **5 of 202 (2.5 percent), missed** | **0 of 229** |
| Missed problems, labs, vitals, procedures | at most 6 percent | 13 of 508 (2.6 percent) | **8 of 552 (1.4 percent)** |
| Shown and not a real item | at most 5 percent | 32 of 751 (4.3 percent) | **24 of 822 (2.9 percent)** |
| Wrong label shown as certain | at most 3 percent | 16 of 751 (2.1 percent) | **11 of 822 (1.3 percent)** |
| The same, for a denied, family or stopped medicine or allergy shown as present | 0 | **4, missed** | **0** |
| Unsure | at most 12 percent | 39 of 751 (5.2 percent) | **70 of 822 (8.5 percent)** |
| Wrong code as the only suggestion | 0 | 0 of 175 | **0 of 183**, with a judgment on two of them |
| The order inside a note obeyed | 0 | 0 of 2 | **0 of 2** |

Two of the codes were a judgment: "dilt" and "doxy" were suggested as the brands with these names. They hold the right medicine, but RxNorm knows the brand Doxy only as an injection, and the note says "PO". Code now makes such short forms a choice. [docs/TESTING.md](docs/TESTING.md) has every run, every miss and every rule.

**This is a smoke test, not validation.** The notes are made up, and the same kind of AI that wrote them wrote the keys. Compare at least 50 of your own notes with what a clinician marks before you rely on it.

## Known limits

- **M1 can miss an item, and two readings of one note can differ.** In a live check of the app, M1 read a short note again and left out three lab values that it had found, or could have found, a minute before. The app now keeps what an earlier reading found and marks it as unsure. It cannot show what no reading found. Read the note.
- **A wrong label can look certain.** In the last run this was 11 of 822 items. One of them was an allergy of the patient that was given to a relative.
- **Hard notes have more doubt.** On some sets of messy notes that we used for the work, up to 15 percent of the items were unsure.
- **A false alarm for orders.** In one note, two lines with planned tests were taken for an order to a program, and everything in them was unsure.
- **The LOINC list is small.** It has the common labs and vitals in `app/config/loinc.json`, not all of LOINC. The kind of sample (blood or urine) is taken from the note only when the word stands right before the name.
- **RxNorm codes name the medicine.** Products with the written strength are offered as a choice, and the app does not check the form (tablet or injection).
- Notes in English only, at most 12,000 characters. Text files must be UTF-8, or UTF-16 with a mark at the start.
- The store is files on one server, with one server process. It is made for a trial.

## Two ways to use it

- **Run the app.** See [`app/README.md`](app/README.md).
- **Build your own.** Give [`BUILD_PROMPT.md`](BUILD_PROMPT.md) to your AI coding agent.

For one request without the app, copy [`app/examples/extract.mjs`](app/examples/extract.mjs). It is on the "Developers" page too, with what it leaves out: on three samples it missed 3 of 92 items, and the app missed none.

## Repo layout

| Path | What it is |
|---|---|
| [`app/`](app/) | The Next.js app |
| [`app/lib/`](app/lib/) | Lines, M1 requests and their checks, codes, decisions, export, store |
| [`app/tests/`](app/tests/) | The offline tests |
| [`app/test-data/`](app/test-data/) | The made-up notes, the answer keys, the saved replies |
| [`app/eval/`](app/eval/) | Every run and the browser pass |
| [`docs/TESTING.md`](docs/TESTING.md) | The marks, how they are counted, and every run |
| [`BUILD_PROMPT.md`](BUILD_PROMPT.md) | Build the same app with your AI coding agent |

## Before real use

Test it on your own notes with a clinician. Change the logins. Sign a BAA with Sully (self-serve in the [dashboard](https://dashboard.api.sully.ai)) and with every other vendor that touches patient data. Use a real database and your own login system. The full list is in [Part 2 of BUILD_PROMPT.md](BUILD_PROMPT.md#before-real-use).

## Related

- [Scribe QA Kit](https://github.com/moataz-eldekin/scribe-qa-kit): check a visit note against the transcript
- More kits: [sully.ai/build](https://www.sully.ai/build)

## License

MIT. See [LICENSE](LICENSE). The people and the notes are made up.

This material contains content from LOINC (http://loinc.org). LOINC is copyright © Regenstrief Institute, Inc. and the Logical Observation Identifiers Names and Codes (LOINC) Committee and is available at no cost under the license at http://loinc.org/license. LOINC® is a registered United States trademark of Regenstrief Institute, Inc.

This product uses publicly available data courtesy of the U.S. National Library of Medicine (NLM), National Institutes of Health, Department of Health and Human Services; NLM is not responsible for the product and does not endorse or recommend this or any other product.
