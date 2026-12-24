"use client";

/** The questions that are not about one item: what was tested in a block of lab values, and what Sully pointed at that is not an item. */
import { type ReactNode, useState } from "react";
import { fieldsOf, itemWords, KIND_NAME, lineAt, ownQuestions } from "@/lib/items";
import { lineText } from "@/lib/lines";
import { wordsAt } from "@/lib/place";
import type { Item, Kind, Maybe, NoteView, Sample, Span, Unplaced } from "@/lib/types";
import { Around, Choice, RowShell, Small } from "./RowParts";

/** Blood or urine? The code depends on it, a lab name does not say it, and so a person does. */
export function BlockRow({ id, note, items, busy, answer, one }: { id: string; note: NoteView; items: Item[]; busy: boolean; answer: (is: Sample) => void; /** The row of one item, for the details: each value can be decided, corrected or removed on its own. */ one: (i: Item) => ReactNode }) {
  const [more, setMore] = useState(false);
  const lines = [...new Set(items.map((i) => lineAt(note.lines, i.name)?.n ?? 0))];
  const first = note.lines.find((l) => l.n === lines[0]);
  // A heading can stand on the line above ("Urine", and the values below it).
  const above = first && first.n > 1 && !/\p{L}/u.test(note.text.slice(first.from, items[0].name.from)) ? first.n - 1 : undefined;
  const text = (n: number) => {
    const t = lineText(note, n) ?? "";
    return more || t.length <= 110 ? t : `${t.slice(0, 110)} ...`;
  };
  return (
    <RowShell id={id} row="question" label="What was tested">
      <p className="text-[14px] leading-snug break-words">
        <span className="font-medium">What was tested{items.length > 1 ? ` in these ${items.length}` : ""}?</span> {items.map((i) => [itemWords(note.text, i), ...fieldsOf(note.text, i).filter(([f]) => f === "value" || f === "unit").map(([, w]) => w)].join(" ")).join(", ")}
      </p>
      <p className="text-[13px] leading-snug break-words text-graphite">
        {[...(above ? [above] : []), ...lines].map((n) => (
          <span key={n} className="block">
            Line {n}{n === above ? ", above" : ""}: &quot;{text(n)}&quot;
          </span>
        ))}
        {more ? <span className="block">The names do not say what was tested, and blood and urine have different LOINC codes. &quot;Something else, or mixed&quot; asks about each value on its own.</span> : null}
      </p>
      <span className="flex flex-wrap items-center gap-1.5">
        {note.canEdit ? (
          <>
            <Choice n={1} disabled={busy} onClick={() => answer("blood")}>{items.length > 1 ? "All blood" : "Blood"}</Choice>
            <Choice n={2} disabled={busy} onClick={() => answer("urine")}>{items.length > 1 ? "All urine" : "Urine"}</Choice>
            <Choice n={3} disabled={busy} onClick={() => answer("each")}>{items.length > 1 ? "Something else, or mixed" : "Something else"}</Choice>
          </>
        ) : null}
        <Small k="d" onClick={() => setMore(!more)}>{more ? "Less" : "Details"}</Small>
      </span>
      {more ? <ul className="mt-1 flex flex-col gap-2">{items.filter((i) => !ownQuestions(i).length).map(one)}</ul> : null}
    </RowShell>
  );
}

export function MaybeRow({ id, note, place: m, busy, onAdd, onSeen }: { id: string; note: NoteView; place: Maybe; busy: boolean; onAdd: (at: Span, kind: Kind) => void; onSeen: () => void }) {
  const words = wordsAt(note.text, m.name);
  return (
    <RowShell id={id} row="question">
      <p className="text-[14px] leading-snug break-words">
        <Around note={note} at={m.name} />
      </p>
      <p className="text-[13px] leading-snug break-words text-graphite">
        <span className="font-medium text-ink">Maybe an item: {KIND_NAME[m.kind].toLowerCase()}?</span> {m.why}
      </p>
      {note.canEdit ? (
        <span className="flex flex-wrap items-center gap-1.5">
          <Choice n={1} disabled={busy} label={`Add it: ${words}`} onClick={() => onAdd(m.name, m.kind)}>Add it</Choice>
          <Choice n={2} disabled={busy} label={`I looked at it: ${words}`} onClick={onSeen}>I looked at it</Choice>
        </span>
      ) : null}
    </RowShell>
  );
}

export function LooseRow({ id, note, entry: x, busy, onSeen }: { id: string; note: NoteView; entry: Unplaced; busy: boolean; onSeen: () => void }) {
  return (
    <RowShell id={id} row="question">
      <p className="text-[14px] leading-snug break-words">
        <span className="font-medium">Sully&apos;s words: &quot;{x.words}&quot;.</span> <span className="text-graphite">{x.why}</span>
      </p>
      {note.canEdit ? (
        <span>
          <Choice n={1} disabled={busy} label={`I looked at it: ${x.words}`} onClick={onSeen}>I looked at it</Choice>
        </span>
      ) : null}
    </RowShell>
  );
}

/** Nothing goes away: what a person looked at is folded, with the name. */
export function LookedAt({ note }: { note: NoteView }) {
  const seen = [...note.maybe, ...note.unplaced].filter((x) => x.seen);
  if (!seen.length) return null;
  return (
    <details className="rounded-[12px] bg-paper px-3 py-2.5">
      <summary className="cursor-pointer text-[13px] underline-offset-4 hover:underline">Looked at ({seen.length})</summary>
      <ul className="mt-2 flex flex-col gap-1.5 text-[13px] text-graphite">
        {seen.map((x) => (
          <li key={x.id} className="break-words">
            {"words" in x ? `Sully's words: "${x.words}".` : `"${wordsAt(note.text, x.name)}", line ${lineAt(note.lines, x.name)?.n ?? "?"}. ${KIND_NAME[x.kind]}?`} Looked at by {x.seen!.by}.
          </li>
        ))}
      </ul>
    </details>
  );
}
