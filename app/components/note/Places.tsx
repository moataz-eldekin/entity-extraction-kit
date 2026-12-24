"use client";

/** What Sully pointed at and what is not an item. Nothing here goes away before a person has looked at it, and then it is only folded. */
import { Button } from "@/components/ui/Button";
import { KIND_NAME, lineAt } from "@/lib/items";
import { wordsAt } from "@/lib/place";
import type { Kind, Maybe, NoteView, Span, Unplaced } from "@/lib/types";

type Props = { note: NoteView; busy: boolean; onAdd: (at: Span, kind: Kind) => void; onSeen: (id: string) => void };

export function Places({ note, busy, onAdd, onSeen }: Props) {
  const maybe = note.maybe.filter((m) => !m.seen);
  const unplaced = note.unplaced.filter((x) => !x.seen);
  const seen = [...note.maybe, ...note.unplaced].filter((x) => x.seen);
  if (!maybe.length && !unplaced.length && !seen.length) return null;
  const done = (id: string, what: string) => (
    <Button size="sm" variant="secondary" disabled={busy} aria-label={`I looked at it: ${what}`} onClick={() => onSeen(id)}>
      I looked at it
    </Button>
  );
  const place = (m: Maybe) => `"${wordsAt(note.text, m.name)}", line ${lineAt(note.lines, m.name)?.n ?? "?"}. ${KIND_NAME[m.kind]}?`;
  const loose = (x: Unplaced) => `Sully's words: "${x.words}".`;
  return (
    <div className="flex flex-col gap-3 rounded-[16px] border-2 border-dashed border-ink bg-paper p-4 text-[14px]">
      {maybe.length ? (
        <>
          <h3 className="font-medium">Maybe an item ({maybe.length})</h3>
          <p className="text-[13px] text-graphite">M1 pointed at these words, but not clearly enough for the list. Read each line and decide.</p>
          <ul className="flex flex-col gap-3">
            {maybe.map((m) => (
              <li key={m.id} className="flex flex-col gap-1.5">
                <span className="break-words">
                  {place(m)} <span className="text-graphite">{m.why}</span>
                </span>
                {note.canEdit ? (
                  <span className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" aria-label={`Add it: ${wordsAt(note.text, m.name)}`} onClick={() => onAdd(m.name, m.kind)}>
                      Add it
                    </Button>
                    {done(m.id, wordsAt(note.text, m.name))}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {unplaced.length ? (
        <>
          <h3 className="font-medium">Sully pointed at this and the app could not place it ({unplaced.length})</h3>
          <p className="text-[13px] text-graphite">These are not items. The words can be wrong. Look in the note, and add what is there by hand.</p>
          <ul className="flex flex-col gap-3">
            {unplaced.map((x) => (
              <li key={x.id} className="flex flex-col gap-1.5">
                <span className="break-words">
                  {loose(x)} <span className="text-graphite">{x.why}</span>
                </span>
                {note.canEdit ? <span>{done(x.id, x.words)}</span> : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {seen.length ? (
        <details>
          <summary className="cursor-pointer text-[13px] underline-offset-4 hover:underline">Looked at ({seen.length})</summary>
          <ul className="mt-2 flex flex-col gap-1.5 text-[13px] text-graphite">
            {seen.map((x) => (
              <li key={x.id} className="break-words">
                {"words" in x ? loose(x) : place(x)} Looked at by {x.seen!.by}.
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
