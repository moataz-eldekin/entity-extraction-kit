/** Notes to numbered lines, and changed notes. Run: npx tsx tests/lines.ts */
import { cleanText, linesFromText, lineText } from "../lib/lines";
import { remap } from "../lib/remap";
import { check, done, same } from "./harness";

const lines = (t: string) => linesFromText(t).map((l) => t.slice(l.from, l.to));
same("one sentence each", lines("Takes 2.5 mg daily. Dr. Lee agreed.\nNo fever."), ["Takes 2.5 mg daily.", "Dr. Lee agreed.", "No fever."]);
same("control characters and line ends", cleanText("\uFEFFa\r\nb\u0007c\r"), "a\nb c");
same("a line end inside a sentence", lineText({ text: "a  b", lines: [{ n: 1, from: 0, to: 4 }] }, 1), "a b");
check("a line that does not exist", lineText({ text: "a", lines: linesFromText("a") }, 9) === undefined);
for (const t of ["", "   ", "\n\n", "no full stop at all", "x".repeat(3000), `${"word, ".repeat(400)}end`]) {
  const ls = linesFromText(t);
  check(`every character is in one line: ${t.slice(0, 12)}`, ls.map((l) => t.slice(l.from, l.to)).join("").replace(/\s/g, "") === t.replace(/\s/g, ""));
}

// A changed note. Wherever the map says that words stand now, exactly these words stand there.
const before = "Takes metformin 500 mg daily.\nTakes lisinopril 5 mg.\nNo chest pain.\nTakes lisinopril 5 mg.";
const span = (t: string, w: string, from = 0) => ({ from: t.indexOf(w, from), to: t.indexOf(w, from) + w.length });
const at = (after: string, w: string, from = 0) => {
  const m = remap(before, after).move(span(before, w, from));
  return m && after.slice(m.from, m.to);
};
const added = before.replace("No chest", "New line here.\nNo chest");
same("a new line above: the words move", at(added, "chest pain"), "chest pain");
same("a new line: only that is changed", remap(before, added).changed.map((c) => added.slice(c.from, c.to).trim()), ["New line here."]);
const dose = before.replace("500 mg", "1500 mg");
check("500 is not kept inside 1500", at(dose, "500 mg") === undefined);
same("the name beside it is kept", at(dose, "metformin"), "metformin");
check("a letter that joins the words", at(before.replace("chest pain", "chest painful"), "chest pain") === undefined);
check("words that were taken out", at(before.replace("No chest pain.\n", ""), "chest pain") === undefined);
check("another text", at("Something else.", "metformin") === undefined);
same("the same text", remap(before, before).changed, []);
let bad = 0;
let seed = 7;
const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
const word = ["metformin", "5", "15", "mg", "no", "pain", ".", "\n", "denies", ","];
for (let k = 0; k < 3000; k++) {
  const make = () => Array.from({ length: 4 + rnd(14) }, () => word[rnd(word.length)]);
  const a = make();
  const b = rnd(4) ? [...a.slice(0, rnd(a.length)), ...make().slice(0, rnd(4)), ...a.slice(rnd(a.length))] : make();
  const [x, y] = [a.join(" "), b.join(" ")];
  const r = remap(x, y);
  for (const m of x.matchAll(/\S+/g)) {
    const s = r.move({ from: m.index, to: m.index + m[0].length });
    if (s && (y.slice(s.from, s.to) !== m[0] || (/\w/.test(m[0]) && /\w/.test(y[s.to] ?? " ")))) bad++;
    // A line with a new character is always reported.
  }
  const la = new Set(x.split("\n").map((l) => l.trim()));
  let pos = 0;
  for (const l of y.split("\n")) {
    const [f, t] = [pos, pos + l.length];
    pos = t + 1;
    if (l.trim() && !la.has(l.trim()) && !r.changed.some((c) => c.from <= t && c.to >= f)) bad++;
  }
}
same("3,000 random changes: no word moved to other words, no new line unreported", bad, 0);
done("lines");
