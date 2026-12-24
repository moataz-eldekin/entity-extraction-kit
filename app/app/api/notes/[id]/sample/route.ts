import { changeNote } from "@/lib/auth";
import { setSample } from "@/lib/decide";
import { answer, readJsonBody } from "@/lib/http";

/** POST /api/notes/<id>/sample {textRev, is: "blood"|"urine"|"each", items: [{id, rev}]}: what was tested, for a block of lab lines. */
export async function POST(request: Request, ctx: RouteContext<"/api/notes/[id]/sample">) {
  return answer(async () => {
    const body = await readJsonBody(request);
    return changeNote((await ctx.params).id, (n, u) => setSample(n, body, u));
  });
}
