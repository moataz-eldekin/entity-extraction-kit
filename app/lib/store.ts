/**
 * Tiny JSON file store under app/data/ (gitignored). No database to install.
 *
 *   data/accounts.json      the logins (hashed passwords)
 *   data/notes/<id>.json    one file per note (words, items, decisions, log, API calls)
 *
 * Every read-modify-write, and every check that decides if it is allowed, runs inside one lock.
 */
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./config";
import { badForm, Refusal } from "./http";
import { hashPassword } from "./password";
import type { Note, Role, StoredAccount, User } from "./types";

const NOTES_DIR = path.join(DATA_DIR, "notes");
const ACCOUNTS_FILE = path.join(DATA_DIR, "accounts.json");
const SAFE_ID = /^[a-zA-Z0-9-]+$/;

// One lock shared by every route in this Node process.
const holder = globalThis as unknown as { __entityLock?: Promise<unknown> };
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = (holder.__entityLock ?? Promise.resolve()).then(fn, fn);
  holder.__entityLock = next.catch(() => undefined);
  return next;
}
async function readJson<T>(file: string): Promise<T | undefined> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw err;
  }
}
async function writeJson(file: string, value: unknown): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${randomUUID()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(value, null, 1));
  await fs.rename(tmp, file);
}
const notFound = (what: string) => new Refusal(404, { title: "Not found", message: `This ${what} does not exist.` });

// ---------- Accounts ----------

const DEFAULT_PASSWORD = "change-me";
/** First run: one admin (from ADMIN_EMAIL and ADMIN_PASSWORD), two reviewers and a reader. */
function seedAccounts(): StoredAccount[] {
  const createdAt = new Date().toISOString();
  const env = (k: string) => (process.env[k] ?? "").trim();
  if (!env("ADMIN_EMAIL") || !env("ADMIN_PASSWORD")) console.warn("[auth] ADMIN_EMAIL or ADMIN_PASSWORD is not set. The admin is admin@example.com with the default password. Change it.");
  const make = (role: Role, name: string, email: string, password = DEFAULT_PASSWORD): StoredAccount => ({ id: randomUUID(), role, email, name, createdAt, passwordHash: hashPassword(password) });
  return [
    make("admin", "Admin", env("ADMIN_EMAIL").toLowerCase() || "admin@example.com", env("ADMIN_PASSWORD") || DEFAULT_PASSWORD),
    make("reviewer", "Ines Moreau", "moreau@example.com"),
    make("reviewer", "Tariq Bell", "bell@example.com"),
    make("reader", "Lena Fischer", "fischer@example.com"),
  ];
}
async function accountsInLock(): Promise<StoredAccount[]> {
  const existing = await readJson<StoredAccount[]>(ACCOUNTS_FILE);
  if (existing) return existing;
  const seeded = seedAccounts();
  await writeJson(ACCOUNTS_FILE, seeded);
  return seeded;
}
const readAccounts = async () => (await readJson<StoredAccount[]>(ACCOUNTS_FILE)) ?? withLock(accountsInLock);
function toUser({ passwordHash: _hash, ...user }: StoredAccount): User {
  void _hash;
  return user;
}
export async function findAccountByEmail(email: string): Promise<StoredAccount | undefined> {
  const e = email.trim().toLowerCase();
  return (await readAccounts()).find((a) => a.email === e);
}
export async function getUser(id: string): Promise<User | undefined> {
  const a = (await readAccounts()).find((x) => x.id === id);
  return a && toUser(a);
}
export const listUsers = async (): Promise<User[]> => (await readAccounts()).map(toUser);

export function createUser(input: { name: string; email: string; role: Role }, password: string): Promise<User> {
  return withLock(async () => {
    const accounts = await accountsInLock();
    if (accounts.some((a) => a.email === input.email)) throw badForm("An account with that email already exists.", 409);
    const account: StoredAccount = { ...input, id: randomUUID(), createdAt: new Date().toISOString(), passwordHash: hashPassword(password) };
    await writeJson(ACCOUNTS_FILE, [...accounts, account]);
    return toUser(account);
  });
}
export function setPassword(id: string, password: string): Promise<User> {
  return withLock(async () => {
    const accounts = await accountsInLock();
    const a = accounts.find((x) => x.id === id);
    if (!a) throw notFound("account");
    a.passwordHash = hashPassword(password);
    await writeJson(ACCOUNTS_FILE, accounts);
    return toUser(a);
  });
}
/** Removes a login. Notes and decisions stay. The admin account cannot be removed. */
export function deleteUser(id: string): Promise<void> {
  return withLock(async () => {
    const accounts = await accountsInLock();
    const a = accounts.find((x) => x.id === id);
    if (!a) throw notFound("account");
    if (a.role === "admin") throw new Refusal(409, { title: "Not allowed", message: "The admin account cannot be removed." });
    await writeJson(ACCOUNTS_FILE, accounts.filter((x) => x.id !== id));
  });
}

// ---------- Notes ----------

const noteFile = (id: string) => path.join(NOTES_DIR, `${id}.json`);
export async function listNotes(): Promise<Note[]> {
  const files = await fs.readdir(NOTES_DIR).catch(() => [] as string[]);
  const notes = await Promise.all(files.filter((f) => f.endsWith(".json")).map((f) => readJson<Note>(path.join(NOTES_DIR, f))));
  return notes.filter((n): n is Note => Boolean(n));
}
export const getNote = async (id: string): Promise<Note | undefined> => (SAFE_ID.test(id) ? readJson<Note>(noteFile(id)) : undefined);
/** Adds a note. When the same form was sent before and its answer got lost, the note from then is returned and nothing is added. */
export function addNote(note: Note): Promise<{ note: Note; added: boolean }> {
  return withLock(async () => {
    const twin = note.clientKey && (await listNotes()).find((x) => x.clientKey === note.clientKey && x.createdBy.id === note.createdBy.id);
    if (twin) return { note: twin, added: false };
    await writeJson(noteFile(note.id), note);
    return { note, added: true };
  });
}
/** Read, check and write under the lock. `change` throws a Refusal when it is not allowed, and then nothing is written. */
export function updateNote(id: string, change: (note: Note) => void): Promise<Note> {
  return withLock(async () => {
    const note = await getNote(id);
    if (!note) throw notFound("note");
    change(note);
    note.updatedAt = new Date().toISOString();
    note.version += 1;
    await writeJson(noteFile(id), note);
    return note;
  });
}
export function deleteNote(id: string): Promise<void> {
  return withLock(async () => {
    if (!(await getNote(id))) throw notFound("note");
    await fs.rm(noteFile(id), { force: true });
  });
}
