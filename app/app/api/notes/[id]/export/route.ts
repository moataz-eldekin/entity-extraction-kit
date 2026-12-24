import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { exportCsv, exportJson } from "@/lib/export";
import { answer, badForm, Refusal } from "@/lib/http";
import { getNote } from "@/lib/store";

/** GET /api/notes/<id>/export?format=json|csv: confirmed items only, as they are at this moment. */
export async function GET(request: Request, ctx: RouteContext<"/api/notes/[id]/export">) {
  return answer(async () => {
    await requireApiUser();
    const note = await getNote((await ctx.params).id);
    if (!note) throw new Refusal(404, { title: "Not found", message: "This note does not exist." });
    const format = new URL(request.url).searchParams.get("format");
    if (format !== "json" && format !== "csv") throw badForm("Use format=json or format=csv.");
    const body = format === "json" ? `${JSON.stringify(exportJson(note), null, 2)}\n` : exportCsv(note);
    return new NextResponse(body, { headers: { "Content-Type": format === "json" ? "application/json; charset=utf-8" : "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="note-${note.id.slice(0, 8)}.${format}"`, "Cache-Control": "no-store" } });
  });
}
