/**
 * A changed note: which characters are still the same ones, and where they stand now. Plain code.
 *
 * Lines that are the same in both texts stay. In a changed line, the same beginning and the same end stay.
 */
import type { Span } from "./types";

export type Kept = { from: number; to: number; at: number };
export type Remap = {
  /** Where these words stand now, or nothing when one of their characters was changed. */
  move: (s: Span) => Span | undefined;
  /** Places in the new text that are new or changed. An empty place is where something was taken out. */
  changed: Span[];
  /** The words that were taken out and put in. */
  words: string;
};

export function remap(before: string, after: string): Remap {
  const a = split(before);
  const b = split(after);
  // The longest list of lines that both texts have in the same order.
  const best: Uint16Array[] = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) best[i][j] = a[i].text === b[j].text ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
  const kept: Kept[] = [];
  const changed: Span[] = [];
  let words = "";
  let i = 0;
  let j = 0;
  /** Everything between two lines that stayed the same is one changed part. Its beginning and its end can still be the same. */
  const part = (a0: number, a1: number, b0: number, b1: number) => {
    const old = before.slice(a0, a1);
    const now = after.slice(b0, b1);
    if (old === now) return void (old && kept.push({ from: a0, to: a1, at: b0 }));
    let head = 0;
    while (head < old.length && head < now.length && old[head] === now[head]) head++;
    let tail = 0;
    while (tail < old.length - head && tail < now.length - head && old[old.length - 1 - tail] === now[now.length - 1 - tail]) tail++;
    if (head) kept.push({ from: a0, to: a0 + head, at: b0 });
    if (tail) kept.push({ from: a1 - tail, to: a1, at: b1 - tail });
    changed.push({ from: b0 + head, to: b1 - tail });
    // Whole words, so that "mg" to "mcg" also names the word that it is in.
    words += ` ${whole(before, a0 + head, a1 - tail)} ${whole(after, b0 + head, b1 - tail)}`;
  };
  let a0 = 0;
  let b0 = 0;
  while (i < a.length && j < b.length) {
    if (a[i].text === b[j].text) {
      part(a0, a[i].from, b0, b[j].from);
      kept.push({ from: a[i].from, to: a[i].to, at: b[j].from });
      a0 = a[i].to;
      b0 = b[j].to;
      i++;
      j++;
    } else if (best[i + 1][j] >= best[i][j + 1]) i++;
    else j++;
  }
  part(a0, before.length, b0, after.length);
  // Parts that touch each other are one.
  const joined: Kept[] = [];
  for (const k of kept.sort((x, y) => x.from - y.from)) {
    const last = joined[joined.length - 1];
    if (last && last.to === k.from && last.at + (last.to - last.from) === k.at) last.to = k.to;
    else joined.push({ ...k });
  }
  return {
    changed,
    words,
    move: (s) => {
      const k = joined.find((x) => s.from >= x.from && s.to <= x.to);
      if (!k) return undefined;
      const at = { from: s.from - k.from + k.at, to: s.to - k.from + k.at };
      // A letter or a digit that now touches the words makes another word of them ("5 mg" in "15 mg").
      const cut = (inside: string, was: string | undefined, now: string | undefined) => was !== now && !!now && /[\p{L}\p{N}.]/u.test(now) && /[\p{L}\p{N}]/u.test(inside);
      return cut(before[s.from], before[s.from - 1], after[at.from - 1]) || cut(before[s.to - 1], before[s.to], after[at.to]) ? undefined : at;
    },
  };
}

function split(text: string): { text: string; from: number; to: number }[] {
  const out: { text: string; from: number; to: number }[] = [];
  let from = 0;
  for (const t of text.split(/(?<=\n)/)) {
    out.push({ text: t, from, to: from + t.length });
    from += t.length;
  }
  return out;
}
function whole(text: string, from: number, to: number): string {
  while (from > 0 && /\S/.test(text[from - 1])) from--;
  while (to < text.length && /\S/.test(text[to])) to++;
  return text.slice(from, to);
}
