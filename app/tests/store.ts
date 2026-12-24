/** The store and its lock, in a scratch folder. Nothing is sent. Run: npx tsx tests/store.ts */
import { check, done, refused, same } from "./harness";
import { bell, makeNote, moreau } from "./fixtures";
import { scratch } from "./scratch";

async function main() {
  const clean = scratch();
  for (const k of ["SULLY_API_KEY", "SULLY_ACCOUNT_ID", "ADMIN_EMAIL", "ADMIN_PASSWORD"]) delete process.env[k];
  const store = await import("../lib/store");
  const { confirm, remove, takeBack, changeText } = await import("../lib/decide");
  const { rowsOf } = await import("../lib/rows");
  const { verifyPassword } = await import("../lib/password");

  const users = await store.listUsers();
  same("the first logins", users.map((u) => u.role), ["admin", "reviewer", "reviewer", "reader"]);
  check("a user never carries the password", users.every((u) => !("passwordHash" in u)));
  await refused("the same email again", 409, () => store.createUser({ name: "x", email: "bell@example.com", role: "reader" }, "12345678"));
  await refused("the admin stays", 409, () => store.deleteUser(users[0].id));
  await store.setPassword(users[1].id, "a new password");
  check("a new password works, the old one does not", verifyPassword("a new password", (await store.findAccountByEmail("MOREAU@example.com "))!.passwordHash) && !verifyPassword("change-me", (await store.findAccountByEmail("moreau@example.com"))!.passwordHash));

  const twins = await Promise.all([1, 2, 3].map((i) => store.addNote(makeNote({ id: `twin${i}`, clientKey: "k" }))));
  same("the same form three times: one note", [twins.filter((t) => t.added).length, (await store.listNotes()).length], [1, 1]);
  await store.addNote(makeNote());
  for (const id of ["../accounts", "__proto__", "", "a/b", "n1.json"]) check(`no note with the name ${id || "(empty)"}`, (await store.getNote(id)) === undefined);
  await refused("a note that does not exist", 404, () => store.updateNote("nope", () => undefined));

  // Two people press at the same time, from the same page.
  const saw = { textRev: 1, rev: 1, code: "6809" };
  const race = await Promise.allSettled([store.updateNote("n1", (n) => confirm(n, "met", saw, moreau)), store.updateNote("n1", (n) => remove(n, "met", saw, bell))]);
  same("one wins, the other one is told", race.map((r) => r.status).sort(), ["fulfilled", "rejected"]);
  check("and is told who it was", String((race.find((r) => r.status === "rejected") as PromiseRejectedResult).reason.message).includes("Ines Moreau"));
  // Different items at the same time: both are kept.
  await Promise.all([store.updateNote("n1", (n) => confirm(n, "pain", { textRev: 1, rev: 1 }, moreau)), store.updateNote("n1", (n) => confirm(n, "cancer", { textRev: 1, rev: 1 }, bell))]);
  let n = (await store.getNote("n1"))!;
  same("different items: both are kept", n.items.filter((i) => i.confirmed).map((i) => i.id), ["met", "pain", "cancer"]);
  // A confirmation and a change of the words at the same time never leave a confirmation on words that nobody saw.
  await store.updateNote("n1", (x) => takeBack(x, "met", { textRev: 1, rev: 2 }, moreau));
  const both = await Promise.allSettled([store.updateNote("n1", (x) => changeText(x, { textRev: 1, text: x.text.replace("Takes", "Stopped") }, bell)), store.updateNote("n1", (x) => confirm(x, "met", { textRev: 1, rev: 3, code: "6809" }, moreau))]);
  n = (await store.getNote("n1"))!;
  same("words changed first: the confirmation is refused", [both.map((b) => b.status), Boolean(n.items.find((i) => i.id === "met")!.confirmed)], [["fulfilled", "rejected"], false]);
  const version = n.version;
  await refused("a refused change", 409, () => store.updateNote("n1", (x) => confirm(x, "met", { textRev: 1, rev: 1 }, moreau)));
  same("writes nothing", (await store.getNote("n1"))!.version, version);
  same("the list counts: after a change nothing is confirmed, and the note is not checked", ((r) => [r.confirmed, r.notChecked])(rowsOf(await store.listNotes()).find((r) => r.id === "n1")!), [0, true]);
  await store.deleteNote("n1");
  check("deleted", (await store.getNote("n1")) === undefined);
  await refused("delete again", 404, () => store.deleteNote("n1"));
  clean();
  done("store");
}
void main();
