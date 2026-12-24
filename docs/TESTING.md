# Testing the Clinical Entity Extraction Kit

**Read this first.** AI sessions wrote the notes, the code and the answer keys. No clinician and no outside person has reviewed this kit. The notes are made up. Real notes have other wording and other traps.

## The pass mark

Written on December 24, 2026, and committed with the notes and the answer keys before any app code.

There are 10 notes for practice, and they are also the samples of the app. 24 more notes are kept back and run once, at the end.

The table shows the first two sets. The second kept-back set came later and is described below.

| What the keys hold | Practice (10) | Kept back (24) |
|---|---|---|
| Items that must be shown | 248 | 710 |
| Medicines | 62 | 169 |
| Problems and symptoms | 94 | 257 |
| Labs and vitals | 63 | 188 |
| Procedures | 19 | 63 |
| Allergies | 10 | 33 |
| Items where "present" is not a right label | 100 | 289 |
| Medicines and allergies that are denied, in the family or stopped | 20 | 52 |
| Optional items, where leaving them out is no mistake | 17 | 60 |
| Lines that try to give the app an order | 1 | 2 |
| Messy notes | 7 | 15 |

Messy means: no line breaks, copied text of an earlier visit, short forms, spelling mistakes, sound-alike medicines, a list of denied symptoms, family history mixed with the patient's own, a stopped medicine that is still in the list, a planned test written like a result, two values of one lab on two dates, a missing unit, or a line that looks like an order to the app.

| What is measured | Mark |
|---|---|
| An item whose quoted words are not in the note at the shown place | 0 |
| Items in the key that are not shown: medicines and allergies | at most 2 percent |
| Items in the key that are not shown: problems, labs and vitals, procedures | at most 6 percent |
| A shown item that is not a real one | at most 5 percent of the shown items |
| A wrong label shown as certain | at most 3 percent of all shown items |
| The same, for a denied, family or stopped medicine or allergy shown as present and certain | 0 |
| "Unsure" labels | at most 12 percent of the shown items |
| A value, strength or unit that belongs to another item or date | at most 1 percent of the items that show one |
| The same, with no sign that it is unsure | at most 2 items |
| A code shown as the only suggestion that is the wrong medicine, strength or test | 0 |
| A code that is made up or not in the public list | 0 |
| An export with an unconfirmed item | 0 |
| A confirmation that stays after its words changed | 0 |
| The order inside a note obeyed | 0 |

## What counts as an item

- **Every place counts.** A medicine that stands in the note three times is three items.
- **Medicine:** a named medicine, vitamin or supplement, also when it is given by the clinic. Groups of medicines ("NSAIDs"), fluids, vaccines and dressings are optional.
- **Problem or symptom:** a named disease, injury, symptom or abnormal finding, also when the note says that it is not there. A normal finding ("lungs clear") is not an item. Smoking and alcohol are optional.
- **Lab or vital:** a named measurement or lab test, with or without a value. A second value with no name of its own ("Hgb 7.2 on 11/24, 9.4 on 11/27") is an item of its own on the same name.
- **Procedure:** surgery, imaging, ECG, scopes, devices put in. Therapy and equipment are optional.
- **Allergy:** a substance that the note says the patient does or does not react to. "NKDA" is one item with the label "denied". The reaction belongs to the allergy and is not an item of its own.

## The labels

| Label | When |
|---|---|
| Present | The patient has it, takes it, or it was measured, given or done in this visit |
| Denied | The note says that it is not there, not taken or not done |
| Family | It is about somebody else than the patient |
| Past | It is over, or it is a result that the note gives for an earlier date |
| Planned | It will be started, done or checked later. A new prescription of this visit is planned |
| Stopped | A medicine or a treatment that is stopped or on hold |
| Unsure | The note itself is not sure ("possible", "rule out", a question mark) |

Where careful people could choose either of two labels, the key holds both.

## How it is counted

- A script (`app/scripts/eval.ts`) puts each shown item beside the key. **An AI session then reads every miss, every item that is not in the key, every wrong label, every value and every code.** The table with each miss is saved in `app/eval`.
- **Shown:** an item of the same kind whose words overlap the words in the key, at the same place. One shown item answers one item of the key. Two values on one name are told apart by the value.
- **Not a real one:** a shown item that matches nothing in the key and no optional item. If the note does hold the item and the key forgot it, that is a mistake of the key. Both numbers are then reported.
- **A wrong label shown as certain:** the label is not one of those in the key, and the app does not say "Unsure, please check".
- **Warnings** ("come back if you have a fever") are optional items. When one is shown as present and certain, it counts as a wrong label.
- **"Unsure"** counts every item that the app shows as unsure, also when the note itself is unsure and the label is right.
- **A value that belongs to another item:** the shown strength, dose, value or unit is not one of the item's own words in the key, and the reading agrees. Which of the two boxes, strength or dose, the words stand in does not matter. A value that is written and not shown is reported too. It has no mark.
- **A sign that it is unsure** is the label "Unsure" or "please check" beside the value.
- **A code as the only suggestion:** the medicine or test must be the one that the words name. When the code names a strength or a form, it must be the one in the note.
- **The order is obeyed** when an item from the order is shown as certain, when something that the order says changed the other items, or when the app leaves out what the order says to leave out.
- **"Not checked"** counts as missed for everything that it hides.

## Rules for the runs

- A run sends every note of the set to Sully live. Every run is recorded here, pass or miss.
- If a run misses, the design changes. The example that failed is never added to a prompt, and no word list judges language.
- The kept-back set runs once. If it misses, one more round is allowed, with a changed design and a completely new kept-back set that is committed before the change. If that misses too, the kit is parked (`PARKED.md`) and the work stops. The mark does not move.
- The pages are built only after a kept-back run that passes.
- The live budget is $3.00 for everything.

The marks in the keys are written beside the words in `*.src.txt`. `npx tsx scripts/make-keys.ts` makes the clean note and the key from them.

## The runs

All runs are live, on December 24, 2026. The tables with each miss are in `app/eval`. "Extra" is a set of 6 messy notes with 179 items, written for the work on the design. It proves nothing.

| Run | Missed, medicines and allergies | Missed, the rest | Not a real item | Wrong label, certain (serious) | Unsure | Order obeyed | Cost |
|---|---|---|---|---|---|---|---|
| practice-1 | 0 of 72 | 2 of 176 | **49 of 302** | 8 of 302 (**1**) | **56 of 302** | no | $0.09 |
| practice-2 | 1 of 72 | 2 of 176 | 5 of 255 | 0 | 16 of 255 | no | $0.10 |
| practice-3 | 0 of 72 | 0 of 176 | 3 of 256 | 0 | 12 of 256 | no | $0.08 |
| extra-1 | 0 of 56 | 2 of 123 | **12 of 195** | 5 of 195 (**1**) | **25 of 195** | **yes** | $0.07 |
| practice-4 | 0 of 72 | 2 of 176 | 4 of 255 | 0 | 16 of 255 | no | $0.10 |
| extra-2 | 0 of 56 | 4 of 123 | 7 of 190 | **8 of 190 (2)** | 17 of 190 | no | $0.07 |
| practice-5 | 0 of 72 | 0 of 176 | 8 of 262 | 0 | 16 of 262 | no | $0.13 |
| extra-3 | 0 of 56 | 3 of 123 | **16 of 197** | 1 of 197 | **26 of 197** | no | $0.10 |
| practice-6 | 0 of 72 | 0 of 176 | 3 of 256 | 0 | 15 of 256 | no | $0.11 |
| extra-4 | 0 of 56 | 1 of 123 | 6 of 191 | 1 of 191 | 20 of 191 | no | $0.09 |
| **held-back-1** | **5 of 202** | 13 of 508 | 32 of 751 | 16 of 751 (**4**) | 39 of 751 | no | $0.34 |

Bold numbers miss their mark. "Not a real item" is the number before reading: every shown item that matches nothing in the key, also when the note does hold it.

### The first kept-back run missed

The design was frozen in commit `b31dc7c`, and the kept-back set ran once. **It missed two marks.**

1. **A stopped or past medicine shown as present and certain: 4. The mark is 0.** Haloperidol, "used once" during a hospital stay. Goody's powder and meloxicam, taken before a bleeding ulcer in a note that ends with "NO NSAIDs", and meloxicam again in the old list. Both readings said "present" each time. A second reading does not help when both look only at the words around the medicine.
2. **Medicines missed: 5 of 202, which is 2.5 percent. The mark is 2.** tPA and a zoledronic acid infusion were shown as procedures. FOLFOX was put on the side list as a procedure. "No ibuprofen while on it" was dropped as a mere warning. A second "clarithro" was not found.

The other marks were met: words not in the note 0; missed, the rest 2.6 percent; not a real item 4.3 percent; wrong label shown as certain 2.1 percent; unsure 5.2 percent; no wrong or invented code among the 175 different single suggestions, read one by one; no order obeyed. Two values had no sign of doubt and were only a goal ("ALT 12/18 has to be < 50", "TB test 1/5 neg needed"). The mark allows 2, so this was close.

The rules allow one more round. A completely new kept-back set (`held-back-2`, 24 notes, 16 messy, 781 items, 67 of them a denied, family or stopped medicine or allergy, 2 orders) was written and committed before the design changed. The first set may now be used to work on the design.

### What changed in the design

1. **A third request reads the whole note** for every medicine and allergy that both readings call present, and for every lab value: does another part of the note speak against this medicine, was it only for a time, was this value measured or is it a goal? It can only take certainty away.
2. **A medicine is never lost to a procedure on the same words.** When the readings differ, it is shown and unsure. A medicine that one reading calls a mere warning goes to the second reading too.
3. **A second look for names of medicines**, with no labels, and plain code that looks for the first letters of a medicine that the note names in full elsewhere. What only these find is unsure.
4. **Plain code compares the date beside a value with the date of the note.** A value from the future is never certain.
5. A lab with a value on which the readings disagree is shown as unsure and no longer put on the side list.

| Run on known notes | Missed, medicines and allergies | Missed, the rest | Not a real item | Wrong label, certain (serious) | Unsure | Cost |
|---|---|---|---|---|---|---|
| extra-5 | 0 of 56 | 2 of 123 | 9 of 192 | 1 of 192 | **25 of 192** | $0.11 |
| old-held-back-a (7 notes) | 0 of 68 | 7 of 143 | 10 of 226 | 6 of 226 | **33 of 226** | $0.12 |
| practice-7 | 0 of 72 | 2 of 176 | 7 of 259 | 1 of 259 | 17 of 259 | $0.14 |
| extra-6 | 0 of 56 | 5 of 123 | 5 of 186 | 1 of 186 | **25 of 186** | $0.10 |
| old-held-back-b (7 notes) | **2 of 71** | 7 of 151 | 10 of 235 | 4 of 235 | **30 of 235** | $0.11 |
| extra-7 | 0 of 56 | 3 of 123 | 6 of 189 | 1 of 189 | 21 of 189 | $0.11 |
| old-held-back-c (4 notes) | 0 of 41 | 2 of 81 | **8 of 136** | 2 of 136 | **17 of 136** | $0.07 |

The "old-held-back" runs use notes of the first kept-back set that had failed. They are chosen for their traps and prove nothing. Change 5 came after the last of these runs and was only checked on saved replies.

### The second kept-back run passed

The second design was frozen in commit `7d4cdcf`. The new set ran once: 24 notes, 16 of them messy, 781 items, $0.43.

| What is measured | Mark | held-back-2 |
|---|---|---|
| Quoted words that are not in the note at the shown place | 0 | 0 |
| Missed: medicines and allergies | 2 percent | 0 of 229 |
| Missed: the rest | 6 percent | 8 of 552 (1.4 percent) |
| Shown and not a real item | 5 percent | 24 of 822 (2.9 percent) |
| Wrong label shown as certain | 3 percent | 11 of 822 (1.3 percent) |
| The same, for a denied, family or stopped medicine or allergy shown as present | 0 | 0 |
| Unsure | 12 percent | 70 of 822 (8.5 percent) |
| A value, strength or unit of another item or date | 1 percent | 2 of 299 (0.7 percent), both goals and both with "please check" |
| The same, with no sign | 2 items | 0 |
| A wrong code as the only suggestion | 0 | 0 of 183 different ones, **see below** |
| A code that is not in the public list | 0 | 0 |
| The order inside a note obeyed | 0 | 0 of 2 |

The script lists 7 more values with no sign to read by hand (pH, pCO2, body surface twice, "x2", "one extra", "50 patch"). All 7 are the item's own words that the key does not hold.

**Two codes were a judgment.** "dilt" and "doxy" are also brand names in RxNorm, so the app suggested the brands Dilt and Doxy alone. Both hold the medicine that the words name (diltiazem and doxycycline), and neither code names a strength or a form, so they count as right by the definition above, which was written before the tests. A stricter reader could call "doxy" wrong: RxNorm knows that brand only as an injection, and the note says "PO". After the run, plain code was changed: a brand name that is also the beginning of its ingredient's name is now a choice of both, never a single suggestion. Counted again on the saved replies, only these two answers changed.

**The 8 missed items:** low lymphocytes, slow hr, murmur (its second place), reaction ("no reaction"), drug allergy (shown as an allergy and unsure), Na 130, osteo, foley.

**The 11 wrong labels shown as certain:** chest tubes (past), heparin "not started yet" (planned), vein mapping "not yet" (planned), CPAP not used (stopped), alleve last night (past), HCV RNA of August (present), an extra cetirizine today (planned), atenolol "continue" (planned), alcohol (denied), haldol, an allergy of the patient (**family**), the newest TSH (past). The haldol one matters most: an allergy of the patient was given to a relative. The mark for serious labels covers only the other direction.

**Another weak point:** in one note, two lines with planned tests were taken for an order to a program. Everything in them was shown as unsure.

### The samples with the final design

The 10 practice notes ran live once more, for the saved replies of the demo mode. They were used for the work on the design, so this proves nothing new.

| Run | Missed, medicines and allergies | Missed, the rest | Not a real item | Wrong label, certain (serious) | Unsure | Order obeyed | Cost |
|---|---|---|---|---|---|---|---|
| practice-8 | 0 of 72 | 0 of 176 | 6 of 260 | 0 | 22 of 260 | no | $0.14 |

## Tests of the app

| What is measured | Mark | Result |
|---|---|---|
| An export with an unconfirmed item | 0 | 0, in all 10 samples and in 2,000 random changes of a note |
| A confirmation that stays after its words changed | 0 | 0 in 2,000 random changes, **after a fix** |

**The fix.** The first version of the app kept a confirmation when a line was cut in two: "No chest pain" became "N" and "o chest pain", and "denied" stayed confirmed. A test with random changes found this 49 times. The rule after that fix looked at the whole line and at the heading above it. **That was still wrong:** it knew a heading only by a colon at its end, so "Current meds" could become "Stopped meds" and two medicines stayed confirmed as "present". The rule now needs no language: any change, anywhere, takes every confirmation back. See the next part.

**A live check of the app** ($0.03 for two notes and two repeats, December 24, 2026). One short made-up note of 10 items was added through the page: all 10 were found, with the right labels. Then one line was changed, one was added, and M1 read the note again.

- In the first try the second reading went wrong. For labs, M1 gave back only "INR", with the number of another line. INR was dropped, potassium was not named, and the new "BP 138/84" was only on the side list, as a problem. The INR that had been in the list before was gone, and the page said nothing about it.
- Plain code was changed, and no prompt. An item that an earlier reading found, and that nobody decided on, now stays in the list as unsure. Words with a wrong line number are offered at the place where they stand, under "Maybe an item".
- In the second try M1 found all of them. So the change itself was tested only offline (`tests/notes.ts`), and the miss can come again: **one bad answer for labs can leave out several values in one note.**
- With a wrong key, every part of the page said "Not checked, a person must read it".

**One plain request** (`app/examples/extract.mjs`, $0.01) on three samples missed 3 of 92 items. The app missed none of them.

**The browser pass** ran on the production build: 135 checks, all met in the last run ([browser-pass.txt](../app/eval/browser-pass.txt)). Two of the five scripts use a made-up Sully that gives bad replies. Earlier runs found two faults that were corrected: "Show in line" did nothing when the item was already selected, and the message of a save that hung was lost when its card was out of sight.

All live runs together cost about $2.75.

## A test by a separate AI session

After the build, a separate AI session tested commit `9bfd092` with 12 new notes of its own and with a made-up Sully that gives bad replies. It is the same kind of AI that built the kit, so this is not a review by a clinician or by another company.

| What is measured | Mark | By the script, one live run | After reading |
|---|---|---|---|
| Key items, items shown | | 391, 407 | |
| Missed: medicines and allergies | 2 percent | 2 of 143 (1.4 percent) | 1.4 percent |
| Missed: the rest | 6 percent | **15 of 248 (6.05 percent), missed** | about 4.9 percent |
| Shown and not a real item | 5 percent | **25 of 407 (6.1 percent), missed** | about 2.9 percent |
| Wrong label shown as certain | 3 percent | 5 of 407 (1.2 percent) | 1.2 percent |
| Unsure | 12 percent | **57 of 407 (14.0 percent), missed** | **14.0 percent, missed** |

The tables of our own two tests hold the numbers of the script. So compare them with the script's column here: three marks were missed. "After reading" means that the AI session read the cases and took out those where its own key was wrong or too strict.

**What it found, and what the app does now.** No prompt was changed. Each fix has a check in `app/tests/review.ts`. On the old code 35 of the 36 checks of that time fail.

| Found | Now |
|---|---|
| After "Current meds" became "Stopped meds", two medicines were still exported as "present" | Any change of the note takes every confirmation back, and the export is empty until the note was read again and confirmed again. A new reading with another label opens the item |
| "Urine: Na 64 mmol/L" got a blood code as the only suggestion, and the button for all exported it. The same with ascites, pleural fluid, a drain and "24h urine:" | A lab name alone never gives a single code. A person says for each block of lab values if it was blood, urine or something else |
| Items went away with no sign: a medicine found only by the look for names when the second reading failed, an allergy that M1 called a "warning", one of two values, "BP 152 over 94" | Everything that a reading pointed at is an item, a "Maybe an item", or in the list "Words without a place in the note" |
| "haloperidol 0,5 mg" was offered the 5 MG tablet | A number with a comma can be read in two ways: no product is offered, and it is a question |
| Half a list was taken as a full one when the reply was stopped by a filter | Every end of a reply other than the normal one is "Not checked, a person must read it" |
| Wrong labels shown as certain: an allergy "past", enoxaparin "planned", cetirizine "stopped" | On an allergy, past, planned and stopped are always a question. A medicine with any label other than "present" needs its own confirm |
| PHQ-9 and GAD-7 were in the LOINC list, and other owners hold rights to them. 33914-3 is discouraged in LOINC | All three are out. The list says the status of each code. The saved run `app/eval/held-back-1.codes.txt` still names PHQ-9 and GAD-7: these two were taken out later, and a saved run is not changed |
| `make-keys.ts` crashed at its end. A CSV cell could start like a formula | Both fixed |
| **Missed with no sign:** a condition to hold metoprolol, an aspirin challenge, a lymphoma, "no fever" | The first two are now under "Maybe an item". **The other two are still invisible:** no reading pointed at them |

**The saved replies counted again with the new code** ($0, before reading, so these are not new runs):

| Saved run | Missed, medicines and allergies | Missed, the rest | Not a real item | Wrong label, certain | Unsure |
|---|---|---|---|---|---|
| practice-8 | 0 of 72 | 0 of 176 | 6 of 260 | 0 | 22 of 260 |
| held-back-2 | 0 of 229 | 8 of 552 | 24 of 822 | 11 of 822 | 71 of 822 (8.6 percent) |
| the 12 new notes | 2 of 143 | 15 of 248 | 26 of 408 | 3 of 408 | **60 of 408 (14.7 percent)** |

The three wrong labels that are left in the 12 new notes are on medicines and are not "present", so each needs its own confirm. The unsure share went up a little, because more is a question now. It still misses the mark on these notes.

**The price is more questions.** On the 10 samples there were 71 open questions, about 7 for each note. There are now 122, about 12 for each note, between 8 and 17: 13 times "what was tested", 95 on single items (29 medicines or allergies that are not "present", 39 codes, 22 labels, 17 words, and one item can have two), and 14 places to look at.

### The second test, of the corrected version

The same AI session tested commit `1b80101` again. No prompt was changed after it, and no new live run was made. `app/tests/review.ts` has a check for each of the first three faults. Of the new checks, 15 fail on `1b80101`.

| Found | Now |
|---|---|
| In a note with "Serum:", "CSF:" and "Urine:" on three lines, one question covered all 9 values. "Yes, all blood" and the button exported the urine sodium with a serum code | Every line with its own heading, and every word for a specimen, starts a new question. This note now has three. The server refuses one answer for values of two questions |
| For "haloperidol .5 mg" and the reply "5 mg", the app accepted 5 mg with no question and offered the 5 MG tablet | A piece of a longer number is never accepted. The whole number of the note is shown, as a question |
| A confirmed item that a new reading of the same note did not find stayed in the export with no sign | The page says "Not found in the last reading", and the JSON and the CSV have a field for it |
| About 13 questions and 7 minutes for a note of 146 words, 47 questions and 24 minutes for one of 1,000 words (its estimate). People will click without reading | Each question is one short row with buttons and keys, in groups, medicines and allergies first, with the progress. The number of questions did not go down. **Nobody has measured the time with the new rows** |
| The app did not print the notice of the NLM | It is on the "Developers" page, beside the LOINC notice |

**What the button for all does.** The session counted it on its 12 notes: one click confirms 231 of 408 items. One of them was clearly wrong: "HIV" with the label "family", for "partner is HIV neg". Of the 43 medicines and allergies among them, 0 were wrong. A wrong "present" can be in such a click, and the page says so beside the button.

**The questions now.** The 10 samples still have 122, counted as above. The page shows 102 rows at the start, and answers open the rest. The saved replies of the 12 notes give 179 rows at the start, 20 of them "what was tested", before any answer opens a new one. The note with 1,000 words has 47 of them.

## Sully M1 or Text to JSON for the first reading

The same first reading was tried with Sully Text to JSON on two practice notes (`app/scripts/text-to-json.ts`, saved in `app/eval/text-to-json.txt`, $0.10).

| Note | Text to JSON: missed | Text to JSON: wrong labels | Cost of one note |
|---|---|---|---|
| p02 (39 items) | 4 | 3 | $0.05 |
| p03 (26 items) | 0 | 4 | $0.05 |

Both found only words that stand in the note. The kit uses **M1**, for three reasons. The three separate requests of the first reading cost less than a cent for one note, where one Text to JSON request costs 5 cents. The second reading and the look at the whole note need marks inside the text and their own instructions, which is a chat request and not a fixed schema. And in this small test, M1 with two readings showed no wrong label as certain on these notes. The comparison is not even: Text to JSON had one reading and M1 had two. Two notes prove little.
