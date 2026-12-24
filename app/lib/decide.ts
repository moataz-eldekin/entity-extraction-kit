/**
 * Every change that a person can make to a note. Each function checks and changes the note as it is at that moment, inside the lock
 * of the store. It throws a Refusal when the change is not allowed, and then nothing is written.
 *
 * A decision names what the person saw: the version of the words of the note, and the version of the item. When one of them has
 * changed since then, the decision is refused, so two people never overwrite each other without knowing it.
 */
import { randomUUID } from "node:crypto";
import { MAX_NOTE } from "./config";
import { badForm, Refusal } from "./http";
import { FIELD_NAME, hasCodes, isOpen, isUnsure, itemWords, KIND_NAME, LABEL_NAME, lineAt, questions, sameItem, suggestedCode } from "./items";
import { cleanText, linesFromText } from "./lines";
import { distance, overlap, places, repeats, sameSpan, wordsAt } from "./place";
import { remap } from "./remap";
import { type By, type CodeAnswer, type CodeOption, type FieldName, FIELDS_OF, type Item, type Kind, KINDS, type Label, LABELS, type Line, type Note, type Span, type User } from "./types";

type Body = Record<string, unknown>;
export const refuse = (title: string, message: string, status = 409) => new Refusal(status, { title, message });
const by = (u: User): By => ({ by: u.name, byId: u.id, at: new Date().toISOString() });
export const log = (n: Note, u: User, what: string) => void n.log.push({ ...by(u), what });
const quote = (n: Note, i: Pick<Item, "name">) => `"${itemWords(n.text, i)}" (line ${lineAt(n.lines, i.name)?.n ?? "?"})`;

const kindOf = (raw: unknown): Kind => {
  const k = KINDS.find((x) => x === raw);
  if (!k) throw badForm("Choose what it is.");
  return k;
};
const labelOf = (raw: unknown): Label => {
  const l = LABELS.find((x) => x === raw);
  if (!l) throw badForm("Choose a label.");
  return l;
};

export function sameText(n: Note, body: Body) {
  if (body.textRev !== n.textRev) throw refuse("The note has changed", "Somebody changed the words of this note after you opened it. The page now shows the newest note. Look again before you decide.");
}
function seen(n: Note, id: string, body: Body): Item {
  sameText(n, body);
  const item = n.items.find((i) => i.id === id);
  if (!item) throw refuse("This item is gone", "Somebody changed this note after you opened it. The page now shows the newest list.");
  if (item.rev !== body.rev) throw refuse("Somebody changed this item", `${item.confirmed?.by ?? item.removed?.by ?? item.setBy?.by ?? "Somebody"} changed it after you opened it. The page now shows the newest one. Look again before you decide.`);
  return item;
}
const change = (i: Item, next: Partial<Item>) => void Object.assign(i, next, { rev: i.rev + 1 });

// ---------- Confirm, take back, remove, put back ----------

/** `code` is the code that the person picked, or "none". The page always sends it, so nothing is chosen that was not on the screen. */
function pickedCode(i: Item, raw: unknown): CodeOption | null {
  if (!hasCodes(i.kind)) return null;
  if (raw === "none") return null;
  const option = i.code?.options.find((o) => o.code === raw);
  if (!option) throw badForm(i.code?.options.length ? "Pick a code from the list, or \"No code\"." : "Say that this item has no code.");
  return option;
}
export function confirm(n: Note, id: string, body: Body, u: User) {
  const i = seen(n, id, body);
  if (!isOpen(i)) throw refuse("Already decided", "This item is already confirmed or removed.");
  let label = i.label;
  if (isUnsure(i)) {
    if (body.label === undefined || body.label === "") throw badForm("This label is unsure. Read the line and choose the label.");
    label = labelOf(body.label);
  } else if (body.label !== undefined && body.label !== label) throw badForm("Use \"Correct\" to change the label.");
  const code = pickedCode(i, body.code);
  const me = by(u);
  change(i, { label, ...(isUnsure(i) ? { setBy: me } : {}), confirmed: { ...me, code } });
  log(n, u, `Confirmed ${quote(n, i)} as ${LABEL_NAME[label].toLowerCase()}${hasCodes(i.kind) ? `, ${code ? `code ${code.code}` : "no code"}` : ""}`);
}
/** Only items with no open question. Unsure items are refused, also when somebody sends them on purpose. */
export function confirmAll(n: Note, body: Body, u: User) {
  sameText(n, body);
  const list = Array.isArray(body.items) ? (body.items as unknown[]).map((x) => (x && typeof x === "object" ? x : {}) as Body) : [];
  if (!list.length) throw badForm("There is nothing to confirm.");
  const items = [...new Map(list.map((x) => [String(x.id), x])).values()].map((x) => seen(n, String(x.id), { ...x, textRev: body.textRev }));
  for (const i of items) if (!isOpen(i) || questions(i).length) throw refuse("Not all of these can be confirmed together", `${quote(n, i)} has an open question or is already decided. Confirm it on its own.`);
  const me = by(u);
  for (const i of items) change(i, { confirmed: { ...me, code: suggestedCode(i) } });
  log(n, u, `Confirmed ${items.length} items with no open question together`);
}
export function takeBack(n: Note, id: string, body: Body, u: User) {
  const i = seen(n, id, body);
  if (!i.confirmed && !i.removed) throw refuse("Nothing to take back", "This item is still open.");
  log(n, u, `${i.confirmed ? "Took back the confirmation of" : "Put back"} ${quote(n, i)}`);
  change(i, { confirmed: undefined, removed: undefined });
}
export function remove(n: Note, id: string, body: Body, u: User) {
  const i = seen(n, id, body);
  if (!isOpen(i)) throw refuse("Already decided", "This item is already confirmed or removed. Take that back first.");
  change(i, { removed: by(u) });
  log(n, u, `Removed ${quote(n, i)}`);
}

// ---------- Correct and add ----------

export type Draft = Pick<Item, "kind" | "name" | "fields" | "label">;
/** The words that a person typed or selected, as places in the note. They must stand in the line, character for character. */
export function readDraft(n: Pick<Note, "text" | "lines">, body: Body, was?: Item): Draft {
  const kind = kindOf(body.kind);
  const label = labelOf(body.label);
  const words = typeof body.words === "string" ? body.words.trim() : "";
  if (!words) throw badForm("The words are empty.");
  const at = body.at && typeof body.at === "object" ? (body.at as Body) : undefined;
  let line: Line | undefined;
  let name: Span | undefined;
  if (at) {
    const s = { from: Number(at.from), to: Number(at.to) };
    line = Number.isInteger(s.from) && Number.isInteger(s.to) && s.from < s.to ? lineAt(n.lines, s) : undefined;
    if (!line) throw badForm("Select words inside one line.");
    if (wordsAt(n.text, s) !== words.replace(/\s+/g, " ")) throw refuse("The note has changed", "The selected words do not stand there any more. Select them again.");
    if (!places(n.text, line, words).some((p) => p.from === s.from && p.to === s.to)) throw badForm("Select whole words.");
    name = s;
  } else {
    line = n.lines.find((l) => l.n === Number(body.line));
    if (!line) throw badForm("Enter the number of a line of this note.");
    const all = places(n.text, line, words);
    if (!all.length) throw badForm(`"${words.slice(0, 60)}" does not stand in line ${line.n} as whole words. Copy the words exactly as they are.`);
    name = was && lineAt(n.lines, was.name)?.n === line.n ? [...all].sort((a, b) => Math.abs(a.from - was.name.from) - Math.abs(b.from - was.name.from))[0] : all[0];
  }
  const raw = body.fields && typeof body.fields === "object" && !Array.isArray(body.fields) ? (body.fields as Body) : {};
  const fields: Draft["fields"] = {};
  for (const f of FIELDS_OF[kind]) {
    const w = Object.hasOwn(raw, f) && typeof raw[f] === "string" ? (raw[f] as string).trim() : "";
    if (!w) continue;
    const old = was?.fields[f];
    const found = places(n.text, line, w).filter((s) => !overlap(s, name!)).sort((a, b) => distance(name!, a) - distance(name!, b));
    if (!found.length) throw badForm(`${FIELD_NAME[f]}: "${w.slice(0, 60)}" does not stand in line ${line.n} beside the name. Copy the words exactly as they are, or leave it empty.`);
    fields[f] = (old && found.find((s) => s.from === old.from && s.to === old.to)) || found[0];
  }
  return { kind, name, fields, label };
}
const notTwice = (n: Note, d: Draft, but?: Item) => {
  const twin = n.items.find((i) => i !== but && !i.removed && sameItem(i, d));
  if (twin) throw refuse("This item is already in the list", `${KIND_NAME[twin.kind]} ${quote(n, twin)} is there already. Correct that one.`);
};
/** Which code answer this item needs: the same words with the same strength or unit give the same one. */
export const codeKey = (n: Pick<Note, "text">, d: Pick<Draft, "kind" | "name" | "fields">): string => JSON.stringify([d.kind, d.name, ...(["strength", "dose", "unit"] as const).map((f) => d.fields[f] && wordsAt(n.text, d.fields[f]!)), Boolean(d.fields.value)]);

export function correct(n: Note, id: string, body: Body, code: CodeAnswer | undefined, u: User) {
  const i = seen(n, id, body);
  if (!isOpen(i)) throw refuse("Already decided", "This item is already confirmed or removed. Take that back first.");
  const d = readDraft(n, body, i);
  notTwice(n, d, i);
  const was = quote(n, i);
  change(i, { ...d, setBy: by(u), why: undefined, check: undefined, code: hasCodes(d.kind) ? code : undefined });
  log(n, u, `Corrected ${was} to ${KIND_NAME[d.kind].toLowerCase()} ${quote(n, i)}, ${LABEL_NAME[d.label].toLowerCase()}`);
}
export function add(n: Note, body: Body, code: CodeAnswer | undefined, u: User) {
  sameText(n, body);
  const key = typeof body.key === "string" && /^[\w-]{1,60}$/.test(body.key) ? body.key : "";
  if (key && n.items.some((i) => i.id === key)) return; // the same form again, after its answer got lost
  const d = readDraft(n, body);
  notTwice(n, d);
  const item: Item = { id: key || randomUUID(), rev: 1, from: "person", ...d, setBy: by(u), ...(hasCodes(d.kind) ? { code } : {}) };
  n.items.push(item);
  n.maybe = n.maybe.filter((m) => !overlap(m.name, d.name));
  sortItems(n);
  log(n, u, `Added ${KIND_NAME[d.kind].toLowerCase()} ${quote(n, item)}, ${LABEL_NAME[d.label].toLowerCase()}`);
}
export function newCode(n: Note, id: string, body: Body, code: CodeAnswer | undefined) {
  const i = seen(n, id, body);
  if (!isOpen(i)) throw refuse("Already decided", "This item is already confirmed or removed.");
  change(i, { code });
}
export const sortItems = (n: Pick<Note, "items">) => n.items.sort((a, b) => a.name.from - b.name.from || (a.fields.value?.from ?? 0) - (b.fields.value?.from ?? 0));

// ---------- A changed note ----------

/** The nearest line above that ends with a colon. "Stopped:" above a list says what the list means. */
const headingOf = (text: string, lines: Line[], line: Line): string => {
  const l = lines.findLast((x) => x.n < line.n && text[x.to - 1] === ":");
  return l ? wordsAt(text, l) : "";
};

/**
 * New words for the note. What happens to an item:
 *   its own words changed                    it leaves the list, confirmed or not. The log names it
 *   its line changed around it, or the       it stays with its words, its confirmation is gone and its label is unsure:
 *   the heading above it changed, or the
 *   changed words name it somewhere else     "takes" can be "does not take" now, and nobody has read that yet
 *   everything else                          nothing, only its place moves
 */
export function changeText(n: Note, body: Body, u: User) {
  sameText(n, body);
  if (n.run) throw refuse("Still working", "M1 is reading this note. Wait until it is done.");
  const raw = typeof body.text === "string" ? body.text : "";
  const text = cleanText(raw);
  if (!text) throw badForm("The note is empty.");
  if (text.length > MAX_NOTE) throw badForm(`The note can be at most ${MAX_NOTE} characters. It has ${text.length}.`);
  if (text === n.text) return;
  const map = remap(n.text, text);
  const lines = linesFromText(text);
  // A line is the same only when a whole line of the old note stands there now. Everything else counts as changed.
  const stayed = n.lines.map((l) => map.move({ from: l.from, to: l.to }));
  const touched = new Set(lines.filter((l) => !stayed.some((s) => sameSpan(s, l))).map((l) => l.n));
  const gone: string[] = [];
  const back: string[] = [];
  const items: Item[] = [];
  for (const i of n.items) {
    const name = map.move(i.name);
    const fields: Item["fields"] = {};
    let whole = Boolean(name);
    for (const [f, s] of Object.entries(i.fields) as [FieldName, Span][]) {
      const at = map.move(s);
      if (at) fields[f] = at;
      else whole = false;
    }
    const line = name && lineAt(lines, name);
    const was = lineAt(n.lines, i.name);
    if (!whole || !name || !line || Object.values(fields).some((s) => s!.from < line.from || s!.to > line.to)) {
      if (!i.removed) gone.push(quote(n, i));
      continue;
    }
    const words = itemWords(n.text, i);
    const named = words.length > 1 && repeats(map.words, words).length > 0;
    const inLine = touched.has(line.n);
    const heading = !was || headingOf(n.text, n.lines, was) !== headingOf(text, lines, line);
    if (!i.removed && (inLine || heading || named)) {
      if (i.confirmed) back.push(quote(n, i));
      items.push({ ...i, name, fields, rev: i.rev + 1, confirmed: undefined, setBy: undefined, label: "unsure", why: inLine ? "The line around these words was changed. Read it again." : heading ? "The heading above these words was changed. Read it again." : "A changed line names this too. Read both." });
    } else items.push({ ...i, name, fields });
  }
  // Lines that M1 has not read: every line with a changed character, and older ones that are still there.
  const unread = new Set(touched);
  for (const old of n.lines.filter((l) => n.unread.includes(l.n))) {
    const at = map.move({ from: old.from, to: old.to });
    const l = at && lineAt(lines, at);
    if (l) unread.add(l.n);
  }
  Object.assign(n, {
    text,
    lines,
    items,
    textRev: n.textRev + 1,
    unread: [...unread].sort((a, b) => a - b),
    maybe: n.maybe.flatMap((m) => {
      const name = map.move(m.name);
      return name && lineAt(lines, name) ? [{ ...m, name }] : [];
    }),
    orders: n.orders.flatMap((o) => {
      const l = n.lines.find((x) => x.n === o);
      const at = l && map.move({ from: l.from, to: l.to });
      return at ? lines.filter((x) => overlap(x, at)).map((x) => x.n) : [];
    }),
  });
  log(n, u, `Changed the words of the note.${back.length ? ` Confirmation taken away: ${back.join(", ")}.` : ""}${gone.length ? ` Not in the list any more, because their words changed: ${gone.join(", ")}.` : ""}`);
}
