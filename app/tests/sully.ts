/** Whole runs against a made-up Sully and a made-up RxNav: fetch is replaced, nothing is sent. Run: npx tsx tests/sully.ts */
import { savedM1Call, m1Request } from "../lib/sully";
import type { ApiCall, Note } from "../lib/types";
import { makeNote, moreau } from "./fixtures";
import { check, done, refused, same } from "./harness";
import { scratch } from "./scratch";

const TEXT = "Takes metformin 500 mg BID.\nNo chest pain.\nA1c 7.9 % today.";
type Reply = { status?: number; body?: unknown; finish?: string; down?: boolean };
let special: (label: string) => Reply | undefined = () => undefined;
let rxDown = false;
let sent: string[] = [];
const kindOf = (s: string) => (s.includes("the medicines and the allergies in") ? "medicines" : s.includes("the lab") && s.startsWith("You mark") ? "labs" : /^You mark the (medical )?problems/.test(s) ? "problems" : s.includes('{"lines"') ? "orders" : "other");
globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
  if (String(url).includes("rxnav")) {
    if (rxDown) throw new Error("connection refused");
    const u = decodeURIComponent(String(url));
    const body = u.includes("version") ? { version: "T1" } : u.includes("/rxcui.json") ? { idGroup: { rxnormId: ["6809"] } } : u.includes("properties") ? { properties: { rxcui: "6809", name: "metformin", tty: "IN", suppress: "N" } } : {};
    return new Response(JSON.stringify(body), { status: 200 });
  }
  const [system] = (JSON.parse(String(init.body)) as { messages: { content: string }[] }).messages.map((m) => m.content);
  const kind = kindOf(system);
  sent.push(kind);
  const s = special(kind);
  if (s?.down) throw new Error("connection refused");
  if (s?.status) return new Response(JSON.stringify({ error: { code: "internal", message: "down" } }), { status: s.status });
  const good: Record<string, unknown> = {
    medicines: { items: [{ line: 1, kind: "medicine", words: "metformin", strength: "500 mg", way: "BID", label: "present" }, { line: 1, kind: "medicine", words: "insulin", label: "present" }] },
    labs: { items: [{ line: 3, kind: "lab", words: "A1c", value: "7.9", unit: "%", label: "present" }] },
    problems: { items: [{ line: 2, kind: "problem", words: "chest pain", label: "denied" }] },
    orders: { lines: [] },
    other: { items: [] },
  };
  const content = s?.body !== undefined ? (typeof s.body === "string" ? s.body : JSON.stringify(s.body)) : JSON.stringify(good[kind]);
  return new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: s?.finish ?? "stop" }], usage: { prompt_tokens: 10, completion_tokens: 5 } }), { status: 200 });
}) as typeof fetch;

async function main() {
  const clean = scratch();
  Object.assign(process.env, { SULLY_API_KEY: "test-key", SULLY_ACCOUNT_ID: "test-account", SULLY_API_BASE_URL: "http://127.0.0.1:1" });
  const error = console.error;
  console.error = () => undefined;
  const store = await import("../lib/store");
  const { beginRun, runNote, viewOf } = await import("../lib/pipeline");
  const { confirm } = await import("../lib/decide");
  const { exportJson } = await import("../lib/export");

  let k = 0;
  async function start(m: typeof special): Promise<Note> {
    special = m;
    sent = [];
    const n = makeNote({ id: `t${++k}`, text: TEXT, items: [], readAt: undefined });
    const run = beginRun(n);
    await store.addNote(n);
    await runNote(n.id, run);
    return (await store.getNote(n.id))!;
  }
  let n = await start(() => undefined);
  const words = n.items.map((i) => TEXT.slice(i.name.from, i.name.to));
  same("three items, and a word that is not in the note is no item but is listed", [words, n.unplaced.map((x) => x.words)], [["metformin", "chest pain", "A1c"], ["insulin"]]);
  check("nothing is confirmed, and the export is empty", n.items.every((i) => !i.confirmed) && exportJson(n).items.length === 0 && exportJson(n).counts.notConfirmed === 3);
  check("the second reading gave nothing: every item is unsure, never certain", n.items.every((i) => i.label === "unsure" && i.why));
  same("codes from the lists", n.items.map((i) => i.code?.state), ["one", undefined, "choose"]);
  check("every call is recorded, and no key is in the note", n.calls.filter((c: ApiCall) => c.method === "POST").length === sent.length && !JSON.stringify(n).includes("test-key") && !JSON.stringify(n).includes("test-account"));
  check("the browser does not get the run", !("run" in viewOf(n, moreau)));

  const failures: [string, Reply][] = [["500", { status: 500 }], ["429", { status: 429 }], ["401", { status: 401 }], ["no answer", { down: true }], ["cut off", { finish: "length" }], ["not JSON", { body: "There are no medicines." }], ["empty", { body: "" }], ["the wrong shape", { body: { found: "no" } }]];
  for (const [name, r] of failures) {
    n = await start((kind) => (kind === "medicines" ? r : undefined));
    check(`medicines, ${name}: not checked, and asked one time`, n.notChecked.some((c) => c.what === "medicines and allergies" && c.why) && !n.items.some((i) => i.kind === "medicine") && n.items.length === 2 && sent.filter((x) => x === "medicines").length === 1, [n.notChecked, sent]);
    n = await start(() => r);
    check(`everything, ${name}: M1 has not read this note`, !n.readAt && n.notChecked.length >= 3 && !n.items.length && !n.run, n.notChecked);
  }
  // An empty list is an answer. The page then says that M1 can miss an item.
  n = await start((kind) => (kind === "orders" ? undefined : { body: { items: [] } }));
  check("nothing found is not a failure", Boolean(n.readAt) && !n.notChecked.length && !n.items.length, n.notChecked);

  // The code list is down.
  const { rxnorm } = await import("../lib/codes");
  const { rxnav } = await import("../lib/codes");
  rxDown = true;
  const calls: ApiCall[] = [];
  same("RxNav is down: failed, not \"no code\"", (await rxnorm("aspirin", "", rxnav(calls))).state, "failed");
  check("and the failed request is recorded", calls.some((c) => !c.ok && c.error));
  rxDown = false;

  // Somebody decides while M1 reads again.
  n = await start(() => undefined);
  let run = "";
  await store.updateNote(n.id, (x) => void (run = beginRun(x)));
  await refused("two runs at the same time", 409, () => store.updateNote(n.id, (x) => void beginRun(x)));
  let decided: Promise<unknown> | undefined;
  special = () => void (decided ??= store.updateNote(n.id, (x) => confirm(x, x.items[0].id, { textRev: 1, rev: 1, label: "present", code: "6809" }, moreau)));
  await runNote(n.id, run);
  await decided;
  n = (await store.getNote(n.id))!;
  same("a decision made during a run stays, and nothing is there two times", [n.items.map((i) => Boolean(i.confirmed)), n.items.length], [[true, false, false], 3]);

  // Deleted while M1 reads.
  const gone = makeNote({ id: "gone", text: TEXT, items: [] });
  const goneRun = beginRun(gone);
  await store.addNote(gone);
  special = () => undefined;
  const going = runNote("gone", goneRun);
  await store.deleteNote("gone");
  await going;
  check("a deleted note does not come back", (await store.getNote("gone")) === undefined);
  const call = savedM1Call(m1Request("a", "b", 10), "x", "{}");
  check("a saved call costs nothing and says that it was saved", call.demo && !call.cost);
  console.error = error;
  clean();
  done("sully");
}
void main();
