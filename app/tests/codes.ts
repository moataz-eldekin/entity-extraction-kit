/** Codes by plain code, on answers of RxNav that were saved from live runs. Nothing is sent. Run: npx tsx tests/codes.ts */
import { readFileSync } from "node:fs";
import { type Fetcher, loinc, rxnorm } from "../lib/codes";
import { check, done, same } from "./harness";

const saved: Record<string, unknown> = {};
for (const f of ["held-back-2", "practice-8"]) Object.assign(saved, (JSON.parse(readFileSync(`eval/${f}.json`, "utf8")) as { codes: Record<string, unknown> }).codes);
const get: Fetcher = async (p) => {
  if (!Object.hasOwn(saved, p)) throw new Error(`not saved: ${p}`);
  return saved[p];
};

async function main() {
  const one = await rxnorm("metformin", "", get);
  same("one exact name: a suggestion", [one.state, one.suggested, one.options[0].name], ["one", "6809", "metformin"]);
  check("with the system and the version of the list", one.options[0].system.includes("rxnorm") && /^RxNorm \S+/.test(one.options[0].version));
  const doxy = await rxnorm("doxy", "", get);
  same("a brand name that is also a short form is a choice", [doxy.state, doxy.suggested, doxy.options.some((o) => o.name === "doxycycline")], ["choose", undefined, true]);
  same("nothing written", (await rxnorm("  ", "", get)).state, "none");
  same("the list does not answer: said so, not \"no code\"", (await rxnorm("metformin", "", async () => { throw new Error("down"); })).state, "failed");
  same("an answer without a version is no answer", (await rxnorm("metformin", "", async () => ({}))).state, "failed");
  // Whatever the list says: only an exact name is ever suggested, and a similar one is always marked.
  let bad = 0;
  let n = 0;
  for (const p of Object.keys(saved)) {
    const w = /^\/rxcui\.json\?name=(.*)&search=2$/.exec(p)?.[1];
    if (!w) continue;
    const words = decodeURIComponent(w);
    const a = await rxnorm(words, "", get);
    n++;
    if (a.state === "one" && !a.options.some((o) => o.code === a.suggested && o.name.toLowerCase().replace(/\W+/g, " ").trim() === words.replace(/\W+/g, " ").trim())) bad++;
    if (a.state === "similar" && (a.suggested || !a.options.every((o) => o.similar))) bad++;
  }
  check(`${n} names of the saved runs: no suggestion that is not the written name`, n > 50 && bad === 0, bad);

  same("a lab with a unit, after a person said that it is a blood test", [loinc("A1c", "%", true, "", "blood").state, loinc("A1c", "%", true, "", "blood").suggested], ["one", "4548-4"]);
  same("potassium in urine is not the blood test", loinc("K", "mmol/L", true, "urine ").state, "choose");
  check("no unit in the note: a choice, with the reason", loinc("glucose", "", true, "").state === "choose" && Boolean(loinc("glucose", "", true, "").why));
  same("a test that is not in the list", loinc("zonulin level", "", true, "").state, "none");
  const near = loinc("creatinin", "", true, "");
  check("a spelling mistake: only similar", near.state === "similar" && !near.suggested && near.options.every((o) => o.similar));
  same("a name of an object is no test", loinc("constructor", "", true, "").state, "none");
  done("codes");
}
void main();
