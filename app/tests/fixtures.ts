import { linesFromText } from "../lib/lines";
import type { Item, Kind, Label, Note, User } from "../lib/types";

export const moreau: User = { id: "u1", role: "reviewer", email: "a@example.com", name: "Ines Moreau", createdAt: "" };
export const bell: User = { id: "u2", role: "reviewer", email: "b@example.com", name: "Tariq Bell", createdAt: "" };
export const TEXT = "Takes metformin 500 mg BID.\nNo chest pain.\nA1c 7.9 % today.\nMother had breast cancer.\nMaybe asthma.";

let k = 0;
export function item(text: string, words: string, kind: Kind, label: Label, over: Partial<Item> = {}): Item {
  const from = text.indexOf(words);
  if (from < 0) throw new Error(words);
  return { id: `i${++k}`, rev: 1, from: "m1", kind, name: { from, to: from + words.length }, fields: {}, label, ...over };
}
export function makeNote(over: Partial<Note> = {}): Note {
  const text = over.text ?? TEXT;
  const at = (w: string) => ({ from: text.indexOf(w), to: text.indexOf(w) + w.length });
  const met = { system: "http://www.nlm.nih.gov/research/umls/rxnorm", code: "6809", name: "metformin", version: "RxNorm 1" };
  return {
    id: "n1", createdAt: "2026-01-01T00:00:00Z", updatedAt: "", version: 1, demo: false, title: "T", sourceName: "Pasted text", createdBy: { id: "u1", name: "Ines Moreau" }, text, textRev: 1, lines: linesFromText(text),
    items: text === TEXT ? [
      item(text, "metformin", "medicine", "present", { id: "met", fields: { strength: at("500 mg"), way: at("BID") }, code: { state: "one", options: [met], suggested: "6809" } }),
      item(text, "chest pain", "problem", "denied", { id: "pain" }),
      item(text, "A1c", "lab", "present", { id: "a1c", fields: { value: at("7.9"), unit: at("%") }, code: { state: "choose", options: [{ system: "http://loinc.org", code: "4548-4", name: "A1c", version: "LOINC 2" }, { system: "http://loinc.org", code: "17856-6", name: "A1c by HPLC", version: "LOINC 2" }] } }),
      item(text, "breast cancer", "problem", "family", { id: "cancer" }),
      item(text, "asthma", "problem", "unsure", { id: "asthma", why: "The note itself is not sure." }),
    ] : [],
    maybe: [], orders: [], unplaced: [], notChecked: [], unread: [], readAt: "2026-01-01T00:00:00Z", log: [], calls: [], ...over,
  };
}
