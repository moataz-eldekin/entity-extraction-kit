import { changeNote, requireApiUser } from "@/lib/auth";
import { codeKey, confirm, correct, newCode, readDraft, remove, sameText, takeBack } from "@/lib/decide";
import { answer, badForm, readJsonBody, Refusal } from "@/lib/http";
import { lookUp } from "@/lib/pipeline";
import { getNote } from "@/lib/store";
import type { ApiCall } from "@/lib/types";

/**
 * PATCH /api/notes/<id>/items/<item> {do, textRev, rev, ...}: one decision about one item.
 *   confirm {label for an unsure item, code: a code of the list or "none"}, back, remove, correct {kind, label, words, line, fields}, codes
 */
export async function PATCH(request: Request, ctx: RouteContext<"/api/notes/[id]/items/[item]">) {
  return answer(async () => {
    await requireApiUser("reviewer");
    const { id, item } = await ctx.params;
    const body = await readJsonBody(request);
    if (body.do === "confirm") return changeNote(id, (n, u) => confirm(n, item, body, u));
    if (body.do === "back") return changeNote(id, (n, u) => takeBack(n, item, body, u));
    if (body.do === "remove") return changeNote(id, (n, u) => remove(n, item, body, u));
    if (body.do !== "correct" && body.do !== "codes") throw badForm("This is not something that the app can do.");

    // These two ask the code list, outside the lock. Everything is checked again inside it.
    const note = await getNote(id);
    const old = note?.items.find((i) => i.id === item);
    if (!note) throw new Refusal(404, { title: "Not found", message: "This note does not exist." });
    sameText(note, body);
    const calls: ApiCall[] = [];
    const draft = body.do === "correct" ? readDraft(note, body, old) : old;
    const same = old && draft && old.code && old.code.state !== "failed" && codeKey(note, old) === codeKey(note, draft);
    const code = same ? old.code : draft && (await lookUp(note.text, draft, calls));
    return changeNote(id, (n, u) => {
      if (body.do === "correct") correct(n, item, body, code, u);
      else newCode(n, item, body, code);
      n.calls.push(...calls);
    });
  });
}
