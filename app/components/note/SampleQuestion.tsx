"use client";

/** One question for a block of lab lines: blood or urine? The code depends on it, a lab name does not say it, and so a person does. */
import { Button } from "@/components/ui/Button";
import { fieldsOf, itemWords, lineAt } from "@/lib/items";
import { lineText } from "@/lib/lines";
import type { Item, NoteView, Sample } from "@/lib/types";

export function SampleQuestion({ note, items, busy, answer }: { note: NoteView; items: Item[]; busy: boolean; answer: (is: Sample) => void }) {
  const lines = [...new Set(items.map((i) => lineAt(note.lines, i.name)?.n ?? 0))];
  const one = items.length === 1;
  return (
    <section aria-label="What was tested" className="flex flex-col gap-3 rounded-[16px] border-2 border-ink bg-paper p-4 text-[14px]">
      <h3 className="font-medium">{one ? "Is this a blood test?" : `Are these ${items.length} blood tests?`}</h3>
      <p className="break-words">{items.map((i) => [itemWords(note.text, i), ...fieldsOf(note.text, i).filter(([f]) => f === "value" || f === "unit").map(([, w]) => w)].join(" ")).join(", ")}</p>
      <ul className="flex flex-col gap-1 text-[13px] text-graphite">
        {lines.map((n) => (
          <li key={n} className="break-words">
            Line {n}: &quot;{lineText(note, n)}&quot;
          </li>
        ))}
      </ul>
      <p className="text-[13px] text-graphite">The names do not say what was tested, and blood and urine have different LOINC codes. Read the lines and what stands above them.</p>
      {note.canEdit ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => answer("blood")}>
            {one ? "Yes, blood" : "Yes, all blood"}
          </Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => answer("urine")}>
            {one ? "No, urine" : "No, all urine"}
          </Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => answer("each")}>
            {one ? "Something else" : "Something else, or mixed"}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
