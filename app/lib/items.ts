/** What is true about one item, from what is stored. Used by the server and the browser, so both say the same. */
import { overlap, sameSpan, wordsAt } from "./place";
import { type CodeOption, FIELDS_OF, type FieldName, type Item, type Kind, type Label, type Line, type Maybe, type Note, type Span, type Unplaced } from "./types";

export const KIND_NAME: Record<Kind, string> = { medicine: "Medicine", problem: "Problem or symptom", lab: "Lab or vital", procedure: "Procedure", allergy: "Allergy" };
export const KIND_TAG: Record<Kind, string> = { medicine: "medicine", problem: "problem", lab: "lab", procedure: "procedure", allergy: "allergy" };
export const LABEL_NAME: Record<Label, string> = { present: "Present", denied: "Denied", family: "Family", past: "Past", planned: "Planned", stopped: "Stopped", unsure: "Unsure" };
export const LABEL_HELP: Record<Label, string> = {
  present: "The patient has it or takes it, or it was measured or done now",
  denied: "The note says that it is not there, not taken or not done",
  family: "It is about somebody else than the patient",
  past: "It is over, or it is an older result",
  planned: "It will be started, done or measured later",
  stopped: "It was stopped or is on hold",
  unsure: "The note itself is not sure",
};
export const FIELD_NAME: Record<FieldName, string> = { strength: "Strength", dose: "Dose", way: "How it is taken", value: "Value", unit: "Unit", when: "Date or time", reaction: "Reaction" };
export const UNSURE = "Unsure, please check";
export const NOT_CHECKED = "Not checked, a person must read it";
export const NO_CODE = "No code found";

export const hasCodes = (kind: Kind): boolean => kind === "medicine" || kind === "lab";
export const isOpen = (i: Item): boolean => !i.confirmed && !i.removed;
/** The label is not certain, and no person has set it. */
export const isUnsure = (i: Item): boolean => i.label === "unsure" && !i.setBy;
/** Does a person have to pick between codes? */
export const mustPick = (i: Item): boolean => hasCodes(i.kind) && (i.code?.state === "choose" || i.code?.state === "similar");

/** A medicine or an allergy that is not "present": taking a wrong one for certain does the most harm, so each one is looked at on its own. */
export const ownLook = (i: Item): boolean => (i.kind === "medicine" || i.kind === "allergy") && i.label !== "present" && !isUnsure(i) && !i.setBy;
/** The app can ask once for a block of neighbouring lab lines what was tested. */
export const asksSample = (i: Item): boolean => isOpen(i) && i.kind === "lab" && i.code?.ask === "sample";
/** Words for what was tested. They only make more questions, and never an answer. "blood pressure" is not one of them. */
const SPECIMEN = /(?<![\p{L}])(?:blood(?!\s+pressure)|serum|plasma|venous|arterial|capillary|[va]bg|urine|urinary|ur|ua|u\/a|csf|lp|spinal|lumbar|stool|fecal|faecal|pleural|ascit\p{L}*|peritoneal|pericardial|synovial|joint|drain|drainage|fluid|sputum|wound|abscess|pus|swab|aspirate|tap|\p{L}*centesis|saliva|sweat|gastric|bile|bal|marrow|cord|amniotic|dialysate|effluent|semen|tissue)(?![\p{L}])/iu;
/**
 * Lab items that ask what was tested, in blocks that one answer can cover. When in doubt there are more blocks and not fewer. A new one begins
 *   at a line that has words of its own before its first value ("Urine:", "Labs today"), and after a line with no such item
 *   at a word for a specimen, or a colon, between two values
 * and a value that a specimen stands behind ("Na 64 (urine)") is asked about alone: nobody can tell from the text if the word is for the values before it too.
 */
export function sampleBlocks(n: { text: string; items: Item[]; lines: Line[] }): Item[][] {
  const out: Item[][] = [];
  const asked = n.items.filter(asksSample).sort((a, b) => a.name.from - b.name.from || (a.fields.value?.from ?? 0) - (b.fields.value?.from ?? 0));
  const alone = (i: Item, line: Line) => {
    const next = Math.min(line.to, ...n.items.filter((o) => o.kind === "lab" && !o.removed && o.name.from >= i.name.to && o.name.from < line.to).map((o) => o.name.from));
    const behind = n.text.slice(i.name.to, next);
    const said = SPECIMEN.exec(behind);
    // Right before the next name the word belongs to that one ("Na 128, CSF: glucose 22").
    return !!said && (next === line.to || /[\p{L}\p{N},;.)\]]/u.test(behind.slice(said.index + said[0].length)));
  };
  asked.forEach((i, k) => {
    const line = lineAt(n.lines, i.name);
    const last = asked[k - 1];
    const before = last && lineAt(n.lines, last.name);
    const together =
      !!line && !!before && line.n - before.n <= 1 && !alone(i, line) && !alone(last, before) &&
      (line.n === before.n ? !n.text.slice(last.name.to, i.name.from).includes(":") : !/\p{L}/u.test(n.text.slice(line.from, i.name.from))) &&
      !SPECIMEN.test(n.text.slice(last.name.to, Math.max(last.name.to, i.name.from)));
    if (together) out[out.length - 1].push(i);
    else out.push([i]);
  });
  return out;
}

/** What a person has to look at before this item can be confirmed. Empty for an item that "Confirm all without a question" takes. */
export function questions(i: Item): string[] {
  const out: string[] = [];
  if (i.again) out.push("confirm again");
  if (ownLook(i)) out.push("not present");
  if (isUnsure(i)) out.push("label");
  if (Object.keys(i.check ?? {}).length) out.push("words");
  if (mustPick(i)) out.push("code");
  if (hasCodes(i.kind) && (!i.code || i.code.state === "failed")) out.push("no answer of the code list");
  return out;
}
/** The questions about one item that stay when a person has said what was tested. */
export const ownQuestions = (i: Item): string[] => (asksSample(i) ? questions(i).filter((q) => q !== "code") : questions(i));

export type Row = { id: string } & ({ is: "block"; items: Item[] } | { is: "item"; item: Item } | { is: "maybe"; place: Maybe } | { is: "loose"; entry: Unplaced });
type Asked = Pick<Note, "text" | "lines" | "items" | "maybe" | "unplaced">;
const GROUPS: [string, Kind[]][] = [["Medicines and allergies", ["medicine", "allergy"]], ["Labs and vitals", ["lab"]], ["Problems and symptoms", ["problem"]], ["Procedures", ["procedure"]]];
/** Everything that a person has to answer in this note, medicines and allergies first. Nothing is left out: what has no kind is the last group. */
export function questionGroups(n: Asked): { name: string; rows: Row[] }[] {
  const items = n.items.filter((i) => isOpen(i) && ownQuestions(i).length);
  const at = (r: Row) => (r.is === "block" ? r.items[0].name.from : r.is === "item" ? r.item.name.from : r.is === "maybe" ? r.place.name.from : 0);
  const groups = GROUPS.map(([name, kinds]) => ({
    name,
    rows: [
      ...(kinds.includes("lab") ? sampleBlocks(n).map((b): Row => ({ is: "block", id: `block-${b[0].id}`, items: b })) : []),
      ...items.filter((i) => kinds.includes(i.kind)).map((item): Row => ({ is: "item", id: `item-${item.id}`, item })),
      ...n.maybe.filter((m) => !m.seen && kinds.includes(m.kind)).map((place): Row => ({ is: "maybe", id: `place-${place.id}`, place })),
    ].sort((a, b) => at(a) - at(b)),
  }));
  groups.push({ name: "Words without a place in the note", rows: n.unplaced.filter((x) => !x.seen).map((entry): Row => ({ is: "loose", id: `place-${entry.id}`, entry })) });
  return groups.filter((g) => g.rows.length);
}
/** How many questions are answered, of all that this note has had so far. An answer can open a new question, and then the second number grows. */
export function progress(n: Asked): { answered: number; all: number } {
  const open = questionGroups(n).reduce((k, g) => k + g.rows.length, 0);
  const blocks = new Set(n.items.filter((i) => i.sample).map((i) => `${i.sample!.at} ${i.sample!.byId}`)).size;
  const answered = blocks + n.items.filter((i) => i.asked && (!isOpen(i) || !ownQuestions(i).length)).length + [...n.maybe, ...n.unplaced].filter((x) => x.seen).length;
  return { answered, all: answered + open };
}
export const suggestedCode = (i: Item): CodeOption | null => (i.code?.state === "one" ? (i.code.options.find((o) => o.code === i.code!.suggested) ?? null) : null);

export const lineAt = (lines: Line[], at: Span): Line | undefined => lines.find((l) => at.from >= l.from && at.to <= l.to);
export const itemWords = (text: string, i: Pick<Item, "name">): string => wordsAt(text, i.name);
export const fieldsOf = (text: string, i: Pick<Item, "kind" | "fields">): [FieldName, string][] => FIELDS_OF[i.kind].flatMap((f) => (i.fields[f] ? [[f, wordsAt(text, i.fields[f]!)] as [FieldName, string]] : []));

/** The same thing twice: the same kind on the same words, and the same value. */
export const sameItem = (a: Pick<Item, "kind" | "name" | "fields">, b: Pick<Item, "kind" | "name" | "fields">): boolean => a.kind === b.kind && overlap(a.name, b.name) && sameSpan(a.fields.value, b.fields.value);
