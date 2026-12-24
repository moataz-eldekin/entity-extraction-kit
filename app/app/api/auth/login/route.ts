import { NextResponse } from "next/server";
import { answer, readJsonBody, Refusal } from "@/lib/http";
import { verifyPassword } from "@/lib/password";
import { createSessionToken, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/session";
import { findAccountByEmail } from "@/lib/store";

/** POST /api/auth/login {email, password}: sets the signed, httpOnly session cookie. */
export async function POST(request: Request) {
  return answer(async () => {
    const body = await readJsonBody(request);
    const account = await findAccountByEmail(String(body.email ?? ""));
    if (!account || !verifyPassword(String(body.password ?? ""), account.passwordHash)) throw new Refusal(401, { title: "Could not log in", message: "The email or password is not right." });
    const res = NextResponse.json({ role: account.role });
    res.cookies.set(SESSION_COOKIE, createSessionToken(account.id), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_MAX_AGE });
    return res;
  });
}
