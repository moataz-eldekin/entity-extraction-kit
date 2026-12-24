"use client";

/** Change the words of the note. The typed text and the version it started from stay in the browser tab until it is saved. */
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { Textarea } from "@/components/ui/Field";
import { asAppError } from "@/lib/client";
import { useDraft } from "@/lib/drafts";
import type { AppError, NoteView } from "@/lib/types";

export function EditText({ note, draftKey, onSave, onClose }: { note: NoteView; draftKey: string; onSave: (body: { textRev: number; text: string }) => Promise<unknown>; onClose: () => void }) {
  const [draft, setDraft, forget] = useDraft(draftKey, JSON.stringify({ textRev: note.textRev, text: note.text }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError>();
  const v = JSON.parse(draft) as { textRev: number; text: string };
  const old = v.textRev !== note.textRev;
  const close = () => {
    forget();
    onClose();
  };
  async function save() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await onSave(v);
      forget(draft);
      onClose();
    } catch (err) {
      setError(asAppError(err));
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <label htmlFor="note-text" className="text-[14px] font-medium">
        The words of the note
      </label>
      <Textarea id="note-text" rows={18} value={v.text} autoFocus onChange={(e) => setDraft(JSON.stringify({ ...v, text: e.target.value }))} />
      <p className="text-[13px] text-graphite">A confirmation stays only when its line, and what the note says about the same name, did not change. The changed lines are marked as not read until you ask M1 again.</p>
      {old ? (
        <ErrorNotice
          error={{ title: "Somebody changed the note after you started", message: "Your text is still here. Save it in place of the newest note, or start again from the newest one." }}
          action={
            <div className="flex flex-col gap-2">
              <Button size="sm" variant="secondary" onClick={() => setDraft(JSON.stringify({ ...v, textRev: note.textRev }))}>
                Use my text
              </Button>
              <Button size="sm" variant="secondary" onClick={() => forget()}>
                Start again
              </Button>
            </div>
          }
        />
      ) : null}
      {error && !old ? <ErrorNotice error={error} /> : null}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy || old || v.text === note.text} onClick={() => void save()}>
          {busy ? "Saving" : "Save the note"}
        </Button>
        <Button size="sm" variant="secondary" onClick={close}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
