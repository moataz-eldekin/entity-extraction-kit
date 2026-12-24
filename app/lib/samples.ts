/** The made-up notes in test-data/practice, with the answers of Sully M1 and RxNav that were saved from a live run. */
import { promises as fs, readFileSync } from "node:fs";
import path from "node:path";
import { TEST_DATA_DIR } from "./config";

const DIR = path.join(TEST_DATA_DIR, "practice");
export type Sample = { slug: string; title: string; type: string; about: string };

export async function listSamples(): Promise<Sample[]> {
  const files = (await fs.readdir(DIR)).filter((f) => f.endsWith(".key.json")).sort();
  return Promise.all(files.map(async (f) => {
    const { title, type, messy } = JSON.parse(await fs.readFile(path.join(DIR, f), "utf8")) as { title: string; type: string; messy: string };
    return { slug: f.replace(".key.json", ""), title, type, about: messy === "clean" ? "A clean note, in full sentences" : `A messy one: ${messy.replace(/^messy:\s*/, "")}` };
  }));
}
export async function getSample(slug: string): Promise<(Sample & { text: string }) | undefined> {
  const s = (await listSamples()).find((x) => x.slug === slug);
  return s && { ...s, text: (await fs.readFile(path.join(DIR, `${s.slug}.txt`), "utf8")).trim() };
}

type Saved = { run: string; at: string; replies: Record<string, string>; codes: Record<string, unknown> };
let saved: Saved | undefined;
/** Saved replies by the hash of the whole request: a reply is used only for the exact request that it answered. */
export const savedAnswers = (): Saved => (saved ??= JSON.parse(readFileSync(/* turbopackIgnore: true */ path.join(TEST_DATA_DIR, "samples.json"), "utf8")) as Saved);
