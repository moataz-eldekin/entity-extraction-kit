/** Small helpers shared by the route handlers. */
import { NextResponse } from "next/server";
import type { AppError, Role } from "./types";

export function errorResponse(error: AppError, status = 400): NextResponse {
  return NextResponse.json({ error }, { status });
}

/** Thrown inside the store's lock when a change is not allowed. Nothing is written. */
export class Refusal extends Error {
  constructor(
    public status: number,
    public appError: AppError,
  ) {
    super(appError.message);
  }
}
export const badForm = (message: string, status = 400) => new Refusal(status, { title: "Check the form", message });

/** Runs a route and turns a Refusal into its answer. Any other error is a bug and gives a plain 500. */
export async function answer(fn: () => Promise<unknown>): Promise<NextResponse> {
  try {
    const out = await fn();
    return out instanceof NextResponse ? out : NextResponse.json(out);
  } catch (err) {
    if (err instanceof Refusal) return errorResponse(err.appError, err.status);
    console.error(err);
    return errorResponse({ title: "Something went wrong", message: "The app could not do this. Nothing was changed. Try again." }, 500);
  }
}

export async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw badForm("Send JSON.");
  return body as Record<string, unknown>;
}

/** A text field: trimmed, with a longest length. */
export function textField(raw: unknown, name: string, max: number, required = false): string {
  const t = typeof raw === "string" ? raw.trim() : "";
  if (required && !t) throw badForm(`${name} is empty.`);
  if (t.length > max) throw badForm(`${name} can be at most ${max} characters. It has ${t.length}.`);
  return t;
}

export function personInput(body: Record<string, unknown>): { name: string; email: string; role: Role } {
  const name = textField(body.name, "The name", 80, true);
  const email = textField(body.email, "The email", 120, true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw badForm("Enter a valid email address.");
  if (body.role !== "reviewer" && body.role !== "reader") throw badForm("Choose reviewer or reader.");
  return { name, email, role: body.role };
}

export function passwordInput(raw: unknown): string {
  const p = typeof raw === "string" ? raw : "";
  if (p.length < 8 || p.length > 200) throw badForm("Passwords need 8 to 200 characters.");
  return p;
}
