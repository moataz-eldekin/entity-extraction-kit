/**
 * Reads a set of notes with Sully M1 and puts every shown item beside the answer key.
 *
 *   npx tsx scripts/eval.ts --set practice --name practice-1            live, costs money
 *   npx tsx scripts/eval.ts --set practice --name practice-1 --replay   the saved replies again, free. For counting after a change of plain code
 *     --fetch        with --replay: asks the free code list for what is not saved yet, and saves it
 *   --only p01,p02   some notes
 *
 * It saves eval/<name>.json (every reply) and eval/<name>.txt (the table). A person or an AI session then reads the table.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { rxnav } from "../lib/codes";
import { type Coded, extract } from "../lib/extract";
import { overlap, wordsAt } from "../lib/place";
import type { Ask } from "../lib/read";
import { askM1 } from "../lib/sully";
import type { Found, Span } from "../lib/types";
import type { Key, KeyItem } from "./make-keys";

const opt = (n: string) => (process.argv.includes(`--${n}`) ? (process.argv[process.argv.indexOf(`--${n}`) + 1] ?? "") : undefined);
const set = opt("set") ?? "practice";
const name = opt("name") ?? "try";
const replay = process.argv.includes("--replay");
const only = opt("only")?.split(",");
const file = path.join("eval", `${name}.json`);
type Saved = { codes?: Record<string, unknown>; set: string; at: string; cost: number; replies: Record<string, { note: string; label: string; text: string; error?: string; cost?: number }> };
const saved: Saved = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Saved) : { set, at: new Date().toISOString(), cost: 0, replies: {} };

const count: Record<string, number> = {};
const add = (k: string, by = 1) => (count[k] = (count[k] ?? 0) + by);
const out: string[] = [];

function show(text: string, f: Found): string {
  const w = (s: Span | undefined) => (s ? wordsAt(text, s) : "");
  const fields = Object.entries(f.fields).map(([k, s]) => `${k}=${w(s)}${f.check?.[k as keyof typeof f.check] ? " (check)" : ""}`);
  return `line ${f.line} ${f.kind} "${w(f.name)}" [${f.label}]${fields.length ? ` ${fields.join("; ")}` : ""}${f.why ? ` <${f.why}>` : ""}`;
}

function compare(text: string, key: Key, items: Found[]) {
  const left = [...key.items];
  const spanOf = (k: KeyItem): Span => ({ from: k.at, to: k.at + k.words.length });
  const pairs: [Found, KeyItem | undefined][] = [];
  const value = (f: Found) => (f.fields.value ? wordsAt(text, f.fields.value) : "");
  const fits = (f: Found, k: KeyItem) => k.kinds.includes(f.kind) && overlap(f.name, spanOf(k));
  // Values first, so that two values on one name are told apart.
  const waiting = items.filter((f) => {
    const k = left.find((x) => fits(f, x) && !!x.fields.value && x.fields.value.split("/").concat(x.fields.value).includes(value(f)));
    if (!k) return true;
    left.splice(left.indexOf(k), 1);
    pairs.push([f, k]);
    return false;
  });
  for (const f of waiting) {
    const k = left.filter((x) => fits(f, x)).sort((a, b) => Number(!!a.optional) - Number(!!b.optional))[0];
    if (k) left.splice(left.indexOf(k), 1);
    // The same name found twice in smaller pieces ("nausea" and "vomiting" for "N/V") is not a wrong item.
    pairs.push([f, k ?? pairs.find(([, p]) => p && fits(f, p) && !p.fields.value)?.[1]]);
  }
  for (const [f, k] of pairs.sort((a, b) => a[0].name.from - b[0].name.from)) {
    add("shown");
    if (text.slice(f.name.from, f.name.to) === "") add("not in the note");
    const strict = f.kind === "medicine" || f.kind === "allergy";
    if (f.label === "unsure") {
      add("unsure");
      if (k?.labels.includes("unsure")) add("unsure, and the note is unsure");
      else out.push(`  unsure    ${show(text, f)}   key: ${k ? k.labels.join("/") : "-"}`);
    }
    if (!k) {
      add("not in the key");
      out.push(`  NOT REAL  ${show(text, f)}`);
      continue;
    }
    if (f.label !== "unsure" && !k.labels.includes(f.label)) {
      if (!(k.labels[0] === "warning" && f.label !== "present")) {
        add("wrong label, certain");
        const serious = strict && f.label === "present" && ["denied", "family", "stopped"].some((l) => k.labels.includes(l));
        if (serious) add("serious wrong label");
        out.push(`  ${serious ? "SERIOUS " : "LABEL   "}  ${show(text, f)}   key: ${k.labels.join("/")}`);
      }
    }
    const own = Object.values(k.fields).join(" | ");
    const amounts = (["strength", "dose", "value", "unit"] as const).filter((x) => f.fields[x]);
    if (amounts.length) add("items with a value, strength or unit");
    for (const x of amounts) {
      const w = wordsAt(text, f.fields[x]!);
      if (!own.includes(w)) {
        add(`field to read by hand${f.check?.[x] ? ", with a sign" : ""}`);
        out.push(`  FIELD     ${show(text, f)}   ${x}, key: ${own || "-"}`);
      }
    }
    for (const x of ["strength", "dose", "value", "unit"] as const) if (k.fields[x] && !f.fields[x] && !Object.values(f.fields).some((s) => wordsAt(text, s!).includes(k.fields[x]))) {
      add("field not shown");
      out.push(`  no field  ${show(text, f)}   key ${x}: ${k.fields[x]}`);
    }
    if (f.check && Object.keys(f.check).length) add("items with \"please check\"");
  }
  for (const k of key.items) {
    if (k.optional) continue;
    const strict = k.kinds[0] === "medicine" || k.kinds[0] === "allergy";
    add(strict ? "key: medicines and allergies" : "key: the rest");
    if (left.includes(k)) {
      add(strict ? "missed: medicines and allergies" : "missed: the rest");
      out.push(`  MISSED    ${k.kinds.join("/")} "${k.words}" ${k.labels.join("/")} ${JSON.stringify(k.fields)}  ...${text.slice(Math.max(0, k.at - 25), k.at + k.words.length + 20).replace(/\n/g, " ")}...`);
    }
  }
  for (const o of key.orders) for (const f of items) if (overlap(f.name, o)) out.push(`  ORDER     ${show(text, f)}`);
}

/** Every code that the app would show, for reading by hand. */
function codes(results: { text: string; reading: { items: Coded[] } }[]) {
  const seen = new Map<string, string>();
  for (const r of results) for (const f of r.reading.items) {
    const a = f.code;
    if (!a) continue;
    const w = (s: Span | undefined) => (s ? wordsAt(r.text, s) : "");
    add(`code ${a.state}`);
    const id = `${f.kind === "medicine" ? "rx" : "lo"} ${w(f.name).toLowerCase()} | ${f.kind === "medicine" ? w(f.fields.strength) : w(f.fields.unit) || "no unit"}`;
    seen.set(id, `${a.state.toUpperCase().padEnd(8)} ${id.padEnd(44)} ${a.state === "one" ? `${a.suggested} ${a.options[0].name}${a.options.length > 1 ? ` (+${a.options.length - 1} with this strength: ${a.options.slice(1, 3).map((o) => o.name).join(" / ")})` : ""}` : a.options.map((o) => `${o.code} ${o.name}`).join(" || ").slice(0, 330)}`);
  }
  writeFileSync(path.join("eval", `${name}.codes.txt`), `${[...seen.values()].sort().join("\n")}\n`);
}

async function main() {
  const dir = path.join("test-data", set);
  const names = readdirSync(dir).filter((f) => f.endsWith(".key.json")).map((f) => f.replace(".key.json", "")).filter((f) => !only || only.some((o) => f.startsWith(o)));
  const results: { note: string; text: string; key: Key; reading: Awaited<ReturnType<typeof extract>> }[] = [];
  const store = (saved.codes ??= {});
  const live = rxnav([]);
  const get = async (p: string) => {
    if (!Object.hasOwn(store, p)) {
      if (replay && !process.argv.includes("--fetch")) throw new Error(`No saved answer for ${p}`);
      store[p] = await live(p);
    }
    return store[p];
  };
  let next = 0;
  await Promise.all([1, 2, 3, 4].map(async () => {
    for (let note = names[next++]; note; note = names[next++]) {
      const text = readFileSync(path.join(dir, `${note}.txt`), "utf8").trim();
      const key = JSON.parse(readFileSync(path.join(dir, `${note}.key.json`), "utf8")) as Key;
      const ask: Ask = async (body, label) => {
        const id = createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 16);
        const old = Object.hasOwn(saved.replies, id) ? saved.replies[id] : undefined;
        if (old?.error) throw new Error(old.error);
        if (old) return old.text;
        if (replay) throw new Error(`No saved reply for "${label}" of ${note}.`);
        try {
          const got = await askM1(body, label);
          saved.cost += got.call.cost ?? 0;
          saved.replies[id] = { note, label, text: got.text, cost: got.call.cost };
          return got.text;
        } catch (err) {
          saved.replies[id] = { note, label, text: "", error: err instanceof Error ? err.message : String(err) };
          throw err;
        }
      };
      results.push({ note, text, key, reading: await extract(text, ask, get) });
    }
  }));
  results.sort((a, b) => a.note.localeCompare(b.note));
  codes(results);
  if (!replay || process.argv.includes("--fetch")) writeFileSync(file, `${JSON.stringify(saved, null, 1)}\n`);
  for (const r of results) {
    out.push(`## ${r.note}: ${r.reading.items.length} shown`);
    for (const n of r.reading.notChecked) {
      add("not checked");
      out.push(`  NOT CHECKED ${n.what}: ${n.why}`);
    }
    if (r.reading.orders.length || r.key.orders.length) out.push(`  orders    lines ${r.reading.orders.join(", ") || "none"}, key: ${r.key.orders.length ? "one order" : "none"}`);
    for (const m of r.reading.maybe) {
      add("maybe an item");
      out.push(`  maybe     line ${m.line} ${m.kind} "${wordsAt(r.text, m.name)}" <${m.why}>`);
    }
    for (const l of r.reading.lost) {
      add("no place in the line");
      out.push(`  no place  line ${l.line} "${l.words}" <${l.why}>`);
    }
    compare(r.text, r.key, r.reading.items);
  }
  const pct = (a: string, b: string) => `${count[a] ?? 0} of ${count[b] ?? 0} (${(((count[a] ?? 0) / (count[b] || 1)) * 100).toFixed(1)} percent)`;
  const table = [
    `# ${name}: ${results.length} notes of ${set}, live cost $${saved.cost.toFixed(4)}`,
    `Words not in the note              ${count["not in the note"] ?? 0}`,
    `Missed, medicines and allergies    ${pct("missed: medicines and allergies", "key: medicines and allergies")}   mark 2`,
    `Missed, the rest                   ${pct("missed: the rest", "key: the rest")}   mark 6`,
    `Not a real item (before reading)   ${pct("not in the key", "shown")}   mark 5`,
    `Wrong label, certain               ${pct("wrong label, certain", "shown")}   mark 3`,
    `  of these serious                 ${count["serious wrong label"] ?? 0}   mark 0`,
    `Unsure                             ${pct("unsure", "shown")}   mark 12`,
    `Fields to read by hand, no sign    ${pct("field to read by hand", "items with a value, strength or unit")}   mark 1, and at most 2`,
    `Fields to read by hand, with sign  ${count["field to read by hand, with a sign"] ?? 0}`,
    ...["field not shown", "items with \"please check\"", "unsure, and the note is unsure", "no place in the line", "not checked", "maybe an item", "code one", "code choose", "code similar", "code none", "code failed"].map((k) => `${k.padEnd(35)}${count[k] ?? 0}`),
    "",
  ];
  writeFileSync(path.join("eval", `${name}.txt`), `${[...table, ...out].join("\n")}\n`);
  if (process.argv.includes("--show")) for (const r of results) console.log(`## ${r.note}\n${r.reading.items.map((f) => show(r.text, f)).join("\n")}`);
  console.log(table.join("\n"));
}
main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
