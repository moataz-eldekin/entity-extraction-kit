/** Decisions, changed notes and the export. Nothing is sent. Run: npx tsx tests/notes.ts */
import { add, changeText, confirm, confirmAll, correct, newCode, readDraft, remove, takeBack } from "../lib/decide";
import { exportCsv, exportJson } from "../lib/export";
import { finish, withoutStoppedRun } from "../lib/pipeline";
import { questions } from "../lib/items";
import { linesFromText } from "../lib/lines";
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
  same("before: nothing in the export, five open", [exportJson(n).items.length, exportJson(n).counts], [0, { confirmed: 0, notConfirmed: 5, removed: 0 }]);
  await refused("a CSV with nothing confirmed", 409, () => exportCsv(n));
  confirm(n, "met", saw(n, "met", { code: "6809" }), moreau);
  same("one confirmed: only that one is listed", [quotes(n), exportJson(n).counts], [["metformin"], { confirmed: 1, notConfirmed: 4, removed: 0 }]);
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
  same("a new line above: confirmations stay and move", [quotes(n), exportJson(n).items[0].line, n.unread], [["metformin", "chest pain", "breast cancer"], 2, [1]]);
  ready();
  edit(TEXT.replace("Takes metformin", "Does not take metformin"));
  same("the line changed around the words: not confirmed, and unsure", [quotes(n), get(n, "met").label, questions(get(n, "met")).includes("label")], [["chest pain", "breast cancer"], "unsure", true]);
  await refused("and not part of a confirmation together", 409, () => confirmAll(n, all(["met"]), moreau));
  ready();
  edit(TEXT.replace("500 mg", "1000 mg"));
  same("its own words changed: gone from the list, and named in the log", [n.items.some((i) => i.id === "met"), n.log.at(-1)!.what.includes('"metformin" (line 1)')], [false, true]);
  ready();
  edit(`${TEXT}\nStop metformin today.`);
  same("another line names it now: not confirmed", [quotes(n), get(n, "met").label], [["chest pain", "breast cancer"], "unsure"]);
  ready();
  edit(TEXT.replace("\nMother", " \n\nMother"));
  same("only spaces: everything stays", quotes(n), ["metformin", "chest pain", "breast cancer"]);
  ready();
  edit(TEXT.replace("Takes metformin", "Stopped:\nTakes metformin"));
  same("a new heading above: everything under it is read again", quotes(n), []);
  edit(n.text);
  ready();
  edit(TEXT.replace("No chest", "N\no chest"));
  same("a line cut in two: not confirmed", quotes(n), ["metformin", "breast cancer"]);
  ready();
  await refused("an old version", 409, () => changeText(n, { textRev: 0, text: "x" }, bell));
  await refused("empty", 400, () => edit("  "));
  await refused("too long", 400, () => edit("x".repeat(12_001)));

  // Many random changes: an exported quote always stands in the note, in a line that is the same as when it was confirmed.
  let bad = 0;
  let seed = 11;
  const rnd = (k: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % k;
  for (let k = 0; k < 2000; k++) {
    ready();
    const was = new Map(n.items.filter((i) => i.confirmed).map((i) => [i.id, TEXT.split("\n").find((l) => l.includes(TEXT.slice(i.name.from, i.name.to)))!]));
    const at = rnd(TEXT.length);
    const words = ["", " no", " metformin", "x", "\n", " denies pain", "5"][rnd(7)];
    try {
      edit(TEXT.slice(0, at) + words + TEXT.slice(at + rnd(12)));
    } catch {
      continue;
    }
    for (const i of n.items) {
      if (!i.confirmed) continue;
      const l = linesFromText(n.text).find((x) => i.name.from >= x.from && i.name.to <= x.to);
      if (!l || n.text.slice(l.from, l.to) !== was.get(i.id)) bad++;
    }
    if (exportJson(n).items.length !== n.items.filter((i) => i.confirmed).length) bad++;
  }
  same("2,000 random changes: no confirmation stays on a changed line", bad, 0);

  // ---------- M1 reads again ----------
  const found = (words: string, label: Coded["label"], kind: Coded["kind"] = "problem"): Coded => ({ line: 1, readings: [], ...item(n.text, words, kind, label) }) as unknown as Coded;
  const out = (items: Coded[], notChecked: Note["notChecked"] = []) => ({ lines: [], items, maybe: [], orders: [], lost: [], notChecked });
  n = makeNote();
  confirm(n, "pain", saw(n, "pain"), moreau);
  correct(n, "cancer", saw(n, "cancer", { kind: "problem", label: "past", line: 4, words: "breast cancer" }), undefined, moreau);
  finish(n, out([found("chest pain", "present"), found("breast cancer", "present"), found("asthma", "past")]));
  same("what people decided stays, the rest is new", n.items.filter((i) => i.id !== "met" && i.id !== "a1c").map((i) => [n.text.slice(i.name.from, i.name.to), i.label, Boolean(i.confirmed)]), [["chest pain", "denied", true], ["breast cancer", "past", false], ["asthma", "past", false]]);
  same("nothing that an earlier reading found goes away without a word", (finish((n = makeNote()), out([found("asthma", "past")])), n.items.map((i) => [i.id === "met" || i.id === "a1c" ? i.id : n.text.slice(i.name.from, i.name.to), i.label])), [["met", "unsure"], ["chest pain", "unsure"], ["a1c", "unsure"], ["breast cancer", "unsure"], ["asthma", "past"]]);
  n = makeNote({ items: [] });
  finish(n, { ...out([]), lost: [{ kind: "lab", line: 1, words: "A1c" }, { kind: "problem", line: 2, words: "stroke" }] });
  same("a wrong line: the words are offered where they stand, and other words are counted", [n.maybe.map((m) => n.text.slice(m.name.from, m.name.to)), n.lost], [["A1c"], 1]);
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
