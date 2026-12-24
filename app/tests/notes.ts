/** Decisions, changed notes and the export. Nothing is sent. Run: npx tsx tests/notes.ts */
import { add, changeText, confirm, confirmAll, correct, newCode, readDraft, remove, takeBack } from "../lib/decide";
import { exportCsv, exportJson } from "../lib/export";
import { finish, withoutStoppedRun } from "../lib/pipeline";
import { questions } from "../lib/items";
import type { Coded } from "../lib/extract";
import type { Note } from "../lib/types";
import { bell, item, makeNote, moreau, TEXT } from "./fixtures";
import { check, done, refused, same } from "./harness";

const get = (n: Note, id: string) => n.items.find((i) => i.id === id)!;
const saw = (n: Note, id: string, more = {}) => ({ textRev: n.textRev, rev: get(n, id).rev, ...more });
const quotes = (n: Note) => exportJson(n).items.map((i) => i.quote);

async function main() {
  // ---------- Confirm ----------
  let n = makeNote();
  same("before: nothing in the export, five open", [exportJson(n).items.length, exportJson(n).counts], [0, { confirmed: 0, heldBack: 0, notConfirmed: 5, removed: 0, otherPlacesNotLookedAt: 0, notFoundInLastReading: 0 }]);
  await refused("a CSV with nothing confirmed", 409, () => exportCsv(n));
  confirm(n, "met", saw(n, "met", { code: "6809" }), moreau);
  same("one confirmed: only that one is listed", [quotes(n), exportJson(n).counts], [["metformin"], { confirmed: 1, heldBack: 0, notConfirmed: 4, removed: 0, otherPlacesNotLookedAt: 0, notFoundInLastReading: 0 }]);
  const row = exportJson(n).items[0];
  same("with everything that the export promises", [row.line, row.from, row.to, row.label, row.code, row.codeSystem, row.codeListVersion, row.confirmedBy, row.details.strength?.quote], [1, 6, 15, "present", "6809", "http://www.nlm.nih.gov/research/umls/rxnorm", "RxNorm 1", "Ines Moreau", "500 mg"]);
  check("and the time", Date.now() - Date.parse(row.confirmedAt) < 5000);
  check("nothing that is open is in the files", !JSON.stringify(exportJson(n)).includes("asthma") && !exportCsv(n).includes("asthma"));
  await refused("confirm again", 409, () => confirm(n, "met", saw(n, "met", { code: "6809" }), bell));
  await refused("an old version of the item", 409, () => takeBack(n, "met", { textRev: 1, rev: 1 }, bell));
  await refused("an old version of the note", 409, () => confirm(n, "pain", { textRev: 0, rev: 1, code: "none" }, moreau));
  await refused("an item that does not exist", 409, () => confirm(n, "__proto__", { textRev: 1, rev: 1 }, moreau));
  await refused("unsure without a label", 400, () => confirm(n, "asthma", saw(n, "asthma"), moreau));
  await refused("unsure with a wrong label", 400, () => confirm(n, "asthma", saw(n, "asthma", { label: "constructor" }), moreau));
  await refused("a label is not changed on the side", 400, () => confirm(n, "pain", saw(n, "pain", { label: "present" }), moreau));
  await refused("more than one code: one must be picked", 400, () => confirm(n, "a1c", saw(n, "a1c"), moreau));
  await refused("a code that is not in the list", 400, () => confirm(n, "a1c", saw(n, "a1c", { code: "1-1" }), moreau));
  confirm(n, "a1c", saw(n, "a1c", { code: "17856-6" }), moreau);
  confirm(n, "asthma", saw(n, "asthma", { label: "present" }), moreau);
  same("picked code, chosen label", [get(n, "a1c").confirmed?.code?.code, get(n, "asthma").label], ["17856-6", "present"]);
  confirm(n, "pain", saw(n, "pain", { code: "6809" }), moreau);
  same("a problem never gets a code, also when one is sent", get(n, "pain").confirmed?.code, null);
  takeBack(n, "met", saw(n, "met"), bell);
  check("taken back: not in the export", !quotes(n).includes("metformin"));
  remove(n, "met", saw(n, "met"), bell);
  same("removed: not listed, and counted apart", [quotes(n).includes("metformin"), exportJson(n).counts.removed], [false, 1]);
  await refused("a removed item cannot be confirmed", 409, () => confirm(n, "met", saw(n, "met", { code: "6809" }), moreau));

  // ---------- Together ----------
  n = makeNote();
  const all = (ids: string[]) => ({ textRev: n.textRev, items: ids.map((id) => ({ id, rev: get(n, id).rev })) });
  for (const id of ["asthma", "a1c"]) await refused(`together, with ${id}`, 409, () => confirmAll(n, all(["met", id]), moreau));
  same("and then nothing is confirmed", exportJson(n).items.length, 0);
  get(n, "pain").check = { value: "x" };
  await refused("together, with something to check", 409, () => confirmAll(n, all(["pain"]), moreau));
  await refused("together, nothing", 400, () => confirmAll(n, { textRev: 1, items: [] }, moreau));
  confirmAll(n, all(["met", "cancer", "cancer"]), moreau);
  same("the ones without a question", [quotes(n), get(n, "met").confirmed?.code?.code], [["metformin", "breast cancer"], "6809"]);
  same("a failed look-up is a question", questions(item(TEXT, "metformin", "medicine", "present", { code: { state: "failed", options: [] } })), ["no answer of the code list"]);

  // ---------- Correct and add ----------
  n = makeNote();
  const d = { kind: "problem", label: "denied", line: 2, words: "chest pain", fields: {} };
  await refused("words that are not in the note", 400, () => readDraft(n, { ...d, words: "chest tightness" }));
  await refused("words of another line", 400, () => readDraft(n, { ...d, line: 1 }));
  await refused("half a word", 400, () => readDraft(n, { ...d, words: "ches" }));
  await refused("a line that does not exist", 400, () => readDraft(n, { ...d, line: 99 }));
  await refused("a kind that does not exist", 400, () => readDraft(n, { ...d, kind: "__proto__" }));
  await refused("a detail that is not in the line", 400, () => readDraft(n, { kind: "medicine", label: "present", line: 1, words: "metformin", fields: { strength: "850 mg" } }));
  await refused("a place over two lines", 400, () => readDraft(n, { ...d, at: { from: 20, to: 35 }, words: "x" }));
  await refused("a place with other words", 409, () => readDraft(n, { ...d, at: { from: 0, to: 5 }, words: "chest" }));
  await refused("the same item two times", 409, () => add(n, { ...d, textRev: 1 }, undefined, moreau));
  add(n, { kind: "procedure", label: "present", words: "today", at: { from: TEXT.indexOf("today"), to: TEXT.indexOf("today") + 5 }, textRev: 1, key: "k1" }, undefined, moreau);
  add(n, { kind: "procedure", label: "present", words: "today", line: 3, textRev: 1, key: "k1" }, undefined, moreau);
  same("added once, also when the form is sent again", n.items.filter((i) => i.from === "person").length, 1);
  same("not confirmed by adding it", quotes(n), []);
  correct(n, "asthma", saw(n, "asthma", { kind: "problem", label: "past", line: 5, words: "Maybe asthma", fields: {} }), undefined, bell);
  same("corrected", [get(n, "asthma").label, get(n, "asthma").setBy?.by, TEXT.slice(get(n, "asthma").name.from)], ["past", "Tariq Bell", "Maybe asthma."]);
  await refused("two people: the second one saw the old item", 409, () => correct(n, "asthma", { textRev: 1, rev: 1, kind: "problem", label: "present", line: 5, words: "asthma" }, undefined, moreau));
  newCode(n, "met", saw(n, "met"), { state: "none", options: [] });
  same("a new answer of the code list is a new version", [get(n, "met").rev, get(n, "met").code?.state], [2, "none"]);

  // ---------- A changed note ----------
  const ready = () => {
    n = makeNote();
    confirmAll(n, all(["met", "pain", "cancer"]), moreau);
    return n;
  };
  const edit = (text: string) => changeText(n, { textRev: n.textRev, text }, bell);
  ready();
  edit(`New first line.\n${TEXT}`);
  same("a new line above: nothing is confirmed, the words move, the earlier choice is kept", [quotes(n), n.text.slice(get(n, "met").name.from, get(n, "met").name.to), get(n, "met").was?.label, get(n, "met").was?.code?.code, n.unread], [[], "metformin", "present", "6809", [1]]);
  same("and one click confirms it again, with no label to choose", (confirm(n, "met", saw(n, "met", { code: "6809" }), moreau), [get(n, "met").confirmed?.by, get(n, "met").again, get(n, "met").was]), ["Ines Moreau", undefined, undefined]);
  same("the export stays empty until M1 has read the changed note, and says so", [quotes(n), exportJson(n).changedAndNotReadAgain, exportJson(n).counts.heldBack], [[], true, 1]);
  await refused("also as a CSV", 409, () => exportCsv(n));
  ready();
  edit(TEXT.replace("Takes metformin", "Does not take metformin"));
  await refused("a changed note: not part of a confirmation together", 409, () => confirmAll(n, all(["met"]), moreau));
  ready();
  edit(TEXT.replace("500 mg", "1000 mg"));
  same("its own words changed: in the list without a place, with what it was", [n.items.some((i) => i.id === "met"), n.unplaced.map((x) => x.words), n.unplaced[0].why.includes("confirmed as present by Ines Moreau")], [false, ["metformin, strength: 500 mg, how it is taken: BID"], true]);
  ready();
  await refused("an old version", 409, () => changeText(n, { textRev: 0, text: "x" }, bell));
  await refused("empty", 400, () => edit("  "));
  await refused("too long", 400, () => edit("x".repeat(12_001)));

  // Many random changes: whatever is changed, nothing stays confirmed, nothing is exported, and nothing is lost.
  let bad = 0;
  let changes = 0;
  let seed = 11;
  const rnd = (k: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % k;
  for (let k = 0; k < 2000; k++) {
    ready();
    const at = rnd(TEXT.length);
    const words = ["", " no", " metformin", "x", "\n", " denies pain", "5"][rnd(7)];
    try {
      edit(TEXT.slice(0, at) + words + TEXT.slice(at + rnd(12)));
    } catch {
      continue;
    }
    if (n.textRev === 1) continue; // the same text
    changes++;
    if (n.items.some((i) => i.confirmed || !questions(i).length) || exportJson(n).items.length || n.items.length + n.unplaced.length !== 5) bad++;
  }
  same(`${changes} random changes: nothing stays confirmed, nothing is exported, nothing is lost`, [bad, changes > 1500], [0, true]);

  // ---------- M1 reads again ----------
  const found = (words: string, label: Coded["label"], kind: Coded["kind"] = "problem"): Coded => ({ line: 1, readings: [], ...item(n.text, words, kind, label) }) as unknown as Coded;
  const out = (items: Coded[], notChecked: Note["notChecked"] = []) => ({ lines: [], items, maybe: [], orders: [], lost: [], notChecked });
  n = makeNote();
  confirm(n, "pain", saw(n, "pain"), moreau);
  correct(n, "cancer", saw(n, "cancer", { kind: "problem", label: "past", line: 4, words: "breast cancer" }), undefined, moreau);
  finish(n, out([found("chest pain", "denied"), found("breast cancer", "past"), found("asthma", "unsure")]));
  same("what people decided stays when M1 says the same, the rest is new", n.items.filter((i) => i.id !== "met" && i.id !== "a1c").map((i) => [n.text.slice(i.name.from, i.name.to), i.label, Boolean(i.confirmed)]), [["chest pain", "denied", true], ["breast cancer", "past", false], ["asthma", "unsure", false]]);
  same("nothing that an earlier reading found goes away without a word", (finish((n = makeNote()), out([found("asthma", "past")])), n.items.map((i) => [i.id === "met" || i.id === "a1c" ? i.id : n.text.slice(i.name.from, i.name.to), i.label])), [["met", "unsure"], ["chest pain", "unsure"], ["a1c", "unsure"], ["breast cancer", "unsure"], ["asthma", "past"]]);
  n = makeNote({ items: [] });
  finish(n, { ...out([]), lost: [{ kind: "lab", line: 1, words: "A1c", why: "x" }, { kind: "problem", line: 2, words: "stroke", why: "x" }] });
  same("a wrong line: the words are offered where they stand, and other words are listed", [n.maybe.map((m) => n.text.slice(m.name.from, m.name.to)), n.unplaced.map((x) => x.words)], [["A1c"], ["stroke"]]);
  n = makeNote({ items: [], readAt: undefined });
  const parts = ["medicines and allergies", "labs and vitals", "problems, symptoms and procedures"].map((what) => ({ what, why: "down" }));
  finish(n, out([], parts));
  check("every part failed: not read, and it says so", !n.readAt && n.notChecked.length === 3);
  n = makeNote();
  finish(n, out([found("asthma", "past")], [parts[0]]));
  check("the medicines failed: the earlier medicine stays", n.items.some((i) => i.id === "met") && n.notChecked.length === 1);
  finish(n, undefined, { title: "x", message: "Keys were refused." });
  same("nothing came back: the reason is there", n.notChecked[0].why, "Keys were refused.");
  n = withoutStoppedRun(makeNote({ readAt: undefined, items: [], run: { id: "r", startedAt: new Date().toISOString(), server: "another" } }));
  check("a run that a restart ended is not \"still going\", and not \"nothing found\"", !n.run && n.notChecked.length === 1);

  // ---------- CSV ----------
  const text = '=SUM(A1) "quoted", word.\nBP -5.';
  n = makeNote({ text, items: [item(text, '=SUM(A1) "quoted", word', "problem", "present", { id: "a", confirmed: { by: "+Eve", byId: "e", at: "t", code: null } }), item(text, "BP", "lab", "present", { id: "b", fields: { value: { from: text.indexOf("-5"), to: text.indexOf("-5") + 2 } }, confirmed: { by: "x", byId: "e", at: "t", code: null } })] });
  const csv = exportCsv(n).split("\r\n");
  check("a formula is made harmless, quotes are doubled, a minus value stays a number", csv[1].startsWith('"\'=SUM(A1) ""quoted"", word"') && csv[1].includes("'+Eve") && csv[2].includes(",-5,"), csv);
  done("notes");
}
void main();
