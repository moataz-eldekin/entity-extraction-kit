import { changeNote } from "@/lib/auth";
import { confirmAll } from "@/lib/decide";
import { answer, readJsonBody } from "@/lib/http";

/** POST /api/notes/<id>/confirm {textRev, items: [{id, rev}]}: confirms items that have no open question. An unsure item is refused. */
export async function POST(request: Request, ctx: RouteContext<"/api/notes/[id]/confirm">) {
  return answer(async () => {
    const body = await readJsonBody(request);
    return changeNote((await ctx.params).id, (n, u) => confirmAll(n, body, u));
  });
}
