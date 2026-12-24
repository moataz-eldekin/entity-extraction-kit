/** The list of notes on the first page. */
import { isOpen, isUnsure } from "./items";
import { isRunning, withoutStoppedRun } from "./pipeline";
import type { Note, NoteRow } from "./types";

export function rowsOf(notes: Note[]): NoteRow[] {
  return notes
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((raw) => {
      const n = withoutStoppedRun(raw);
      return { id: n.id, title: n.title, createdAt: n.createdAt, createdBy: n.createdBy.name, sourceName: n.sourceName, running: isRunning(n), notChecked: n.notChecked.length > 0 || n.unread.length > 0 || Boolean(n.changed), open: n.items.filter(isOpen).length, unsure: n.items.filter((i) => isOpen(i) && isUnsure(i)).length, confirmed: n.items.filter((i) => i.confirmed).length };
    });
}
