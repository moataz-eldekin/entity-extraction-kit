import { changeNote } from "@/lib/auth";
import { looked } from "@/lib/decide";
import { answer, readJsonBody } from "@/lib/http";

/** POST /api/notes/<id>/seen {textRev, id}: a person looked at a place, or at words without a place, that Sully pointed at. */
export async function POST(request: Request, ctx: RouteContext<"/api/notes/[id]/seen">) {
  return answer(async () => {
    const body = await readJsonBody(request);
    return changeNote((await ctx.params).id, (n, u) => looked(n, body, u));
  });
}
