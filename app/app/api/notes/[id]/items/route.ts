import { changeNote, requireApiUser } from "@/lib/auth";
import { add, readDraft, sameText } from "@/lib/decide";
import { answer, readJsonBody, Refusal } from "@/lib/http";
import { lookUp } from "@/lib/pipeline";
import { getNote } from "@/lib/store";
import type { ApiCall } from "@/lib/types";

/** POST /api/notes/<id>/items {textRev, kind, label, words, at or line, fields, key}: a person adds an item. Its words must stand in the note. */
export async function POST(request: Request, ctx: RouteContext<"/api/notes/[id]/items">) {
  return answer(async () => {
    await requireApiUser("reviewer");
    const { id } = await ctx.params;
    const body = await readJsonBody(request);
    const note = await getNote(id);
    if (!note) throw new Refusal(404, { title: "Not found", message: "This note does not exist." });
    sameText(note, body);
    // The code list is asked outside the lock. Everything is checked again inside it.
    const calls: ApiCall[] = [];
    const code = await lookUp(note.text, readDraft(note, body), calls);
    return changeNote(id, (n, u) => {
      add(n, body, code, u);
      n.calls.push(...calls);
    });
  });
}
