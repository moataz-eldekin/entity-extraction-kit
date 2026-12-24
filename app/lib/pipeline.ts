/**
 * One run: Sully M1 reads the note (lib/read.ts), plain code adds the codes (lib/codes.ts), and the answers go into the note.
 * A person starts a run. It never starts again on its own.
 */
import { createHash, randomUUID } from "node:crypto";
import { type Fetcher, rxnav } from "./codes";
import { isDemoMode, RUN_TIMEOUT_MS } from "./config";
import { refuse, sortItems } from "./decide";
import { toAppError } from "./errors";
import { codeFor, type Coded, extract, labCode } from "./extract";
import { fieldsOf, itemWords, KIND_NAME, LABEL_NAME, lineAt, sameItem } from "./items";
import { overlap, repeats, sameSpan, wordsAt } from "./place";
import type { Ask, Reading } from "./read";
import { savedAnswers } from "./samples";
import { getNote, updateNote } from "./store";
import { askM1, savedM1Call, SullyError } from "./sully";
import type { ApiCall, AppError, CodeAnswer, FieldName, Item, Kind, Maybe, Note, NoteView, Span, Unplaced, User } from "./types";
import type { Draft } from "./decide";

/** This name lives as long as the server process. A run with another name was started before a restart, and nobody works on it any more. */
const holder = globalThis as unknown as { __entityServer?: string };
const SERVER = (holder.__entityServer ??= randomUUID());
export const isRunning = (n: Pick<Note, "run">): boolean => n.run?.server === SERVER && Date.now() - Date.parse(n.run.startedAt) < RUN_TIMEOUT_MS;
const ALL = "medicines, allergies, labs, vitals, problems and procedures";
/** The note as it is when its run has stopped halfway. Pages and changes both start from this. */
export function withoutStoppedRun(n: Note): Note {
  if (!n.run || isRunning(n)) return n;
  return { ...n, run: undefined, notChecked: [{ what: n.readAt ? "the note as it is now" : ALL, why: "The work stopped halfway. The server was probably restarted. You can ask M1 again." }] };
}
export function viewOf(n: Note, user: User): NoteView {
  const { run: _run, clientKey: _key, ...rest } = withoutStoppedRun(n);
  void _run;
  void _key;
  return { ...rest, running: isRunning(n), canEdit: user.role === "reviewer" };
}

/** Marks the start of a run (inside the lock) and returns its id. */
export function beginRun(n: Note): string {
  if (isRunning(n)) throw refuse("Still working", "M1 is reading this note. Wait until it is done.");
  n.run = { id: randomUUID(), startedAt: new Date().toISOString(), server: SERVER };
  n.error = undefined;
  return n.run.id;
}

const hash = (body: unknown) => createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 16);

/** The code lists. In demo mode a word of the samples is answered from the saved answers, so it works without a network. */
export async function lookUp(text: string, d: Pick<Draft, "kind" | "name" | "fields">, calls: ApiCall[]): Promise<CodeAnswer | undefined> {
  if (isDemoMode()) {
    const { codes } = savedAnswers();
    const get: Fetcher = async (p) => {
      if (!Object.hasOwn(codes, p)) throw new Error("not saved");
      return codes[p];
    };
    const saved = await codeFor(text, d, get);
    if (saved?.state !== "failed") return saved;
  }
  return codeFor(text, d, rxnav(calls));
}

export async function runNote(id: string, runId: string): Promise<void> {
  const n = await getNote(id);
  if (!n || n.run?.id !== runId) return;
  const demo = isDemoMode();
  const calls: ApiCall[] = [];
  let error: AppError | undefined;
  const ask: Ask = async (body, label) => {
    if (demo) {
      const { replies } = savedAnswers();
      const key = hash(body);
      if (!Object.hasOwn(replies, key)) throw new Error("The app has no Sully keys, and there is no saved answer for these words. Saved answers exist only for the samples as they are.");
      calls.push(savedM1Call(body, label, replies[key]));
      return replies[key];
    }
    try {
      const { text, call } = await askM1(body, label);
      calls.push(call);
      return text;
    } catch (err) {
      if (err instanceof SullyError) calls.push(...err.calls);
      error ??= toAppError(err);
      throw err;
    }
  };
  let out: (Omit<Reading, "items"> & { items: Coded[] }) | undefined;
  try {
    // In demo mode each item looks at the saved answers first. A live run always asks the public list.
    const saved = demo ? savedAnswers().codes : {};
    const live = rxnav(calls);
    out = await extract(n.text, ask, async (p) => (Object.hasOwn(saved, p) ? saved[p] : live(p)));
  } catch (err) {
    error ??= toAppError(err);
  }
  await updateNote(id, (now) => {
    if (now.run?.id !== runId) return; // stopped, or another run has started
    finish(now, out, error);
    now.calls.push(...calls);
  }).catch((err) => console.error("[run]", err)); // the note was deleted in the meantime
}

const said = (l: Item["label"]) => `"${LABEL_NAME[l].toLowerCase()}"`;
/**
 * Puts the answers into the note.
 *
 *   What a person decided, corrected or added stays, unless this reading says something about it that the person has not seen:
 *   then it is open and unsure, with the earlier choice beside it.
 *   What any reading pointed at, now or earlier, stays on the page: as an item, as a place to look at, or in the list without a place.
 */
export function finish(n: Note, out: (Omit<Reading, "items"> & { items: Coded[] }) | undefined, error?: AppError) {
  n.run = undefined;
  n.error = error;
  if (!out) {
    n.notChecked = [{ what: ALL, why: error?.message ?? "Something went wrong." }];
    return;
  }
  const unplaced: Unplaced[] = n.unplaced.map((x) => ({ ...x }));
  const noPlace = (words: string, why: string) => {
    if (!unplaced.some((x) => x.words === words && x.why === why)) unplaced.push({ id: randomUUID(), words, why });
  };
  // A part that failed now keeps the items that an earlier run found for it.
  const failed = (i: Item) => out.notChecked.some((c) => c.what.includes(i.kind === "medicine" ? "medicines and allergies" : i.kind === "allergy" ? "allergies" : i.kind === "lab" ? "labs" : "problems"));
  const covers = (k: Pick<Item, "kind" | "name" | "fields">, f: Pick<Item, "kind" | "name" | "fields">) => sameItem(k, f) || (k.kind === f.kind && overlap(k.name, f.name) && !f.fields.value);
  const decided = n.items.filter((i) => i.confirmed || i.removed || i.setBy || i.was || i.from === "person" || failed(i));
  const kept = decided.map((was): Item => {
    let k = was;
    const near = decided.filter((x) => x.kind === k.kind && overlap(x.name, k.name));
    const f = out.items.find((x) => sameItem(k, x)) ?? (near.length === 1 ? out.items.find((x) => x.kind === k.kind && overlap(x.name, k.name)) : undefined);
    const other = !f && !k.setBy ? out.items.find((x) => x.kind !== k.kind && overlap(x.name, k.name)) : undefined;
    // The last reading looked at this part of the note and did not find the item. What a person decided stays, and the page and the export say so.
    if (!f && !other) return failed(k) || k.missed ? k : { ...k, rev: k.rev + 1, missed: true };
    if (k.missed) k = { ...k, rev: k.rev + 1, missed: undefined };
    // The same answer as before is not new: the person saw it and decided. After a change of the words it is an answer about another text.
    if (f && (f.label === k.label || (f.label === k.m1 && !n.changed))) return { ...k, m1: f.label };
    const choice = k.confirmed ? `${k.confirmed.by} confirmed ${said(k.label)}` : k.removed ? `${k.removed.by} removed this as ${said(k.label)}` : k.was ? `${k.was.by} confirmed ${said(k.was.label)} before` : k.setBy ? `${k.setBy.by} set ${said(k.label)}` : `An earlier reading said ${said(k.label)}`;
    return {
      ...k, rev: k.rev + 1, label: "unsure", setBy: undefined, confirmed: undefined, removed: undefined, ...(f ? { m1: f.label } : {}),
      was: k.confirmed ? { ...k.confirmed, label: k.label } : k.was,
      again: `The newest reading says ${f ? said(f.label) : `that this is ${KIND_NAME[other!.kind].toLowerCase()}`}. ${choice}.`,
      why: undefined,
    };
  });
  let fresh = out.items.filter((f) => !kept.some((k) => covers(k, f))).map((f): Item => {
    const old = n.items.find((i) => !decided.includes(i) && sameItem(i, f));
    const item: Item = { id: randomUUID(), rev: 1, from: "m1", kind: f.kind, name: f.name, fields: f.fields, label: f.label, m1: f.label, ...(f.why ? { why: f.why } : {}), ...(f.check ? { check: f.check } : {}), ...(f.code ? { code: f.code } : {}) };
    // The answer about blood or urine was given for this text. It is not asked twice.
    if (old?.sample && f.kind === "lab" && sameSpan(old.fields.unit, f.fields.unit)) Object.assign(item, { sample: old.sample, code: labCode(n.text, item, old.sample.is) });
    // Two readings of the same words with two certain labels: neither of them is certain.
    if (old?.m1 && !n.changed && old.m1 !== "unsure" && f.label !== "unsure" && old.m1 !== f.label) Object.assign(item, { label: "unsure", why: `An earlier reading said ${said(old.m1)}, and the newest one says ${said(f.label)}.` });
    return item;
  });
  // Two readings of one note are not always the same. An item that an earlier one found never goes away without a word: it is unsure.
  const missing = n.items
    .filter((i) => !decided.includes(i) && ![...kept, ...fresh].some((x) => overlap(x.name, i.name) && (!i.fields.value || (x.fields.value && overlap(x.fields.value, i.fields.value)))))
    .map((i): Item => ({ ...i, rev: i.rev + 1, label: "unsure", again: undefined, why: "An earlier reading found this, and the newest one did not." }));
  fresh = fresh.filter((f) => !missing.some((m) => covers(m, f)));
  const before = n.items;
  n.items = [...kept, ...missing, ...fresh];
  sortItems(n);
  // A detail that one reading gave and that no item shows: a second strength, a value beside a decided item.
  const shown = (s: Span) => n.items.some((i) => overlap(i.name, s) || Object.values(i.fields).some((x) => overlap(x, s)));
  for (const i of [...before, ...out.items]) {
    for (const [f, w] of fieldsOf(n.text, i)) if (f !== "when" && f !== "way" && !shown(i.fields[f]!)) noPlace(`${itemWords(n.text, i)}, ${f}: ${w}`, `One reading gave this ${f} in line ${lineAt(n.lines, i.name)?.n ?? "?"}, and no item shows it.`);
    for (const [f, why] of Object.entries(i.check ?? {}) as [FieldName, string][]) if (why.startsWith("Sully gave") && !n.items.some((x) => x.check?.[f] === why)) noPlace(`${itemWords(n.text, i)}, ${f}`, why);
  }
  const maybe: Maybe[] = [];
  const look = (kind: Kind, name: Span, why?: string, id: string = randomUUID()) => {
    if (shown(name) || maybe.some((m) => overlap(m.name, name))) return;
    const old = n.maybe.find((m) => m.kind === kind && sameSpan(m.name, name));
    maybe.push({ id: old?.id ?? id, kind, name, ...(why ? { why } : {}), ...(old?.seen ? { seen: old.seen } : {}) });
  };
  for (const m of out.maybe) look(m.kind, m.name, m.why);
  // M1 named a wrong line. When its words stand somewhere else in the note, a person looks at that place.
  for (const l of out.lost) {
    const words = wordsAt(l.words, { from: 0, to: 1000 });
    const all = !l.part && l.kind && words.trim().length > 1 ? repeats(n.text, words).filter((s) => lineAt(n.lines, s)) : [];
    const free = all.find((s) => !shown(s) && !maybe.some((m) => overlap(m.name, s)));
    if (free) look(l.kind!, free, `Sully named line ${l.line ?? "?"} for these words, and they stand here.`);
    else if (!all.length) noPlace(words || "(no words)", l.why);
  }
  for (const m of n.maybe) look(m.kind, m.name, m.why, m.id);
  n.maybe = maybe.sort((a, b) => a.name.from - b.name.from);
  n.unplaced = unplaced;
  n.orders = out.orders;
  n.notChecked = out.notChecked.map((c) => (c.what === "medicines, the second look for names" ? { ...c, what: "medicines, in the second look for missed names" } : c));
  // All parts of the first reading failed: M1 has not read this note.
  if (out.notChecked.filter((c) => /^(medicines and allergies|labs and vitals|problems, symptoms and procedures)$/.test(c.what)).length < 3) {
    n.readAt = new Date().toISOString();
    n.unread = [];
  }
  // The export opens again only when every part of the changed note was read.
  if (!out.notChecked.length) n.changed = undefined;
}
