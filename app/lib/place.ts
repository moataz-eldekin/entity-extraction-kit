/**
 * From quoted words to a place in the note. Plain code.
 *
 * Words that M1 gives back are only a pointer. They count when the same characters stand in the line that M1 names. After that the
 * app reads the words from the note itself, so nothing that M1 wrote is ever shown as something in the note.
 */
import type { Line, Span } from "./types";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isWord = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);

/** Does a word or a number go on at this edge? "K" in "K3.1" is a word of its own, "1.3" in "11.3" is not a number of its own. */
function cutsAWord(text: string, s: Span): boolean {
  const cut = (inside: string, outside: string | undefined, beyond: string | undefined) => {
    if (!outside) return false;
    if (/\d/.test(inside)) return /\d/.test(outside) || (/[.,/]/.test(outside) && !!beyond && /\d/.test(beyond));
    return /\p{L}/u.test(inside) && /\p{L}/u.test(outside);
  };
  return cut(text[s.from], text[s.from - 1], text[s.from - 2]) || cut(text[s.to - 1], text[s.to], text[s.to + 1]);
}

/**
 * The whole number around these words. "5 mg" in ".5 mg", "8" in "<8" and "2" in "1-2" are pieces of something else, and then the
 * place comes back wider. The same place comes back when nothing is cut off. An arrow ("9->8") is not a part of a number.
 */
export function wholeNumber(text: string, s: Span): Span {
  let { from, to } = s;
  const digit = (c: string | undefined) => !!c && /\d/.test(c);
  if (digit(text[from]) || /[.,<>\u2264\u2265-]/.test(text[from] ?? "")) {
    for (;;) {
      const c = text[from - 1] ?? "";
      const sign = /[^\S\n]/.test(c) ? 2 : 1; // "< 5" with a space
      if (/[<>\u2264\u2265]/.test(text[from - sign] ?? "") && !(text[from - sign] === ">" && /[-=]/.test(text[from - sign - 1] ?? ""))) from -= sign;
      else if (digit(c) || /[.,/\u2212\u2013-]/.test(c)) from -= 1;
      else break;
    }
  }
  if (digit(text[to - 1])) {
    for (;;) {
      const c = text[to] ?? "";
      if (digit(c) || /[<>+]/.test(c) || (/[.,/\u2212\u2013-]/.test(c) && digit(text[to + 1]))) to += 1;
      else break;
    }
  }
  return { from, to };
}
/** Places where these characters stand inside a longer number or word. Only to show the whole of it as a question. */
export function piecesOfNumbers(text: string, line: Line, words: string): Span[] {
  const w = words.trim();
  if (!/\d/.test(w)) return [];
  return [...text.slice(line.from, line.to).matchAll(new RegExp(w.split(/\s+/).map(escape).join("\\s+"), "g"))]
    .map((m) => ({ from: line.from + m.index, to: line.from + m.index + m[0].length }))
    .map((s) => ({ s, whole: wholeNumber(text, s) }))
    .filter(({ s, whole }) => !sameSpan(s, whole) && whole.from >= line.from && whole.to <= line.to)
    .map(({ whole }) => whole);
}

/** Every place in the line where these words stand, character for character. Only a line end inside the words may differ from a space. */
export function places(text: string, line: Line, words: string): Span[] {
  const w = words.trim();
  if (!w) return [];
  const re = new RegExp(w.split(/\s+/).map(escape).join("\\s+"), "g");
  const out: Span[] = [];
  const part = text.slice(line.from, line.to);
  for (let m = re.exec(part); m; m = re.exec(part)) {
    const s = { from: line.from + m.index, to: line.from + m.index + m[0].length };
    if (!cutsAWord(text, s)) out.push(s);
    re.lastIndex = m.index + 1;
  }
  return out;
}

export const wordsAt = (text: string, s: Span): string => text.slice(s.from, s.to).replace(/\s+/g, " ");
export const overlap = (a: Span, b: Span): boolean => a.from < b.to && b.from < a.to;
export const sameSpan = (a: Span | undefined, b: Span | undefined): boolean => a?.from === b?.from && a?.to === b?.to;
/** How far a field stands from its name. What comes after the name counts as nearer than what comes before it. */
export const distance = (name: Span, field: Span): number => (field.from >= name.to ? field.from - name.to : (name.from - field.to) * 3 + 4);

/** Every other place in the note where a name stands again as whole words, in any case of letters. */
export function repeats(text: string, name: string): Span[] {
  const out: Span[] = [];
  const re = new RegExp(name.trim().split(/\s+/).map(escape).join("\\s+"), "gi");
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (!isWord(text[m.index - 1]) && !isWord(text[m.index + m[0].length])) out.push({ from: m.index, to: m.index + m[0].length });
  }
  return out;
}
