import { requireApiUser } from "@/lib/auth";
import { answer, passwordInput, readJsonBody } from "@/lib/http";
import { deleteUser, setPassword } from "@/lib/store";

/** PATCH /api/people/<id> {password}: sets a new password. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/people/[id]">) {
  return answer(async () => {
    await requireApiUser("admin");
    return { user: await setPassword((await ctx.params).id, passwordInput((await readJsonBody(request)).password)) };
  });
}

/** DELETE /api/people/<id>: removes the login. Handouts and visits stay. */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/people/[id]">) {
  return answer(async () => {
    await requireApiUser("admin");
    await deleteUser((await ctx.params).id);
    return { deleted: true };
  });
}
