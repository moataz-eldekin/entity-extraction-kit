import { changeNote, requireApiUser } from "@/lib/auth";
import { changeText } from "@/lib/decide";
import { answer, readJsonBody, Refusal } from "@/lib/http";
import { viewOf } from "@/lib/pipeline";
import { deleteNote, getNote } from "@/lib/store";

type Ctx = RouteContext<"/api/notes/[id]">;

/** GET /api/notes/<id>: the note as it is now. */
export async function GET(_request: Request, ctx: Ctx) {
  return answer(async () => {
    const user = await requireApiUser();
    const note = await getNote((await ctx.params).id);
    if (!note) throw new Refusal(404, { title: "Not found", message: "This note does not exist. Somebody may have deleted it." });
    return { note: viewOf(note, user) };
  });
}

/** PUT /api/notes/<id> {textRev, text}: new words for the note. After any change, every item has to be confirmed again. */
export async function PUT(request: Request, ctx: Ctx) {
  return answer(async () => {
    const body = await readJsonBody(request);
    return changeNote((await ctx.params).id, (n, u) => changeText(n, body, u));
  });
}

/** DELETE /api/notes/<id>: the note with every decision. */
export async function DELETE(_request: Request, ctx: Ctx) {
  return answer(async () => {
    await requireApiUser("reviewer");
    await deleteNote((await ctx.params).id);
    return { deleted: true };
  });
}
