/** Counts what the one plain request of examples/extract.mjs found on three samples. Free, no network. npx tsx scripts/plain-result.ts */
import { readFileSync, writeFileSync } from "node:fs";
import { PRICES } from "../lib/config";

type KeyItem = { kinds: string[]; at: number; words: string; label?: string; labels?: string[]; optional?: boolean };
type Got = { items: { quote: string; kind: string; label: string; line: number; from: number; to: number }[]; dropped: unknown[]; usage: { prompt_tokens: number; completion_tokens: number } };
const rows = ["p01-diabetes-visit", "p02-chest-pain-ed", "p03-pneumonia-discharge"].map((slug) => {
  const key = JSON.parse(readFileSync(`test-data/practice/${slug}.key.json`, "utf8")) as { title: string; items: KeyItem[] };
  const got = JSON.parse(readFileSync(`test-data/plain/${slug}.json`, "utf8")) as Got;
  const need = key.items.filter((k) => !k.optional);
  const missed = need.filter((k) => !got.items.some((g) => k.kinds.includes(g.kind) && g.from < k.at + k.words.length && k.at < g.to));
  return { slug, title: key.title, items: need.length, missed: missed.length, missedWords: missed.map((k) => k.words), found: got.items.length, dropped: got.dropped.length, cost: got.usage.prompt_tokens * PRICES.m1In + got.usage.completion_tokens * PRICES.m1Out };
});
writeFileSync("test-data/plain/result.json", `${JSON.stringify(rows, null, 1)}\n`);
console.log(JSON.stringify(rows, null, 1));
