/**
 * Who is logged in, and what they may do.
 *   admin      manages accounts, and reads every note
 *   reviewer   adds notes, decides on items, changes and deletes notes
 *   reader     reads every note and exports what is confirmed
 */
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Refusal } from "./http";
import { viewOf, withoutStoppedRun } from "./pipeline";
import { readSessionToken, SESSION_COOKIE } from "./session";
import { getUser, updateNote } from "./store";
import type { Note, NoteView, Role, User } from "./types";

export async function getCurrentUser(): Promise<User | null> {
  const id = readSessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  return id ? ((await getUser(id)) ?? null) : null;
}
/** For pages: goes to the login page, or home when the role is not allowed. */
export async function requirePageUser(...roles: Role[]): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (roles.length && !roles.includes(user.role)) redirect("/");
  return user;
}
/** For API routes: throws a Refusal (401 or 403). */
export async function requireApiUser(...roles: Role[]): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw new Refusal(401, { title: "Please log in", message: "Your session has ended. Log in again in another tab, then come back here. Your text is still on this page." });
  if (roles.length && !roles.includes(user.role)) throw new Refusal(403, { title: "Not allowed", message: "Your account cannot do this." });
  return user;
}
/** Every change of a note by a person. */
export async function changeNote(id: string, change: (n: Note, u: User) => void): Promise<{ note: NoteView }> {
  const user = await requireApiUser("reviewer");
  const note = await updateNote(id, (n) => {
    Object.assign(n, withoutStoppedRun(n)); // work that a restart ended is not "still going"
    change(n, user);
  });
  return { note: viewOf(note, user) };
}
