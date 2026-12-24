/**
 * Takes the replies of one saved run and puts them beside the samples, for the demo mode. Free, no network.
 *
 *   npx tsx scripts/save-samples.ts practice-8
 */
import { readFileSync, writeFileSync } from "node:fs";

const run = process.argv[2];
const saved = JSON.parse(readFileSync(`eval/${run}.json`, "utf8")) as { at: string; replies: Record<string, { text: string; error?: string }>; codes: Record<string, unknown> };
const bad = Object.values(saved.replies).filter((r) => r.error);
if (bad.length) throw new Error(`${bad.length} requests of this run failed.`);
const replies = Object.fromEntries(Object.entries(saved.replies).map(([k, r]) => [k, r.text]));
writeFileSync("test-data/samples.json", `${JSON.stringify({ run, at: saved.at, replies, codes: saved.codes }, null, 1)}\n`);
console.log(`${Object.keys(replies).length} replies and ${Object.keys(saved.codes).length} answers of RxNav saved.`);
