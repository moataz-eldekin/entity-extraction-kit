/**
 * One run: Sully M1 reads the note (lib/read.ts), plain code adds the codes (lib/codes.ts), and the answers go into the note.
 * A person starts a run. It never starts again on its own.
 */
import { createHash, randomUUID } from "node:crypto";
import { type Fetcher, rxnav } from "./codes";
import { isDemoMode, RUN_TIMEOUT_MS } from "./config";
import { refuse, sortItems } from "./decide";
import { toAppError } from "./errors";
import { codeFor, type Coded, extract } from "./extract";
import { lineAt, sameItem } from "./items";
import { overlap, repeats } from "./place";
import type { Ask, Reading } from "./read";
import { savedAnswers } from "./samples";
import { getNote, updateNote } from "./store";
import { askM1, savedM1Call, SullyError } from "./sully";
import type { ApiCall, AppError, CodeAnswer, Item, Note, NoteView, Span, User } from "./types";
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

/** Puts the answers into the note. What a person decided, corrected or added stays as it is. */
export function finish(n: Note, out: (Omit<Reading, "items"> & { items: Coded[] }) | undefined, error?: AppError) {
  n.run = undefined;
  n.error = error;
  if (!out) {
    n.notChecked = [{ what: ALL, why: error?.message ?? "Something went wrong." }];
    return;
  }
  // A part that failed now keeps the items that an earlier run found for it.
  const failed = (i: Item) => out.notChecked.some((c) => c.what.includes(i.kind === "medicine" ? "medicines and allergies" : i.kind === "allergy" ? "allergies" : i.kind === "lab" ? "labs" : "problems"));
  const kept = n.items.filter((i) => i.confirmed || i.removed || i.setBy || i.from === "person" || failed(i));
  const fresh = out.items.filter((f) => !kept.some((k) => sameItem(k, f) || (k.kind === f.kind && overlap(k.name, f.name) && !f.fields.value))).map(
    (f): Item => ({ id: randomUUID(), rev: 1, from: "m1", kind: f.kind, name: f.name, fields: f.fields, label: f.label, ...(f.why ? { why: f.why } : {}), ...(f.check ? { check: f.check } : {}), ...(f.code ? { code: f.code } : {}) }),
  );
  // Two readings of one note are not always the same. An item that an earlier one found never goes away without a word: it is unsure.
  const missing = n.items
    .filter((i) => !kept.includes(i) && ![...kept, ...fresh].some((x) => overlap(x.name, i.name)))
    .map((i): Item => ({ ...i, rev: i.rev + 1, label: "unsure", why: "An earlier reading found this, and the newest one did not." }));
  n.items = [...kept, ...missing, ...fresh];
  sortItems(n);
  const used = (s: Span) => n.items.some((i) => overlap(i.name, s));
  n.maybe = out.maybe.filter((m) => !used(m.name)).map(({ kind, name }) => ({ kind, name }));
  // M1 named a wrong line. When its words stand somewhere else in the note, a person looks at that place.
  let lost = 0;
  for (const l of out.lost) {
    const all = l.kind && l.words.trim().length > 1 ? repeats(n.text, l.words).filter((s) => lineAt(n.lines, s)) : [];
    const name = all.find((s) => !used(s) && !n.maybe.some((m) => overlap(m.name, s)));
    if (name) n.maybe.push({ kind: l.kind!, name });
    else if (!all.length) lost++;
  }
  n.maybe.sort((a, b) => a.name.from - b.name.from);
  n.orders = out.orders;
  n.lost = lost;
  n.notChecked = out.notChecked.map((c) => (c.what === "medicines, the second look for names" ? { ...c, what: "medicines, in the second look for missed names" } : c));
  // All parts of the first reading failed: M1 has not read this note.
  if (out.notChecked.filter((c) => /^(medicines and allergies|labs and vitals|problems, symptoms and procedures)$/.test(c.what)).length < 3) {
    n.readAt = new Date().toISOString();
    n.unread = [];
  }
}
