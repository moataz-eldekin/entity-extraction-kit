/** What is true about one item, from what is stored. Used by the server and the browser, so both say the same. */
import { overlap, sameSpan, wordsAt } from "./place";
import { type CodeOption, FIELDS_OF, type FieldName, type Item, type Kind, type Label, type Line, type Span } from "./types";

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
/** Lab items that ask what was tested, in blocks of lines that follow each other. */
export function sampleBlocks(n: { items: Item[]; lines: Line[] }): Item[][] {
  const out: { last: number; items: Item[] }[] = [];
  for (const i of n.items.filter(asksSample).sort((a, b) => a.name.from - b.name.from)) {
    const line = lineAt(n.lines, i.name)?.n ?? 0;
    const block = out[out.length - 1];
    if (block && line - block.last <= 1) {
      block.items.push(i);
      block.last = line;
    } else out.push({ last: line, items: [i] });
  }
  return out.map((b) => b.items);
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
export const suggestedCode = (i: Item): CodeOption | null => (i.code?.state === "one" ? (i.code.options.find((o) => o.code === i.code!.suggested) ?? null) : null);

export const lineAt = (lines: Line[], at: Span): Line | undefined => lines.find((l) => at.from >= l.from && at.to <= l.to);
export const itemWords = (text: string, i: Pick<Item, "name">): string => wordsAt(text, i.name);
export const fieldsOf = (text: string, i: Pick<Item, "kind" | "fields">): [FieldName, string][] => FIELDS_OF[i.kind].flatMap((f) => (i.fields[f] ? [[f, wordsAt(text, i.fields[f]!)] as [FieldName, string]] : []));

/** The same thing twice: the same kind on the same words, and the same value. */
export const sameItem = (a: Pick<Item, "kind" | "name" | "fields">, b: Pick<Item, "kind" | "name" | "fields">): boolean => a.kind === b.kind && overlap(a.name, b.name) && sameSpan(a.fields.value, b.fields.value);
