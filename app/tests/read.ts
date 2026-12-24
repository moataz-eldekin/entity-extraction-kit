/** The saved answers of the kept-back runs, read again by the code as it is now. Nothing is sent. Run: npx tsx tests/read.ts */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { extract } from "../lib/extract";
import { linesFromText } from "../lib/lines";
import { overlap } from "../lib/place";
import { readFirst } from "../lib/read";
import { KINDS, LABELS } from "../lib/types";
import { check, done, same } from "./harness";

type Saved = { replies: Record<string, { text: string; error?: string }>; codes: Record<string, unknown> };
type Key = { items: { at: number; words: string; kinds: string[]; optional?: boolean }[] };

async function main() {
  for (const [set, run] of [["held-back-2", "held-back-2"], ["practice", "practice-8"]]) {
    const saved = JSON.parse(readFileSync(`eval/${run}.json`, "utf8")) as Saved;
    let missed = 0;
    let bad = 0;
    let unsaved = 0;
    let n = 0;
    for (const f of readdirSync(`test-data/${set}`).filter((x) => x.endsWith(".key.json"))) {
      const text = readFileSync(`test-data/${set}/${f.replace(".key.json", ".txt")}`, "utf8").trim();
      const key = JSON.parse(readFileSync(`test-data/${set}/${f}`, "utf8")) as Key;
      const r = await extract(
        text,
        async (body) => {
          const id = createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 16);
          if (!Object.hasOwn(saved.replies, id)) unsaved++;
          return saved.replies[id]?.text ?? "";
        },
        async (p) => {
          if (!Object.hasOwn(saved.codes, p)) throw new Error("not saved");
          return saved.codes[p];
        },
      );
      n += r.items.length;
      for (const i of r.items) {
        const line = r.lines.find((l) => l.n === i.line)!;
        const all = [i.name, ...Object.values(i.fields)];
        if (!KINDS.includes(i.kind) || !LABELS.includes(i.label) || all.some((s) => s!.from < line.from || s!.to > line.to || s!.from >= s!.to) || (i.label === "unsure" && !i.why)) bad++;
      }
      missed += key.items.filter((k) => !k.optional && k.kinds.some((x) => x === "medicine" || x === "allergy") && !r.items.some((i) => k.kinds.includes(i.kind) && overlap(i.name, { from: k.at, to: k.at + k.words.length }))).length;
    }
    same(`${run}: the requests are the ones that were tested`, unsaved, 0);
    same(`${run}: ${n} items, each inside its line, each unsure one with a reason`, bad, 0);
    same(`${run}: no medicine or allergy missed`, missed, 0);
  }
  const text = "Takes metformin daily.";
  const first = (reply: string) => readFirst(text, linesFromText(text), reply, ["medicine"]);
  check("not JSON is not an answer", !first("none") && !first("") && !first("[]") && !first('{"items":"no"}'));
  same("words that are not in the line are dropped", first('{"items":[{"line":1,"kind":"medicine","words":"Metformin HCl","label":"present"}]}')!.items.length, 0);
  same("a line that does not exist", first('{"items":[{"line":7,"kind":"medicine","words":"metformin","label":"present"}]}')!.items.length, 0);
  done("read");
}
void main();
