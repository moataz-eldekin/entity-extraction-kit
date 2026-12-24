import { requireApiUser } from "@/lib/auth";
import { answer, passwordInput, personInput, readJsonBody } from "@/lib/http";
import { createUser } from "@/lib/store";

/** POST /api/people {name, email, role, password}: the admin adds an editor or a clinician. */
export async function POST(request: Request) {
  return answer(async () => {
    await requireApiUser("admin");
    const body = await readJsonBody(request);
    return { user: await createUser(personInput(body), passwordInput(body.password)) };
  });
}
