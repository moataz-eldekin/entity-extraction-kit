# Testing the Clinical Entity Extraction Kit

**Read this first.** AI sessions wrote the notes, the code and the answer keys. No clinician and no outside person has reviewed this kit. The notes are made up. Real notes have other wording and other traps.

## The pass mark

Written on December 24, 2026, and committed with the notes and the answer keys before any app code.

There are 10 notes for practice, and they are also the samples of the app. 24 more notes are kept back and run once, at the end.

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

None yet.
