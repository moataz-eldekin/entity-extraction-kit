import { after } from "next/server";
import { changeNote } from "@/lib/auth";
import { log, sameText } from "@/lib/decide";
import { answer, readJsonBody } from "@/lib/http";
import { beginRun, runNote } from "@/lib/pipeline";

export const maxDuration = 300;

/** POST /api/notes/<id>/ask {textRev}: M1 reads the note again. Billable. What a person decided or added stays. */
export async function POST(request: Request, ctx: RouteContext<"/api/notes/[id]/ask">) {
  return answer(async () => {
    const { id } = await ctx.params;
    const body = await readJsonBody(request);
    let runId = "";
    const out = await changeNote(id, (n, u) => {
      sameText(n, body);
      runId = beginRun(n);
      log(n, u, "Asked M1 to read the note again");
    });
    after(() => runNote(id, runId));
    return out;
  });
}
