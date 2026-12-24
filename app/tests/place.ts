/** Quoted words to places in the note. Run: npx tsx tests/place.ts */
import { linesFromText } from "../lib/lines";
import { distance, places, repeats, wordsAt } from "../lib/place";
import { done, same } from "./harness";

const text = "K3.1, Na 138. Pain x3 with painful knee, 11.3 mg then 1.3 mg (a+b)*.";
const line = linesFromText(text)[0].to === text.length ? linesFromText(text)[0] : { n: 1, from: 0, to: text.length };
const at = (w: string) => places(text, line, w).map((s) => s.from);
same("K in K3.1", at("K"), [0]);
same("a number inside a longer number is not that number", at("1.3"), [text.indexOf(" 1.3") + 1]);
same("part of a word is not the word", at("Pain"), [text.indexOf("Pain")]);
same("other capitals are other characters", at("PAIN"), []);
same("signs are plain characters", at("(a+b)*").length, 1);
same("nothing", at("  "), []);
same("a word that is not there", at("aspirin"), []);
same("a line end counts as a space", places("chest\n pain", { n: 1, from: 0, to: 11 }, "chest pain").map((s) => wordsAt("chest\n pain", s)), ["chest pain"]);
same("only inside its line", places("fever. fever", { n: 2, from: 7, to: 12 }, "fever"), [{ from: 7, to: 12 }]);
same("repeats in any case", repeats("Metformin, metformin XR, metforminx", "metformin").length, 2);
same("behind the name is nearer than before it", distance({ from: 10, to: 15 }, { from: 16, to: 18 }) < distance({ from: 10, to: 15 }, { from: 7, to: 9 }), true);
done("place");
