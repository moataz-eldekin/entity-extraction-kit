/**
 * One note, from text to items with codes: M1 reads it twice (lib/read.ts), plain code adds the codes (lib/codes.ts), and then compares
 * what the note says about one medicine at different places, also under two names.
 */
import { type Fetcher, ingredients, loinc, rxnorm } from "./codes";
import { wordsAt } from "./place";
import { type Ask, crossCheck, type Reading, readNote } from "./read";
import type { CodeAnswer, Found, Sample, Span } from "./types";

export type Coded = Found & { code?: CodeAnswer };

/** The code of one item. Problems, procedures and allergies get none: ICD-10, CPT and SNOMED are not part of this kit. */
export async function codeFor(text: string, f: Pick<Found, "kind" | "name" | "fields">, get: Fetcher, sample?: Sample): Promise<CodeAnswer | undefined> {
  const w = (s: Span | undefined) => (s ? wordsAt(text, s) : "");
  if (f.kind === "medicine") return rxnorm(w(f.name), w(f.fields.strength) || w(f.fields.dose), get);
  return f.kind === "lab" ? labCode(text, f, sample) : undefined;
}
export const labCode = (text: string, f: Pick<Found, "name" | "fields">, sample?: Sample): CodeAnswer =>
  loinc(wordsAt(text, f.name), f.fields.unit ? wordsAt(text, f.fields.unit) : "", !!f.fields.value, text.slice(Math.max(0, f.name.from - 20), f.name.from), sample);

export async function extract(text: string, ask: Ask, get: Fetcher): Promise<Omit<Reading, "items"> & { items: Coded[] }> {
  const reading = await readNote(text, ask);
  const items = await Promise.all(reading.items.map(async (f): Promise<Coded> => {
    const code = await codeFor(text, f, get);
    return code ? { ...f, code } : f;
  }));
  const parts = new Map<string, string>();
  await Promise.all(items.map(async (f) => {
    const first = f.kind === "medicine" && f.code && f.code.state !== "similar" ? f.code.options[0] : undefined;
    if (first) parts.set(f.id, (await ingredients(first.code, get)).join("+"));
  }));
  const same = (a: Found, b: Found) => !!parts.get(a.id) && parts.get(a.id) === parts.get(b.id);
  return { ...reading, items: crossCheck(text, items, same) as Coded[] };
}
