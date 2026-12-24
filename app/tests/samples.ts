/** Demo mode: every sample runs from start to export with no keys and no network. Run: npx tsx tests/samples.ts */
import { isUnsure, questions } from "../lib/items";
import { makeNote, moreau } from "./fixtures";
import { check, done, refused, same } from "./harness";
import { scratch } from "./scratch";

globalThis.fetch = (async (url: string) => {
  throw new Error(`The demo asked the network: ${url}`);
}) as typeof fetch;

async function main() {
  const clean = scratch();
  for (const k of ["SULLY_API_KEY", "SULLY_ACCOUNT_ID"]) delete process.env[k];
  const { getSample, listSamples } = await import("../lib/samples");
  const { cleanText, linesFromText } = await import("../lib/lines");
  const { beginRun, runNote } = await import("../lib/pipeline");
  const { confirm, confirmAll } = await import("../lib/decide");
  const { exportCsv, exportJson } = await import("../lib/export");
  const { readText } = await import("../lib/upload");
  const store = await import("../lib/store");

  const samples = await listSamples();
  same("ten samples", samples.length, 10);
  check("no sample has a made-up address", (await getSample("../held-back/x")) === undefined && (await getSample("")) === undefined);
  for (const s of samples) {
    const text = cleanText((await getSample(s.slug))!.text);
    const note = makeNote({ id: s.slug, text, lines: linesFromText(text), items: [], readAt: undefined });
    const run = beginRun(note);
    await store.addNote(note);
    await runNote(note.id, run);
    let n = (await store.getNote(note.id))!;
    check(`${s.slug}: read in full, from saved answers, with codes`, Boolean(n.readAt) && !n.notChecked.length && n.items.length > 15 && n.calls.every((c) => c.demo) && !n.items.some((i) => i.code?.state === "failed"), [n.notChecked, n.items.length]);
    const twice = n.items.filter((i) => questions(i).length);
    if (twice.length) await refused(`${s.slug}: items with a question cannot be confirmed together`, 409, () => confirmAll(n, { textRev: 1, items: twice.map((i) => ({ id: i.id, rev: i.rev })) }, moreau));
    const clear = n.items.filter((i) => !questions(i).length);
    n = await store.updateNote(n.id, (x) => confirmAll(x, { textRev: 1, items: clear.map((i) => ({ id: i.id, rev: i.rev })) }, moreau));
    const j = exportJson(n);
    check(`${s.slug}: the export has the confirmed ones, word for word, and counts the rest`, j.items.length === clear.length && j.counts.notConfirmed === n.items.length - clear.length && j.items.every((i) => text.slice(i.from, i.to) === i.quote && i.confirmedBy && !(i.code && !i.codeListVersion)) && exportCsv(n).split("\r\n").length === clear.length + 2);
    check(`${s.slug}: no unsure item in it`, !n.items.some((i) => i.confirmed && isUnsure(i)));
    for (const i of n.items.filter((x) => !x.confirmed)) confirm(n, i.id, { textRev: 1, rev: i.rev, ...(isUnsure(i) ? { label: "unsure" } : {}), code: i.code?.options[0]?.code ?? "none" }, moreau);
    same(`${s.slug}: every item can be decided`, exportJson(n).counts.notConfirmed, 0);
  }
  // A note of the reader in demo mode.
  const own = makeNote({ id: "own", items: [], readAt: undefined });
  const run = beginRun(own);
  await store.addNote(own);
  await runNote("own", run);
  const n = (await store.getNote("own"))!;
  check("demo mode, another note: not checked, and it says why", !n.readAt && n.notChecked.length >= 3 && n.notChecked[0].why.includes("no Sully keys"), n.notChecked);

  const file = (b: Buffer | string) => readText(Buffer.from(b as string));
  check("a text file", "text" in file("BP 120/80 µg"));
  check("a file with UTF-16", (readText(Buffer.from("\uFEFFA1c 7", "utf16le")) as { text: string }).text.includes("A1c 7"));
  for (const [name, b] of [["empty", ""], ["only spaces", " \n "], ["a PDF", "%PDF-1.7"], ["a Word file", "PK\u0003\u0004"], ["RTF", "{\\rtf1"], ["zero bytes", "a\0b"], ["broken letters", "a\uFFFDb"]] as const) check(`refused: ${name}`, "problem" in file(b));
  check("refused: another code page", "problem" in readText(Buffer.from([0x35, 0xb5, 0x67])));
  clean();
  done("samples");
}
void main();
