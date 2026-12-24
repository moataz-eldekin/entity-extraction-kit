"use client";

/** Correct an item, or add one. The words must stand in the note: the server refuses anything else. Typed text stays until it is saved. */
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { Field, Input, Select } from "@/components/ui/Field";
import { asAppError } from "@/lib/client";
import { useDraft } from "@/lib/drafts";
import { FIELD_NAME, KIND_NAME, LABEL_HELP, LABEL_NAME } from "@/lib/items";
import { lineText } from "@/lib/lines";
import { type AppError, type FieldName, FIELDS_OF, type Kind, KINDS, type Label, LABELS, type NoteView, type Span } from "@/lib/types";

export type Values = { kind: Kind | ""; label: Label | ""; line: string; words: string; fields: Partial<Record<FieldName, string>> };
type Props = { note: NoteView; draftKey: string; start: Values; at?: Span; submit: string; onSubmit: (body: Record<string, unknown>) => Promise<void>; onClose: () => void };

export function ItemForm({ note, draftKey, start, at, submit, onSubmit, onClose }: Props) {
  const [draft, setDraft, forget] = useDraft(draftKey, JSON.stringify(start));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError>();
  const v = JSON.parse(draft) as Values;
  const set = (next: Partial<Values>) => setDraft(JSON.stringify({ ...v, ...next }));
  const line = lineText(note, Number(v.line));

  async function send(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await onSubmit({ kind: v.kind, label: v.label, words: v.words, fields: v.fields, ...(at ? { at } : { line: Number(v.line) }) });
      forget(draft);
      onClose();
    } catch (err) {
      setError(asAppError(err));
      setBusy(false);
    }
  }
  const id = (x: string) => `${draftKey}-${x}`;
  return (
    <form onSubmit={send} className="flex flex-col gap-4 rounded-[12px] border border-ink bg-paper p-4">
      {at ? (
        <p className="text-[14px]">
          Words of the note: <strong className="font-medium">&quot;{v.words}&quot;</strong>, line {v.line}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-[90px_1fr]">
          <Field label="Line" htmlFor={id("line")}>
            <Input id={id("line")} inputMode="numeric" value={v.line} onChange={(e) => set({ line: e.target.value })} required autoFocus />
          </Field>
          <Field label="Words, exactly as in the line" htmlFor={id("words")}>
            <Input id={id("words")} value={v.words} onChange={(e) => set({ words: e.target.value })} required />
          </Field>
        </div>
      )}
      {line ? <p className="rounded-[4px] bg-cream p-2 text-[13px] break-words">{line}</p> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="What it is" htmlFor={id("kind")}>
          <Select id={id("kind")} value={v.kind} onChange={(e) => set({ kind: e.target.value as Kind })} required autoFocus={Boolean(at)}>
            <option value="">Choose</option>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_NAME[k]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Label" htmlFor={id("label")} hint={v.label ? LABEL_HELP[v.label] : undefined}>
          <Select id={id("label")} value={v.label} onChange={(e) => set({ label: e.target.value as Label })} required>
            <option value="">Choose</option>
            {LABELS.map((l) => (
              <option key={l} value={l}>
                {LABEL_NAME[l]}
              </option>
            ))}
          </Select>
        </Field>
        {v.kind
          ? FIELDS_OF[v.kind].map((f) => (
              <Field key={f} label={`${FIELD_NAME[f]}, if written`} htmlFor={id(f)}>
                <Input id={id(f)} value={v.fields[f] ?? ""} onChange={(e) => set({ fields: { ...v.fields, [f]: e.target.value } })} />
              </Field>
            ))
          : null}
      </div>
      {error ? <ErrorNotice error={error} /> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? "Saving" : submit}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            forget();
            onClose();
          }}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
