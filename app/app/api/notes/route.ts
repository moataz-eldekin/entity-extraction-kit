import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { isDemoMode, MAX_FILE_BYTES, MAX_NOTE } from "@/lib/config";
import { answer, badForm, Refusal, textField } from "@/lib/http";
import { cleanText, linesFromText } from "@/lib/lines";
import { beginRun, runNote } from "@/lib/pipeline";
import { rowsOf } from "@/lib/rows";
import { getSample } from "@/lib/samples";
import { addNote, listNotes } from "@/lib/store";
import type { Note } from "@/lib/types";
import { readText } from "@/lib/upload";

export const maxDuration = 300;

/** GET /api/notes: the list on the first page. */
export async function GET() {
  return answer(async () => {
    await requireApiUser();
    return { notes: rowsOf(await listNotes()) };
  });
}

/**
 * POST /api/notes (form data): adds a note and starts the run. Answers at once; the page then reads the note until it is done.
 *   sample  or  title, allowed ("yes"), and one of: text, file (.txt)
 *   key: names this form, so a form that is sent again after a lost answer never adds a second note
 */
export async function POST(request: Request) {
  return answer(async () => {
    const user = await requireApiUser("reviewer");
    const form = await request.formData().catch(() => {
      throw badForm("The form did not arrive in full. Add the note again.");
    });
    const now = new Date().toISOString();
    const note: Note = {
      id: randomUUID(),
      clientKey: String(form.get("key") ?? "").slice(0, 80) || undefined,
      createdAt: now,
      updatedAt: now,
      version: 1,
      demo: isDemoMode(),
      title: "",
      sourceName: "",
      createdBy: { id: user.id, name: user.name },
      text: "",
      textRev: 1,
      lines: [],
      items: [],
      maybe: [],
      orders: [],
      unplaced: [],
      notChecked: [],
      unread: [],
      log: [{ at: now, by: user.name, byId: user.id, what: "Added the note" }],
      calls: [],
    };
    const slug = String(form.get("sample") ?? "");
    if (slug) {
      const sample = await getSample(slug);
      if (!sample) throw badForm("Choose a sample.");
      Object.assign(note, { sample: slug, title: sample.title, sourceName: "Made-up sample", text: cleanText(sample.text) });
    } else {
      note.title = textField(form.get("title"), "The title", 100, true);
      if (form.get("allowed") !== "yes") throw badForm("Confirm that you may use this note here.");
      note.allowed = { by: user.name, at: now };
      const file = form.get("file");
      if (file instanceof File) {
        if (file.size > MAX_FILE_BYTES) throw new Refusal(413, { title: "This file is too large", message: `A note can be at most ${MAX_NOTE} characters. This file has ${Math.round(file.size / 1000)} KB.` });
        const read = readText(Buffer.from(await file.arrayBuffer()));
        if ("problem" in read) throw new Refusal(400, { title: "This file cannot be used", message: read.problem });
        note.text = cleanText(read.text);
        note.sourceName = file.name.slice(0, 120);
      } else {
        note.text = cleanText(String(form.get("text") ?? ""));
        note.sourceName = "Pasted text";
      }
    }
    if (!note.text) throw badForm("The note is empty. Paste it, or add a .txt file.");
    if (note.text.length > MAX_NOTE) throw badForm(`The note can be at most ${MAX_NOTE} characters. It has ${note.text.length}. Cut it into parts.`);
    note.lines = linesFromText(note.text);
    const runId = beginRun(note);
    const { note: saved, added } = await addNote(note);
    if (added) after(() => runNote(note.id, runId));
    return { id: saved.id };
  });
}
