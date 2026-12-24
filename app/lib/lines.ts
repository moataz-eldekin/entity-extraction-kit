/**
 * From a note to numbered lines, and back. Plain code, used by the server and the browser. It never changes a word.
 *
 * Every line of a note that the app shows goes through `lineText()`: it takes a line number and reads the words from the note
 * itself. No text that M1 wrote is ever shown as something in the note.
 */
import type { Line } from "./types";

/** Dictated text can have no full stop at all. A line never gets longer than this: it is cut at the last comma, or at a space. */
const LONGEST_LINE = 260;
/** A text that was wrapped (as in a PDF) has lines of about this many characters or more. */
const WRAPPED = 60;
const TITLE = /^(mr|mrs|ms|dr|st|no|vs|approx)\.$/i;
/** With a small letter or a digit after it, a full stop ends a sentence only after a real word, a number or a unit. "ser. 5" stays together. */
const REAL_END = /(?:[a-z]{4,}|\d|\b(?:mm|cm|ml|hu))[.?!]$/i;
const LIST_NUMBER = /^\(?\d{1,2}[.)]$/;

/** The text of a note as it is kept: one kind of line end, and no control characters. */
export function cleanText(raw: string): string {
  return raw
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?|\f|\u2028|\u2029/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000E-\u001F\u007F]/g, " ")
    .trim();
}

/**
 * A note as lines: one sentence each, and a new line where the text has one. A sentence that was wrapped at the end of a full line
 * (as in a PDF) stays together. A short line without a full stop, as in dictated text or a list, is a line of its own. When the text has no full stops but the spoken word "period", that word
 * ends a line. Every character that is not a space is in exactly one line.
 */
export function linesFromText(text: string): Line[] {
  const lines: Line[] = [];
  let from = -1;
  const spoken = (text.match(/\speriod(?=\s|$)/gi) ?? []).length > (text.match(/[a-z\d][.?!](?=\s|$)/gi) ?? []).length;
  const width = Math.max(...text.split("\n").map((l) => l.trim().length));
  /** The line that ends at `i` was full: the next word would not have fitted any more. */
  const wrapped = (i: number) => {
    const line = text.slice(text.lastIndexOf("\n", i - 1) + 1, i).trim();
    const word = /^\s*(\S+)/.exec(text.slice(i + 1, i + 80))?.[1] ?? "";
    return width >= WRAPPED && line.length + 1 + word.length > width * 0.85;
  };
  const close = (to: number) => {
    let end = to;
    while (end > from && /\s/.test(text[end - 1])) end--;
    if (from >= 0 && end > from) lines.push({ n: lines.length + 1, from, to: end });
    from = -1;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (from < 0) {
      if (/\s/.test(c)) continue;
      from = i;
    }
    if (c === "\n") {
      const runsOn = !/[.?!:;]\s*$/.test(text.slice(from, i)) && /^[ \t]*[a-z]/.test(text.slice(i + 1, i + 80)) && wrapped(i);
      if (!runsOn) close(i);
      continue;
    }
    if (/\s/.test(c)) {
      const soFar = text.slice(from, i);
      const last = /\S+$/.exec(soFar)?.[0] ?? "";
      const next = /^\s*(\S?)/.exec(text.slice(i, i + 80))?.[1] ?? "";
      const sentenceEnds = /[.?!]["')\]]*$/.test(last) && !TITLE.test(last) && !LIST_NUMBER.test(soFar) && (!/[a-z\d]/.test(next) || REAL_END.test(last));
      if (sentenceEnds || (spoken && last.toLowerCase() === "period")) close(i);
      else if (i - from >= LONGEST_LINE) {
        const comma = soFar.lastIndexOf(", ");
        const cut = comma > LONGEST_LINE / 2 ? from + comma + 1 : i;
        close(cut);
        i = cut; // go on right after the cut
      }
    }
  }
  if (from >= 0) close(text.length);
  return lines;
}

/** One line, read from the note. Undefined when the line does not exist. A line end inside a sentence is shown as a space. */
export function lineText(v: { text: string; lines: Line[] }, n: number): string | undefined {
  const line = v.lines.find((l) => l.n === n);
  return line && v.text.slice(line.from, line.to).replace(/\s+/g, " ");
}

