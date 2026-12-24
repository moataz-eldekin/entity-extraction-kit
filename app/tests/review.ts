/**
 * One check for each thing that a separate AI session found in version 9bfd092, and then in version 1b80101. Each group of checks
 * fails on the version that it is about.
 * Whole runs against a made-up Sully. Nothing is sent. Run: npx tsx tests/review.ts
 */
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { linesFromText } from "../lib/lines";
import type { Item, Note } from "../lib/types";
import { item, makeNote, moreau } from "./fixtures";
import { check, done, refused, same } from "./harness";
import { scratch } from "./scratch";

type Row = Record<string, unknown>;
type Script = Partial<Record<"meds" | "labs" | "problems" | "findings" | "names" | "orders" | "second" | "whole", { items?: unknown[]; status?: number; finish?: string | null; marks?: unknown[] }>> & { override?: Record<string, Row> };
let script: Script = {};
const NAMES = ["metformin", "warfarin", "lisinopril", "haloperidol", "insulin"];
const KIND: [keyof Script, string][] = [["meds", "You mark the medicines and the allergies"], ["labs", "You mark the lab tests"], ["problems", "You mark the problems, the symptoms"], ["findings", "You mark two things"], ["names", "You look for names of medicines"], ["orders", "You look for one thing"], ["whole", "Read the whole note to its last line"], ["second", "are marked with a number"]];
globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
  const u = decodeURIComponent(String(url));
  if (u.includes("rxnav")) {
    const strength = [{ tty: "SCD", conceptProperties: [{ rxcui: "310671", name: "haloperidol 5 MG Oral Tablet", suppress: "N" }] }];
    const name = /rxcui\.json\?name=(.*?)&/.exec(u)?.[1];
    const id = /rxcui\/(\d+)\/properties/.exec(u)?.[1];
    const body = u.includes("version") ? { version: "T1" } : name ? { idGroup: { rxnormId: [String(NAMES.indexOf(name) + 1)] } } : id ? { properties: { rxcui: id, name: NAMES[Number(id) - 1], tty: "IN", suppress: "N" } } : u.includes("drugs.json") ? { drugGroup: { conceptGroup: strength } } : {};
    return new Response(JSON.stringify(body), { status: 200 });
  }
  const [system, user] = (JSON.parse(String(init.body)) as { messages: { content: string }[] }).messages.map((m) => m.content);
  const kind = KIND.find(([, t]) => system.includes(t))![0] as Exclude<keyof Script, "override">;
  const s = script[kind];
  if (s?.status) return new Response(JSON.stringify({ error: { code: "internal", message: "down" } }), { status: s.status });
  let content: unknown = kind === "orders" ? { lines: [] } : { items: s?.items ?? [] };
  if (kind === "second" || kind === "whole") {
    const known = [script.meds, script.labs, script.problems].flatMap((x) => (x?.items ?? []) as Row[]);
    const marks = [...user.matchAll(/⟦(\d+):(.*?)⟧/g)].map((m) => {
      const it = known.find((i) => i.value === m[2]) ?? known.find((i) => i.words === m[2]) ?? {};
      const is = it.kind ?? "problem";
      const base = kind === "second" ? { is, label: it.label ?? "present", amount: it.strength ?? "", test: it.words ?? "", when: it.when ?? "" } : { line: 1, answer: is === "medicine" ? "goes on" : is === "allergy" ? "stands" : "measured" };
      return { n: Number(m[1]), words: m[2], ...base, ...(kind === "second" ? script.override?.[m[2]] : {}) };
    });
    content = { marks };
  }
  return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) }, finish_reason: s && "finish" in s ? s.finish : "stop" }], usage: { prompt_tokens: 10, completion_tokens: 5 } }), { status: 200 });
}) as typeof fetch;

const T = "Takes metformin 500 mg BID and warfarin 5 mg.\nAllergic to penicillin.\nK 3.1 on 12/20, 4.4 today.\nBP 138/84.\nNo chest pain.";
const M = (words: string, line = 1, kind = "medicine", label = "present", more: Row = {}): Row => ({ line, kind, words, label, ...more });
const BASE: Script = {
  meds: { items: [M("metformin", 1, "medicine", "present", { strength: "500 mg" }), M("warfarin", 1, "medicine", "present", { strength: "5 mg" }), M("penicillin", 2, "allergy")] },
  labs: { items: [M("K", 3, "lab", "past", { value: "3.1", when: "12/20" }), M("K", 3, "lab", "present", { value: "4.4", when: "today" }), M("BP", 4, "lab", "present", { value: "138/84" })] },
  problems: { items: [M("chest pain", 5, "problem", "denied")] },
};

async function main() {
  const app = process.cwd();
  const clean = scratch();
  Object.assign(process.env, { SULLY_API_KEY: "test-key", SULLY_ACCOUNT_ID: "test-account", SULLY_API_BASE_URL: "http://127.0.0.1:1" });
  const store = await import("../lib/store");
  const { beginRun, runNote } = await import("../lib/pipeline");
  const decide = await import("../lib/decide");
  const { exportCsv, exportJson } = await import("../lib/export");
  const { loinc, loincTable, rxnorm, rxnav } = await import("../lib/codes");
  const { progress, questionGroups, questions, sampleBlocks } = await import("../lib/items");

  let k = 0;
  const w = (n: Note, s: { from: number; to: number }) => n.text.slice(s.from, s.to);
  const it = (n: Note, name: string, value?: string): Item | undefined => n.items.find((i) => w(n, i.name) === name && (!value || (i.fields.value && w(n, i.fields.value) === value)));
  async function read(s: Script, text = T): Promise<Note> {
    script = s;
    const n = makeNote({ id: `r${++k}`, text, items: [], readAt: undefined });
    const run = beginRun(n);
    await store.addNote(n);
    await runNote(n.id, run);
    return (await store.getNote(n.id))!;
  }
  async function again(n: Note, s: Script): Promise<Note> {
    script = s;
    let run = "";
    await store.updateNote(n.id, (x) => void (run = beginRun(x)));
    await runNote(n.id, run);
    return (await store.getNote(n.id))!;
  }
  /** Is this word anywhere on the page: as an item, a place to look at, or in the list without a place? */
  const shown = (n: Note, word: string) => n.items.some((i) => [i.name, ...Object.values(i.fields)].some((s) => w(n, s!).includes(word))) || n.maybe.some((m) => w(n, m.name).includes(word)) || (n.unplaced ?? []).some((x) => x.words.includes(word));
  const confirmClear = (n: Note) => store.updateNote(n.id, (x) => decide.confirmAll(x, { textRev: x.textRev, items: x.items.filter((i) => !i.confirmed && !questions(i).length).map((i) => ({ id: i.id, rev: i.rev })) }, moreau));
  const exported = (n: Note) => exportJson(n).items.map((i) => `${i.quote} ${i.label}`);

  // ---------- Blocker 1: a changed note ----------
  const meds = "lisinopril 10 mg daily\nmetformin 500 mg BID";
  for (const [before, after] of [["Current meds", "Stopped meds"], ["Current meds:", "Stopped meds:"], ["## Current medications", "## Stopped medications"], ["**Taking:**", "**Stopped:**"], ["Current meds: (reviewed today)", "STOPPED meds: (reviewed today)"]]) {
    let n = await read({ meds: { items: [M("lisinopril", 2, "medicine", "present", { strength: "10 mg" }), M("metformin", 3, "medicine", "present", { strength: "500 mg" })] } }, `${before}\n${meds}`);
    n = await confirmClear(n);
    const ready = exported(n).length;
    n = await store.updateNote(n.id, (x) => decide.changeText(x, { textRev: x.textRev, text: `${after}\n${meds}` }, moreau));
    same(`"${before}" to "${after}": nothing is exported any more`, [ready, exported(n)], [2, []]);
  }
  let n = await read(BASE);
  n = await confirmClear(n);
  n = await store.updateNote(n.id, (x) => decide.changeText(x, { textRev: 1, text: `${T}\nAll of this is about the father.` }, moreau));
  same("a sentence at the end: nothing is exported, and the earlier choice is on the item", [exported(n), it(n, "metformin")?.was?.label], [[], "present"]);
  const more = "\nAll of this is about the father.";
  n = await again(n, BASE);
  check("read again with the same answer: still to confirm, by one click", !exported(n).length && it(n, "metformin")?.label === "present" && Boolean(it(n, "metformin")?.again) && n.text.endsWith(more));
  n = await store.updateNote(n.id, (x) => decide.confirm(x, it(x, "metformin")!.id, { textRev: 2, rev: it(x, "metformin")!.rev, code: it(x, "metformin")!.code?.options[0]?.code ?? "none" }, moreau)).catch(() => n);
  same("then it is in the export", exported(n), ["metformin present"]);
  n = await read(BASE);
  n = await confirmClear(n);
  n = await again(n, { ...BASE, meds: { items: [M("metformin", 1, "medicine", "stopped", { strength: "500 mg" }), M("warfarin", 1, "medicine", "denied", { strength: "5 mg" }), M("penicillin", 2, "allergy", "family")] } });
  check("a new reading says something else: out of the export, and both are shown", !exported(n).some((x) => /metformin|warfarin|penicillin/.test(x)) && it(n, "metformin")?.was?.label === "present" && Boolean(it(n, "metformin")?.again?.includes("stopped")), exported(n));

  // ---------- Blocker 2: what was tested ----------
  const lab = (before: string, name: string, unit: string) => loinc(name, unit, true, before);
  for (const [b, name, unit] of [["Urine: ", "Na", "mmol/L"], ["64 mmol/L, ", "creatinine", "mg/dL"], ["Ascites: ", "albumin", "g/dL"], ["Pleural fluid - ", "amylase", "U/L"], ["Drain ", "Cr", "mg/dL"], ["24h urine: ", "Mg", "mg/dL"], ["", "K", "mmol/L"]]) check(`"${b}${name}": no single suggestion, and a choice that names the sample`, lab(b, name, unit).state === "choose" && !lab(b, name, unit).suggested && lab(b, name, unit).options.every((o) => o.note), lab(b, name, unit));
  const urine = "Urine: Na 64 mmol/L, creatinine 88 mg/dL, albumin 0.02 g/dL";
  n = await read({ labs: { items: [M("Na", 1, "lab", "present", { value: "64", unit: "mmol/L" }), M("creatinine", 1, "lab", "present", { value: "88", unit: "mg/dL" }), M("albumin", 1, "lab", "present", { value: "0.02", unit: "g/dL" })] } }, urine);
  await refused("the button for all refuses them", 409, () => decide.confirmAll(n, { textRev: 1, items: n.items.map((i) => ({ id: i.id, rev: i.rev })) }, moreau));
  const answer = (is: string) => decide.setSample?.(n, { textRev: 1, is, items: n.items.map((i) => ({ id: i.id, rev: i.rev })) }, moreau);
  answer("urine");
  same("one answer of a person for the block: urine codes", n.items.map((i) => i.code?.suggested), ["2955-3", "2161-8", "1754-1"]);
  same("a name that says it needs no question", [loinc("urine culture", "", false, "").suggested, loinc("serum Na", "mmol/L", true, "").suggested, loinc("urine Na", "mmol/L", true, "").suggested], ["630-4", "2951-2", "2955-3"]);

  // ---------- Blocker 3: nothing goes away without a sign ----------
  const two = { items: [M("metformin", 1, "medicine", "present", { strength: "500 mg" }), M("penicillin", 2, "allergy")] };
  n = await read({ ...BASE, meds: two, names: { items: [{ line: 1, words: "warfarin" }] }, second: { status: 500 } });
  check("only the look for names finds it, and the second reading fails: an unsure medicine", it(n, "warfarin")?.label === "unsure", n.items.map((i) => w(n, i.name)));
  n = await read({ ...BASE, meds: { items: [M("metformin"), M("warfarin"), M("penicillin", 2, "allergy", "warning")] } });
  check("an allergy with the label \"warning\": an unsure allergy", it(n, "penicillin")?.label === "unsure", n.items.map((i) => w(n, i.name)));
  n = await read(BASE);
  n = await again(n, { ...BASE, labs: { items: [M("K", 3, "lab", "present", { value: "4.4", when: "today" }), M("BP", 4, "lab")] } });
  check("a new reading with one of two K values, and a BP without its value: both values stay", shown(n, "3.1") && shown(n, "138/84"), n.items.map((i) => [w(n, i.name), i.fields.value && w(n, i.fields.value)]));
  n = await read({ labs: { items: [M("BP", 1, "lab", "present", { value: "152/94" })] } }, "BP 152 over 94.");
  check("a value that does not stand in the line: told", Boolean(it(n, "BP")?.check?.value?.includes("152/94")) || shown(n, "152/94"));
  n = await read({ ...BASE, meds: { items: [...(BASE.meds!.items as Row[]), M("insulin", 1)] } });
  check("words that are not in the note: listed, and no item", shown(n, "insulin") && !it(n, "insulin"));
  n = await read({ ...BASE, problems: { items: [M("chest pain", 5, "problem", "warning")] } });
  check("a problem that is only a warning: listed", shown(n, "chest pain"));

  // ---------- Fixes ----------
  const halo = await rxnorm("haloperidol", "0,5 mg", rxnav([]));
  check("0,5 mg: no product of 5 mg, and a question", !halo.options.some((o) => /5 MG/.test(o.name)) && halo.state === "choose" && Boolean(halo.why), halo);
  for (const finish of ["content_filter", null]) {
    n = await read({ ...BASE, meds: { items: [M("metformin")], finish } });
    check(`half a list that ended with ${finish}: not checked`, n.notChecked.some((c) => c.what === "medicines and allergies") && !it(n, "metformin"), n.notChecked);
  }
  same("scored questionnaires: no code", [loinc("PHQ-9", "", true, "").state, loinc("GAD-7", "", true, "").state], ["none", "none"]);
  check("no code that is not active in LOINC", loincTable().tests.every((t) => t.codes.every((c) => c.status === "ACTIVE" && !["33914-3", "44261-6", "70274-6"].includes(c.code))));
  check("the LOINC notice stands beside the list", (() => {
    try {
      return readFileSync("config/LOINC_short_license.txt", "utf8").includes("This material contains content from LOINC (http://loinc.org).");
    } catch {
      return false;
    }
  })());
  for (const label of ["past", "planned", "stopped"]) {
    n = await read({ ...BASE, meds: { items: [M("metformin", 1, "medicine", label, { strength: "500 mg" }), M("penicillin", 2, "allergy", label)] } });
    check(`both readings say "${label}": the allergy is a question, the medicine needs its own confirmation`, it(n, "penicillin")?.label === "unsure" && it(n, "metformin")?.label === label && questions(it(n, "metformin")!).length > 0);
  }
  const text = "-2+cmd|x @x -2.5 -2 +2";
  const cells = ["-2+cmd|x", "@x", "-2.5", "-2", "+2"].map((x, i) => {
    const from = i === 3 ? text.lastIndexOf("-2 ") : text.indexOf(x);
    return { ...item(text, x, "problem", "present", { id: `c${i}`, confirmed: { by: "x", byId: "x", at: "t", code: null } }), name: { from, to: from + x.length } };
  });
  same("CSV: every formula is made harmless, a plain negative number is not touched", exportCsv(makeNote({ text, items: cells })).split("\r\n").slice(1, 6).map((l) => l.split(",")[0]), ["'-2+cmd|x", "'@x", "-2.5", "-2", "'+2"]);

  // ---------- The second review, of version 1b80101 ----------
  // On that version 15 of the checks up to "the sign is gone" fail. The others hold what was right already.
  const L = (words: string, line: number, value: string, unit = "mg/dL") => M(words, line, "lab", "present", { value, unit });
  const blocksOf = (x: Note) => sampleBlocks(x).map((b) => b.map((i) => w(x, i.name)).join(" "));
  const answerFor = (x: Note, is: string, items: Item[]) => decide.setSample(x, { textRev: x.textRev, is, items: items.map((i) => ({ id: i.id, rev: i.rev })) }, moreau);
  const R11 = `ED 12/05/2026 22F college student
CC HA, fever, stiff neck x1 day. no rash, no seizure
T 39.1 C HR 118 BP 104/62 sat 98%
Serum: Na 128 mmol/L, creatinine 0.7 mg/dL, glucose 104 mg/dL, WBC 19.4 K/uL
LP done 14:20, CSF: WBC 1850, glucose 22 mg/dL, protein 210 mg/dL, gram stain GPC pairs
Urine: Na 64 mmol/L, creatinine 88 mg/dL, albumin 0.02 g/dL
UPT neg`;
  const r11Line = (start: string) => linesFromText(R11).find((l) => R11.startsWith(start, l.from))!.n;
  const [ser, csf, uri] = [r11Line("Serum"), r11Line("LP done"), r11Line("Urine")];
  n = await read({ labs: { items: [L("Na", ser, "128", "mmol/L"), L("creatinine", ser, "0.7"), L("glucose", ser, "104"), L("WBC", ser, "19.4", "K/uL"), M("WBC", csf, "lab", "present", { value: "1850" }), L("glucose", csf, "22"), L("Na", uri, "64", "mmol/L"), L("creatinine", uri, "88"), L("albumin", uri, "0.02", "g/dL")] } }, R11);
  same("r11: serum, CSF and urine are three questions", blocksOf(n), ["Na creatinine glucose WBC", "WBC glucose", "Na creatinine albumin"]);
  await refused("r11: the server takes no one answer for all of them", 409, () => answerFor(structuredClone(n), "blood", sampleBlocks(n).flat()));
  n = await store.updateNote(n.id, (x) => answerFor(x, "blood", sampleBlocks(x)[0]));
  n = await confirmClear(n);
  same("r11: \"blood\" for the first question and the button: only serum values are exported", exportJson(n).items.filter((i) => i.kind === "lab").map((i) => i.line), exportJson(n).items.filter((i) => i.kind === "lab").map(() => ser));
  check("r11: and they are there", exportJson(n).items.some((i) => i.code === "2951-2"));
  const two2 = (t: string, a: string, b: string) => read({ labs: { items: [L("Na", 1, a, "mmol/L"), L("Na", linesFromText(t).length, b, "mmol/L")] } }, t).then((x) => blocksOf(x).length);
  same("the specimen after the value, a heading, a colon: never one question", [await two2("Na 138 mmol/L\nNa 64 mmol/L (urine)", "138", "64"), await two2("Na 138 mmol/L, Na 64 mmol/L (urine)", "138", "64"), await two2("Na 138 mmol/L (serum)\nNa 64 mmol/L", "138", "64"), await two2("Na 138 mmol/L\nNa 64 mmol/L from the drain", "138", "64"), await two2("Na 138 mmol/L\nLast week Na 64 mmol/L", "138", "64"), await two2("Na 138 mmol/L; spot: Na 64 mmol/L", "138", "64")], [2, 2, 2, 2, 2, 2]);
  same("not new: values with no words between them stay one question", [await two2("Labs: Na 138 mmol/L\nNa 64 mmol/L", "138", "64"), await two2("Na 138 mmol/L, Na 64 mmol/L", "138", "64")], [1, 1]);

  for (const [t, gave, whole] of [["haloperidol .5 mg at night", "5 mg", ".5 mg"], ["haloperidol 1/2 mg", "2 mg", "1/2 mg"], ["haloperidol 2-5 mg", "5 mg", "2-5 mg"], ["haloperidol <5 mg", "5 mg", "<5 mg"], ["haloperidol 0,5 mg", "5 mg", "0,5 mg"], ["haloperidol 2.5 mg", "5 mg", "2.5 mg"], ["haloperidol -5 mg", "5 mg", "-5 mg"]]) {
    n = await read({ meds: { items: [M("haloperidol", 1, "medicine", "present", { strength: gave })] }, override: { haloperidol: { amount: whole } } }, t);
    const h = it(n, "haloperidol")!;
    check(`"${t}" and the reply "${gave}": the whole number is shown, as a question, with no 5 MG tablet`, Boolean(h.fields.strength) && w(n, h.fields.strength!) === whole && Boolean(h.check?.strength) && questions(h).includes("words") && !(h.code?.options ?? []).some((o) => / 5 MG/.test(o.name)), [h.fields.strength && w(n, h.fields.strength), h.check, h.code?.options.map((o) => o.name)]);
  }
  n = await read({ labs: { items: [M("troponin", 1, "lab", "present", { value: "0.01", unit: "ng/mL" })] } }, "troponin <0.01 ng/mL");
  check("a value without its sign: the same", w(n, it(n, "troponin")!.fields.value!) === "<0.01" && questions(it(n, "troponin")!).includes("words"));
  n = await read({ meds: { items: [M("albuterol", 1, "medicine", "present", { way: "2 puffs q4h" })] } }, "albuterol 1-2 puffs q4h");
  check("how it is taken, without the first number: the same", w(n, it(n, "albuterol")!.fields.way!) === "1-2 puffs q4h" && questions(it(n, "albuterol")!).includes("words"));
  n = makeNote({ text: "Takes haloperidol .5 mg." });
  await refused("a person cannot add the piece of a number either", 400, () => decide.add(n, { textRev: 1, kind: "medicine", label: "present", line: 1, words: "haloperidol", fields: { strength: "5 mg" } }, undefined, moreau));
  n = await read({ meds: { items: [M("haloperidol", 1, "medicine", "present", { strength: "5 mg" })] } }, "haloperidol 5 mg");
  n = await store.updateNote(n.id, (x) => decide.changeText(x, { textRev: 1, text: "haloperidol <5 mg" }, moreau));
  check("a sign put before the number: the old item has no place any more", !it(n, "haloperidol") && n.unplaced.length === 1);

  n = await read(BASE);
  n = await confirmClear(n);
  n = await again(n, { ...BASE, problems: { items: [] } });
  const row = () => exportJson(n).items.find((i) => i.quote === "chest pain");
  const csv = () => exportCsv(n).split("\r\n").find((l) => l.startsWith("chest pain"))?.split(",").pop();
  check("confirmed, and not found by the next reading of the same note: it stays, with a sign in the JSON, in the CSV and on the item", row()?.notFoundInLastReading === true && exportJson(n).counts.notFoundInLastReading === 1 && csv() === "true" && it(n, "chest pain")?.missed === true, [row(), csv()]);
  n = await again(n, { ...BASE, problems: { status: 500 } });
  check("a reading of this part that failed changes nothing about the sign", row()?.notFoundInLastReading === true);
  n = await again(n, BASE);
  check("found again: the sign is gone, the confirmation is not", row()?.notFoundInLastReading === false && csv() === "false");

  // Every question is in the list for the page, medicines and allergies first, and answers are counted.
  n = await read({ ...BASE, meds: { items: [M("metformin", 1, "medicine", "stopped", { strength: "500 mg" }), M("penicillin", 2, "allergy", "past"), M("insulin", 1)] } });
  const rows = () => questionGroups(n).flatMap((g) => g.rows);
  const inRows = new Set(rows().flatMap((r) => (r.is === "block" ? r.items.map((i) => i.id) : r.is === "item" ? [r.item.id] : r.is === "maybe" ? [r.place.id] : [r.entry.id])));
  check("no question is left out of the list", [...n.items.filter((i) => questions(i).length), ...n.maybe, ...n.unplaced].every((x) => inRows.has(x.id)) && questionGroups(n)[0].name === "Medicines and allergies", rows().map((r) => r.id));
  const { all } = progress(n);
  same("nothing is answered at the start", [progress(n).answered, all], [0, rows().length]);
  n = await store.updateNote(n.id, (x) => decide.confirm(x, it(x, "metformin")!.id, { textRev: 1, rev: it(x, "metformin")!.rev, code: "none" }, moreau));
  n = await store.updateNote(n.id, (x) => decide.looked(x, { textRev: 1, id: x.unplaced[0].id }, moreau));
  same("two answers: two of the same number", progress(n), { answered: 2, all });

  // make-keys runs to its end, in a copy of the folder.
  const tmp = mkdtempSync(path.join(os.tmpdir(), "entity-extraction-keys-"));
  for (const d of ["scripts", "test-data", "lib", "package.json", "tsconfig.json"]) cpSync(path.join(app, d), path.join(tmp, d), { recursive: true });
  let end = "";
  try {
    execFileSync(path.join(app, "node_modules/.bin/tsx"), ["scripts/make-keys.ts"], { cwd: tmp, stdio: "pipe" });
  } catch (err) {
    end = String((err as { stderr?: Buffer }).stderr ?? err).slice(0, 200);
  }
  rmSync(tmp, { recursive: true });
  same("make-keys.ts runs to its end", end, "");
  clean();
  done("review");
}
void main();
