/** The export: confirmed items only. Items that nobody confirmed are counted and never listed. */
import { createHash } from "node:crypto";
import { badForm } from "./http";
import { fieldsOf, isOpen, lineAt } from "./items";
import type { FieldName, Item, Note } from "./types";

const POSITIONS = "from and to count characters of the note text from 0 (UTF-16 units, as in JavaScript). to is not included.";

function row(n: Note, i: Item) {
  const c = i.confirmed!;
  const words = Object.fromEntries(fieldsOf(n.text, i)) as Partial<Record<FieldName, string>>;
  return {
    quote: n.text.slice(i.name.from, i.name.to),
    kind: i.kind,
    label: i.label,
    line: lineAt(n.lines, i.name)?.n ?? null,
    from: i.name.from,
    to: i.name.to,
    details: Object.fromEntries(Object.entries(i.fields).filter(([f]) => Object.hasOwn(words, f)).map(([f, s]) => [f, { quote: n.text.slice(s!.from, s!.to), from: s!.from, to: s!.to }])),
    code: c.code?.code ?? null,
    codeName: c.code?.name ?? null,
    codeSystem: c.code?.system ?? null,
    codeListVersion: c.code?.version ?? null,
    foundBy: i.from === "m1" ? "Sully M1" : "a person",
    confirmedBy: c.by,
    confirmedAt: c.at,
    notFoundInLastReading: Boolean(i.missed),
  };
}
export function exportJson(n: Note) {
  const confirmed = n.items.filter((i) => i.confirmed && !i.removed);
  // A changed note that M1 has not read again exports nothing, also when a person has confirmed its items again.
  const items = n.changed ? [] : confirmed;
  return {
    note: { id: n.id, title: n.title, textVersion: n.textRev, textSha256: createHash("sha256").update(n.text).digest("hex"), characters: n.text.length },
    changedAndNotReadAgain: Boolean(n.changed),
    counts: { confirmed: items.length, heldBack: confirmed.length - items.length, notConfirmed: n.items.filter(isOpen).length, removed: n.items.filter((i) => i.removed).length, otherPlacesNotLookedAt: [...n.maybe, ...n.unplaced].filter((x) => !x.seen).length, notFoundInLastReading: items.filter((i) => i.missed).length },
    notCheckedByM1: [...n.notChecked.map((c) => c.what), ...(n.unread.length ? [`changed lines ${n.unread.join(", ")}`] : [])],
    positions: POSITIONS,
    items: items.map((i) => row(n, i)),
  };
}

const COLUMNS = ["quote", "kind", "label", "line", "from", "to", "strength", "dose", "way", "value", "unit", "when", "reaction", "code", "code_name", "code_system", "code_list_version", "found_by", "confirmed_by", "confirmed_at", "note_id", "note_text_version", "not_confirmed_in_note", "not_found_in_last_reading"];
/** A cell that starts with = + - @ or a tab could run as a formula in a spreadsheet, so it gets a ' in front. A plain negative number ("-2", "-2.5") cannot, and stays as it is. */
const cell = (v: unknown): string => {
  const s = v === null || v === undefined ? "" : String(v);
  const safe = /^[=+\-@\t\r\n]/.test(s) && !/^-\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
export function exportCsv(n: Note): string {
  const j = exportJson(n);
  if (n.changed) throw badForm("The note was changed after M1 read it. The export is empty until M1 has read the changed note.", 409);
  if (!j.items.length) throw badForm(`No item is confirmed yet, so there is nothing for a CSV file. ${j.counts.notConfirmed} items are open.`, 409);
  const lines = j.items.map((i) => {
    const d = (f: FieldName) => i.details[f]?.quote ?? "";
    return [i.quote, i.kind, i.label, i.line, i.from, i.to, d("strength"), d("dose"), d("way"), d("value"), d("unit"), d("when"), d("reaction"), i.code, i.codeName, i.codeSystem, i.codeListVersion, i.foundBy, i.confirmedBy, i.confirmedAt, n.id, n.textRev, j.counts.notConfirmed, i.notFoundInLastReading].map(cell).join(",");
  });
  return `${[COLUMNS.join(","), ...lines].join("\r\n")}\r\n`;
}
