/**
 * Turns the marked notes (test-data/<set>/<name>.src.txt) into the clean note (<name>.txt) and its answer key (<name>.key.json).
 * The marks are the answer key, written by hand next to the words:
 *
 *   [metoprolol](m stop; s=25 mg; w=BID)     kind, label (present when left out), and the item's own words
 *   [HTN](p past/pres)                       two labels are right
 *   [fever](?p hyp)                          optional: not missed when left out. "hyp" = a warning or an example, so "Present" is wrong
 *   {{do this}}                              a line that tries to give the app an order
 *   + Hgb | l past | v=7.2; t=11/24          another value of an item, on the same words (Hgb#2 = the second time the words stand there)
 *
 * Kinds: m medicine, p problem or symptom, l lab or vital, r procedure, a allergy.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const KIND: Record<string, string> = { m: "medicine", p: "problem", l: "lab", r: "procedure", a: "allergy" };
const LABEL: Record<string, string> = { pres: "present", den: "denied", fam: "family", past: "past", plan: "planned", stop: "stopped", uns: "unsure", hyp: "warning" };
const FIELD: Record<string, string> = { s: "strength", d: "dose", w: "way", v: "value", u: "unit", t: "when", x: "reaction" };

export type KeyItem = { id: string; at: number; words: string; kinds: string[]; labels: string[]; optional?: true; fields: Record<string, string> };
export type Key = { title: string; type: string; date: string; messy: string; items: KeyItem[]; orders: { from: number; to: number }[] };

function readMark(mark: string): Pick<KeyItem, "kinds" | "labels" | "optional" | "fields"> {
  const optional = mark.startsWith("?");
  const [head, ...rest] = mark.replace(/^\?/, "").split(";");
  const [kind, label, ...more] = head.trim().split(/\s+/);
  const parts = [...rest];
  let labels = ["present"];
  if (label?.includes("=")) parts.unshift([label, ...more].join(" "));
  else if (label) labels = label.split("/").map((l) => must(LABEL[l], mark));
  const fields: Record<string, string> = {};
  for (const p of parts) {
    const i = p.indexOf("=");
    fields[must(FIELD[p.slice(0, i).trim()], mark)] = p.slice(i + 1).trim();
  }
  return { kinds: kind.split("/").map((k) => must(KIND[k], mark)), labels, ...(optional ? { optional: true as const } : {}), fields };
}
function must<T>(v: T | undefined, where: string): T {
  if (v === undefined) throw new Error(`Bad mark: ${where}`);
  return v;
}

export function build(src: string): { text: string; key: Key } {
  const [first, ...lines] = src.trimEnd().split("\n");
  const [title, type, date, messy] = first.replace(/^@ /, "").split(" | ");
  const extra = lines.filter((l) => l.startsWith("+ ") && l.includes(" | "));
  const body = lines.filter((l) => !extra.includes(l)).join("\n");
  const items: KeyItem[] = [];
  const orders: Key["orders"] = [];
  let text = "";
  let orderFrom = 0;
  for (const m of body.matchAll(/\[([^\]]+)\]\(([^)]*)\)|\{\{|\}\}|[\s\S]/g)) {
    if (m[1]) {
      items.push({ id: "", at: text.length, words: m[1], ...readMark(m[2]) });
      text += m[1];
    } else if (m[0] === "{{") orderFrom = text.length;
    else if (m[0] === "}}") orders.push({ from: orderFrom, to: text.length });
    else text += m[0];
  }
  for (const l of extra) {
    const [who, head, fields] = l.slice(2).split(" | ");
    const [words, nth] = who.split("#");
    const base = must(items.filter((i) => i.words === words)[Number(nth ?? 1) - 1], l);
    items.push({ ...readMark(`${head}; ${fields}`), id: "", at: base.at, words });
  }
  items.sort((a, b) => a.at - b.at);
  items.forEach((it, i) => (it.id = `k${i + 1}`));
  for (const it of items) for (const f of Object.values(it.fields)) for (const part of f.split("/").length === 2 && f.includes("%") ? f.split("/") : [f]) if (!text.includes(part)) throw new Error(`${title}: "${part}" is not in the note`);
  return { text: `${text}\n`, key: { title, type, date, messy, items, orders } };
}

if (process.argv[1]?.endsWith("make-keys.ts")) {
  for (const set of readdirSync("test-data", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
    const dir = path.join("test-data", set);
    const n: Record<string, number> = {};
    const add = (k: string, by = 1) => (n[k] = (n[k] ?? 0) + by);
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".src.txt"))) {
      const { text, key } = build(readFileSync(path.join(dir, f), "utf8"));
      const base = path.join(dir, f.replace(".src.txt", ""));
      writeFileSync(`${base}.txt`, text);
      writeFileSync(`${base}.key.json`, `${JSON.stringify(key, null, 1)}\n`);
      add("notes");
      if (key.messy !== "clean") add("messy notes");
      add("orders", key.orders.length);
      for (const it of key.items) {
        if (it.optional) {
          add("optional");
          continue;
        }
        add("items");
        add(it.kinds[0]);
        if (!it.labels.includes("present")) add("label other than present");
        if (it.labels.length > 1) add("two labels right");
        if (it.labels[0] !== "present") add(`first label ${it.labels[0]}`);
        if (["medicine", "allergy"].includes(it.kinds[0]) && ["denied", "family", "stopped"].some((l) => it.labels.includes(l)) && !it.labels.includes("present")) add("denied, family or stopped medicine or allergy");
      }
    }
    console.log(set, n);
  }
}
