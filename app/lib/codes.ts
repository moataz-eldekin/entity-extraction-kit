/**
 * Codes from public lists. Plain code only: Sully M1 never writes, sees or chooses a code.
 *
 *   medicines         RxNorm, looked up by name at the free RxNav service of the U.S. National Library of Medicine (no key)
 *   labs and vitals   LOINC, from config/loinc.json. Every code in it was looked up in the public list (scripts/make-loinc.ts)
 *
 *   one       the list has the written words themselves as a name, and there is only one such code
 *   choose    the words fit more than one code, or the list has them only as another name for something. A person picks
 *   similar   the words are not in the list. These names look like them. They are never chosen for the reader
 *   none      no code found
 *   failed    the list could not be reached. That is not the same as "no code"
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { LOINC_FILE } from "./config";
import type { ApiCall, CodeAnswer, CodeOption } from "./types";

export const RXNORM = "http://www.nlm.nih.gov/research/umls/rxnorm";
export const LOINC = "http://loinc.org";
const RXNAV = "https://rxnav.nlm.nih.gov/REST";
const TIMEOUT_MS = 8_000;

/** Reads one address of a public list as JSON. The eval script, the tests and the demo mode give their own, with saved answers. */
export type Fetcher = (path: string) => Promise<unknown>;

/** Letters and digits, with one space for everything else: "Lisinopril-HCTZ" and "lisinopril / hctz" are the same words. */
const plain = (s: string) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}%]+/gu, " ").trim();
const NONE: CodeAnswer = { state: "none", options: [] };

// ---------- RxNorm ----------

type Props = { properties?: { rxcui?: string; name?: string; tty?: string; suppress?: string } };
/** Term types that name a medicine: ingredients, brand names, and products. */
const NAMES = ["IN", "PIN", "MIN", "BN", "SCD", "SBD", "GPCK", "BPCK", "SCDC", "SCDF", "SBDF", "SCDG", "SBDG"];
const UNIT: Record<string, [string, number]> = { mg: ["MG", 1], mcg: ["MG", 0.001], "µg": ["MG", 0.001], ug: ["MG", 0.001], g: ["MG", 1000], gm: ["MG", 1000], unit: ["UNT", 1], units: ["UNT", 1], u: ["UNT", 1], meq: ["MEQ", 1] };

export async function rxnorm(words: string, strength: string, get: Fetcher): Promise<CodeAnswer> {
  if (!plain(words)) return NONE;
  try {
    const q = encodeURIComponent(words.trim().toLowerCase());
    const version = ((await get("/version.json")) as { version?: string }).version;
    if (!version) throw new Error("no version");
    const option = async (id: string): Promise<CodeOption | null> => {
      const p = ((await get(`/rxcui/${id}/properties.json`)) as Props).properties;
      return p?.name && p.suppress === "N" && NAMES.includes(p.tty ?? "") ? { system: RXNORM, code: id, name: p.name, version: `RxNorm ${version}` } : null;
    };
    const ids = ((await get(`/rxcui.json?name=${q}&search=2`)) as { idGroup?: { rxnormId?: string[] } }).idGroup?.rxnormId ?? [];
    const exact = (await Promise.all(ids.slice(0, 10).map(option))).filter((o) => o !== null);
    if (exact.length) {
      const same = exact.length === 1 && plain(exact[0].name) === plain(words);
      // "doxy" is a brand name in RxNorm, and also how people shorten doxycycline. The brand alone is then no safe suggestion.
      const full = same ? await fullName(exact[0], get) : undefined;
      const long = full && (await option(full));
      if (long) return { state: "choose", options: [long, { ...exact[0], note: "A brand name. In a note it can also be short for the name above." }], why: "These words are a brand name and can also be a short form." };
      const options = exact.map((o) => (plain(o.name) === plain(words) ? o : { ...o, note: `RxNorm has "${words}" as another name for this.` }));
      const products = exact.length === 1 ? await withStrength(exact[0], strength, version, get) : [];
      return { state: same ? "one" : "choose", options: [...options, ...products], ...(same ? { suggested: options[0].code } : {}) };
    }
    // The words are not in the list. What looks like them is only offered.
    const near = ((await get(`/approximateTerm.json?term=${q}&maxEntries=20&option=1`)) as { approximateGroup?: { candidate?: { rxcui?: string }[] } }).approximateGroup?.candidate ?? [];
    const nearIds = [...new Set(near.map((c) => c.rxcui).filter((c): c is string => !!c && /^\d+$/.test(c)))].slice(0, 6);
    const options = (await Promise.all(nearIds.map(option))).filter((o) => o !== null).slice(0, 4);
    return options.length ? { state: "similar", options: options.map((o) => ({ ...o, similar: true as const })) } : NONE;
  } catch {
    return { state: "failed", options: [] };
  }
}

/** The ingredient that a brand name could be short for: its name begins with the brand name. */
async function fullName(brand: CodeOption, get: Fetcher): Promise<string | undefined> {
  if (((await get(`/rxcui/${brand.code}/properties.json`)) as Props).properties?.tty !== "BN") return undefined;
  const g = ((await get(`/rxcui/${brand.code}/related.json?tty=IN`)) as { relatedGroup?: { conceptGroup?: { conceptProperties?: { rxcui: string; name: string }[] }[] } }).relatedGroup?.conceptGroup ?? [];
  const all = g.flatMap((x) => x.conceptProperties ?? []);
  return all.length === 1 && plain(all[0].name).startsWith(plain(brand.name)) ? all[0].rxcui : undefined;
}

/** Products of this medicine with exactly the written strength. More exact than the name alone, and always a choice of the reader. */
async function withStrength(base: CodeOption, strength: string, version: string, get: Fetcher): Promise<CodeOption[]> {
  const m = /^([\d,]*\.?\d+)\s*([a-zµ]+)$/i.exec(strength.trim());
  const unit = m && UNIT[m[2].toLowerCase()];
  if (!m || !unit) return [];
  const amount = `${Number((Number(m[1].replace(/,/g, "")) * unit[1]).toFixed(6))} ${unit[0]}`;
  const fits = new RegExp(`(^|\\s)${amount.replace(".", "\\.")}(\\s(?!/)|/ACTUAT|$)`);
  const groups = ((await get(`/drugs.json?name=${encodeURIComponent(base.name)}`)) as { drugGroup?: { conceptGroup?: { tty?: string; conceptProperties?: { rxcui: string; name: string; suppress: string }[] }[] } }).drugGroup?.conceptGroup ?? [];
  return groups
    .filter((g) => g.tty === "SCD" || g.tty === "SBD")
    .flatMap((g) => g.conceptProperties ?? [])
    .filter((p) => p.suppress === "N" && fits.test(p.name) && (base.name.includes(" / ") || !p.name.includes(" / ")))
    .slice(0, 12)
    .map((p) => ({ system: RXNORM, code: p.rxcui, name: p.name, version: `RxNorm ${version}`, note: "With the strength in the note. The form is not checked." }));
}

/** The active ingredients of a code, so that "Lasix" and "furosemide" are known as one medicine. Empty when the list does not say. */
export async function ingredients(code: string, get: Fetcher): Promise<string[]> {
  try {
    const g = ((await get(`/rxcui/${code}/related.json?tty=IN`)) as { relatedGroup?: { conceptGroup?: { conceptProperties?: { rxcui: string }[] }[] } }).relatedGroup?.conceptGroup ?? [];
    return g.flatMap((x) => x.conceptProperties ?? []).map((p) => p.rxcui).sort();
  } catch {
    return [];
  }
}

// ---------- LOINC ----------

type Loinc = { version: string; checkedOn: string; tests: { names: string[]; codes: { code: string; name: string; units: string[] }[] }[] };
let table: Loinc | null = null;
export const loincTable = (): Loinc => (table ??= JSON.parse(readFileSync(LOINC_FILE, "utf8")) as Loinc);

/** A word just before the name that makes it another test: "urine Na", "dry wt". Then the code for blood or for the plain weight is not suggested. */
const OTHER_SAMPLE = /\b(urine|ur|csf|stool|fecal|pleural|ascitic|peritoneal|synovial|fluid|cord|sweat|saliva|dry|birth|ideal|fetal|maternal|arterial|venous|capillary|random|fasting|free|ionized|direct)\s+$/i;

export function loinc(words: string, unit: string, hasValue: boolean, before: string): CodeAnswer {
  const t = loincTable();
  const version = `LOINC ${t.version}`;
  const w = plain(words);
  const test = t.tests.find((x) => x.names.some((n) => plain(n) === w));
  const option = (c: { code: string; name: string }): CodeOption => ({ system: LOINC, code: c.code, name: c.name, version });
  if (!test) {
    const near = w.length < 4 ? [] : t.tests.filter((x) => x.names.some((n) => plain(n).length >= 4 && Math.abs(plain(n).length - w.length) <= 2 && edits(plain(n), w) <= (w.length < 7 ? 1 : 2)));
    const options = near.flatMap((x) => x.codes.map(option)).slice(0, 5);
    return options.length ? { state: "similar", options: options.map((o) => ({ ...o, similar: true as const })) } : NONE;
  }
  const u = unit.replace(/\s+/g, "").toLowerCase();
  const fits = u ? test.codes.filter((c) => c.units.some((x) => x.replace(/\s+/g, "").toLowerCase() === u)) : test.codes;
  const noUnitNeeded = test.codes.every((c) => c.units.includes("-"));
  const only = fits.length === 1 && (u || noUnitNeeded || (!hasValue && test.codes.length === 1));
  if (only && !OTHER_SAMPLE.test(before)) return { state: "one", options: [option(fits[0])], suggested: fits[0].code };
  const why = OTHER_SAMPLE.test(before) ? "The word before the name can make this another test." : u && !fits.length ? "The unit in the note does not fit these codes." : !u && hasValue && !noUnitNeeded ? "The note gives no unit." : undefined;
  return { state: "choose", options: (fits.length ? fits : test.codes).map(option), ...(why ? { why } : {}) };
}

/** How many letters differ (Levenshtein). */
function edits(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length];
}

// ---------- The network ----------

/** Asks RxNav, and keeps every request for the API calls panel. Answers are kept in memory while the server runs. */
const memory = new Map<string, unknown>();
export function rxnav(calls: ApiCall[]): Fetcher {
  return async (path) => {
    if (memory.has(path)) return memory.get(path);
    const started = Date.now();
    const call: ApiCall = { id: randomUUID(), label: "Look up a medicine in RxNorm", method: "GET", path: `rxnav.nlm.nih.gov/REST${path}`, requestHeaders: {}, status: null, ok: false, latencyMs: 0, curl: `curl "${RXNAV}${path}"`, demo: false, cost: 0, note: "Free public service of the National Library of Medicine. No key.", at: new Date().toISOString() };
    calls.push(call);
    try {
      const res = await fetch(`${RXNAV}${path}`, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
      const text = await res.text();
      Object.assign(call, { status: res.status, ok: res.ok, latencyMs: Date.now() - started, responsePreview: text.slice(0, 600) });
      if (!res.ok) throw new Error(`RxNav answered ${res.status}.`);
      const body = JSON.parse(text) as unknown;
      if (memory.size > 5_000) memory.clear();
      memory.set(path, body);
      return body;
    } catch (err) {
      Object.assign(call, { ok: false, latencyMs: Date.now() - started, error: err instanceof Error ? err.message : String(err) });
      throw err;
    }
  };
}
