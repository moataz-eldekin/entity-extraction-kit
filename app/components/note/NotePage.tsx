"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { LocalTime } from "@/components/LocalDay";
import { NoAnswer } from "@/components/NoAnswer";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClass } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { api, asAppError, postJson, sendJson } from "@/lib/client";
import { formKey, useDraft } from "@/lib/drafts";
import { asksSample, isOpen, isUnsure, KIND_TAG, lineAt, NOT_CHECKED, ownQuestions, progress, questionGroups, questions, type Row } from "@/lib/items";
import { useFocusAfter, useLive } from "@/lib/live";
import { wordsAt } from "@/lib/place";
import { type AppError, type Item, type Kind, KINDS, type NoteView, type Span } from "@/lib/types";
import { ApiCallsPanel } from "./ApiCallsPanel";
import { EditText } from "./EditText";
import { ItemCard } from "./ItemCard";
import { ItemForm, type Values } from "./ItemForm";
import { ItemRow } from "./ItemRow";
import { TINT } from "./kinds";
import { NoteText } from "./NoteText";
import { BlockRow, LookedAt, LooseRow, MaybeRow } from "./OtherRows";
import { rowKeys } from "./RowParts";

const read = (a: unknown) => (a as { note: NoteView }).note;
const newer = (next: NoteView, now: NoteView) => next.version >= now.version;
const every = (n: NoteView) => (n.running ? 1500 : undefined);
type Part = "open" | "confirmed" | "removed";
const partOf = (i: Item): Part => (i.confirmed ? "confirmed" : i.removed ? "removed" : "open");

export function NotePage({ initial, userId }: { initial: NoteView; userId: string }) {
  const router = useRouter();
  const url = `/api/notes/${initial.id}`;
  const { data: note, checked, problem, gone, save } = useLive(url, initial, read, { newer, every });
  const [selected, setSelected] = useState<string>();
  const [part, setPart] = useState<Part>("open");
  const [adding, setAdding] = useDraft(`${userId}:${initial.id}:adding`);
  const [editing, setEditing] = useDraft(`${userId}:${initial.id}:editing`);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<AppError>();
  /** Saves of single items. They are kept here, so a save that fails is still told after its card was out of sight. */
  const [work, setWork] = useState<Record<string, { busy: string; error?: AppError }>>({});
  /** What to bring into view after the next drawing: "item-..." or "mark-...". */
  const goTo = useRef<string>(undefined);
  /** The row that was just answered, the part of the list where it stood, and the row after it. */
  const next = useRef<{ after: string; row?: string; id?: string }>(undefined);
  const leave = (after: string) => {
    const all = [...document.querySelectorAll<HTMLElement>("[data-row]")];
    const at = all.findIndex((x) => x.id === after);
    next.current = { after, row: all[at]?.dataset.row, id: (all[at + 1] ?? all[at - 1])?.id };
  };
  /** Draws again also when the selected item stays the same. */
  const [, draw] = useReducer((n: number) => n + 1, 0);
  const heading = useFocusAfter<HTMLHeadingElement>(Boolean(busy), Boolean(adding));

  useEffect(() => {
    // The card of a decided item leaves the list. The keyboard goes on at the next card, and not at the top of the page.
    const old = next.current && document.getElementById(next.current.after);
    if (next.current && (!old || old.dataset.row !== next.current.row)) {
      const lost = !document.activeElement || document.activeElement === document.body;
      const el = (next.current.id && document.getElementById(next.current.id)) || heading.current;
      next.current = undefined;
      if (lost) el?.focus();
    }
    if (!goTo.current) return;
    const el = document.getElementById(goTo.current);
    if (!el) return;
    goTo.current = undefined;
    el.scrollIntoView({ block: "center" });
    el.focus({ preventScroll: true });
  });

  const select = (id: string) => {
    const item = note.items.find((i) => i.id === id);
    if (!item) return;
    setPart(partOf(item));
    setSelected(id);
    // A lab value that only waits for "what was tested" has no row of its own. Its question is the one of its block.
    const block = asksSample(item) && !ownQuestions(item).length && !document.getElementById(`item-${id}`) ? questionGroups(note).flatMap((g) => g.rows).find((r) => r.is === "block" && r.items.some((i) => i.id === id)) : undefined;
    goTo.current = block?.id ?? `item-${id}`;
    draw();
  };
  const show = (id: string) => {
    setSelected(id);
    goTo.current = note.items.find((i) => i.id === id)?.removed ? `line-${lineAt(note.lines, note.items.find((i) => i.id === id)!.name)?.n}` : `mark-${id}`;
    draw();
  };
  const startAdding = useCallback((at?: Span, kind: Kind | "" = "") => setAdding(JSON.stringify({ at, kind, textRev: note.textRev })), [setAdding, note.textRev]);
  const onAdd = useCallback((at: Span) => startAdding(at), [startAdding]);

  async function act(name: string, fn: () => Promise<unknown>) {
    if (busy) return;
    setBusy(name);
    setError(undefined);
    try {
      await save(fn);
    } catch (err) {
      setError(asAppError(err));
    } finally {
      setBusy("");
    }
  }
  async function actOn(i: Item, name: string, body: Record<string, unknown>) {
    if (work[i.id]?.busy) return;
    const set = (w: { busy: string; error?: AppError }) => setWork((all) => ({ ...all, [i.id]: w }));
    set({ busy: name });
    leave(`item-${i.id}`);
    try {
      await save(() => sendJson(`${url}/items/${i.id}`, "PATCH", { ...body, textRev: note.textRev, rev: i.rev }));
      set({ busy: "" });
    } catch (err) {
      set({ busy: "", error: asAppError(err) });
    }
  }
  async function removeNote() {
    if (!window.confirm("Delete this note with every decision? This cannot be undone.")) return;
    setBusy("delete");
    setError(undefined);
    try {
      await api(url, { method: "DELETE" });
      router.push("/");
    } catch (err) {
      setError(asAppError(err));
      setBusy("");
    }
  }

  if (gone) return <NoAnswer problem={problem!} gone />;
  const { items, textRev, canEdit } = note;
  const count = { open: items.filter(isOpen).length, confirmed: items.filter((i) => i.confirmed).length, removed: items.filter((i) => i.removed).length };
  const ready = items.filter((i) => isOpen(i) && !questions(i).length);
  const unsure = items.filter((i) => isOpen(i) && isUnsure(i)).length;
  const form = adding ? (JSON.parse(adding) as { at?: Span; kind: Kind | ""; textRev: number }) : undefined;
  // Selected words are a place in the text as it was. After a change of the note they are typed again.
  const at = form?.textRev === textRev ? form?.at : undefined;
  const blank: Values = { kind: form?.kind ?? "", label: "", line: at ? String(lineAt(note.lines, at)?.n ?? "") : "", words: at ? wordsAt(note.text, at) : "", fields: {} };
  const addKey = `${userId}:${note.id}:add:${at ? `${at.from}-${at.to}-${textRev}` : "typed"}`;
  const waiting = items.filter((i) => asksSample(i) && !ownQuestions(i).length);
  const listed = items.filter((i) => partOf(i) === part);
  const notChecked = [...note.notChecked, ...(note.unread.length ? [{ what: `changed ${note.unread.length === 1 ? "line" : "lines"} ${note.unread.join(", ")}`, why: "The words are newer than what M1 read." }] : note.changed ? [{ what: "the changed note", why: "Words were taken out, or a part was not read, after the last change." }] : [])];
  const places = [...note.maybe, ...note.unplaced].filter((x) => !x.seen).length;
  const again = items.filter((i) => isOpen(i) && i.again).length;
  const missed = items.filter((i) => i.confirmed && i.missed).length;
  const groups = questionGroups(note);
  const { answered, all } = progress(note);
  const row = (i: Item) => <ItemRow key={i.id} {...cardOf(i)} />;
  const cardOf = (i: Item) => ({ note, item: i, checked, selected: selected === i.id, userId, busy: work[i.id]?.busy ?? "", error: work[i.id]?.error, act: (name: string, body: Record<string, unknown>) => void actOn(i, name, body), onSelect: () => setSelected(i.id), onShow: () => show(i.id), send: (body: Record<string, unknown>) => (leave(`item-${i.id}`), save(() => sendJson(`${url}/items/${i.id}`, "PATCH", { ...body, textRev }))) });
  const wait = Boolean(busy) || note.running;
  const looked = (id: string) => {
    leave(`place-${id}`);
    void act("seen", () => postJson(`${url}/seen`, { textRev, id }));
  };
  const question = (r: Row) => {
    if (r.is === "item") return row(r.item);
    if (r.is === "maybe") return <MaybeRow key={r.id} id={r.id} note={note} place={r.place} busy={wait} onAdd={startAdding} onSeen={() => looked(r.place.id)} />;
    if (r.is === "loose") return <LooseRow key={r.id} id={r.id} note={note} entry={r.entry} busy={wait} onSeen={() => looked(r.entry.id)} />;
    return (
      <BlockRow
        key={r.id}
        id={r.id}
        note={note}
        items={r.items}
        one={row}
        busy={wait}
        answer={(is) => {
          leave(r.id);
          void act("sample", () => postJson(`${url}/sample`, { textRev, is, items: r.items.map((i) => ({ id: i.id, rev: i.rev })) }));
        }}
      />
    );
  };

  return (
    <div className="flex flex-1 flex-col">
      <section className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-6 pt-8 pb-8">
        <Link href="/" className="text-[14px] underline-offset-4 hover:underline">
          All notes
        </Link>
        <h1 className="font-serif text-[32px] leading-[1.15] tracking-[-0.03em] break-words md:text-[40px]">{note.title}</h1>
        <p className="text-[14px] break-words text-graphite">
          {note.sourceName}. Added <LocalTime iso={note.createdAt} /> by {note.createdBy.name}.{note.demo && note.sample ? " M1's answers for this sample are saved from a live run." : ""}
        </p>
        <div className="flex flex-wrap items-center gap-2" aria-live="polite">
          {note.running ? (
            <Badge tone="outline">
              <LoaderCircle aria-hidden className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
              M1 is reading. This takes about half a minute
            </Badge>
          ) : null}
          <Badge>{count.open} to decide</Badge>
          {unsure ? <Badge tone="outline">{unsure} unsure</Badge> : null}
          {again ? <Badge tone="outline">{again} to confirm again</Badge> : null}
          {places ? <Badge tone="outline">{places} more {places === 1 ? "place" : "places"} to look at</Badge> : null}
          {missed ? <Badge tone="outline">{missed} confirmed, not found in the last reading</Badge> : null}
          <Badge tone={checked && count.confirmed ? "sky" : "fog"}>{checked ? `${count.confirmed} confirmed` : "Checking..."}</Badge>
          <a href="#export" className="text-[14px] underline underline-offset-4">
            Go to the export
          </a>
        </div>
        {problem ? <NoAnswer problem={problem} /> : null}
        {!note.running && notChecked.length ? (
          <div role="alert" className="flex flex-col gap-2 rounded-[16px] border-2 border-ink p-5">
            <p className="text-[16px] font-medium">{NOT_CHECKED}</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-[14px]">
              {notChecked.map((c) => (
                <li key={c.what}>
                  {c.what[0].toUpperCase() + c.what.slice(1)}. <span className="text-graphite">{c.why}</span>
                </li>
              ))}
            </ul>
            {canEdit ? (
              <div>
                <Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => void act("ask", () => postJson(`${url}/ask`, { textRev }))}>
                  {busy === "ask" ? "Asking" : "Ask M1 to read the note again"}
                </Button>
                {note.demo ? null : <span className="ml-3 text-[13px] text-graphite">Costs about 2 cents. Your decisions stay on the cards.</span>}
              </div>
            ) : null}
          </div>
        ) : null}
        {error ? <ErrorNotice error={error} /> : null}
      </section>

      <section className="flex-1 bg-cream">
        <div className="mx-auto grid w-full max-w-[1200px] gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_440px] lg:items-start">
          <div className="flex min-w-0 flex-col gap-5 rounded-[16px] bg-paper p-4 md:p-6 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[20px] font-medium">The note</h2>
              {canEdit && !editing ? (
                <Button size="sm" variant="secondary" disabled={note.running} onClick={() => setEditing("yes")}>
                  Change the note
                </Button>
              ) : null}
            </div>
            {editing && canEdit ? (
              <EditText note={note} draftKey={`${userId}:${note.id}:text`} onSave={(body) => save(() => sendJson(url, "PUT", body))} onClose={() => setEditing("")} />
            ) : (
              <>
                <p className="flex flex-wrap items-center gap-1.5 text-[12px] text-graphite">
                  {KINDS.map((k) => (
                    <span key={k} className={`rounded-[4px] px-1.5 py-0.5 ${TINT[k]}`}>
                      {KIND_TAG[k]}
                    </span>
                  ))}
                  <span className="rounded-[4px] px-1.5 py-0.5 outline-2 outline-offset-1 outline-ink outline-dashed">unsure</span>
                  <span className="basis-full">{canEdit ? "Click a marked item to see it in the list. Select words in the note to add an item." : "Click a marked item to see it in the list."}</span>
                </p>
                <NoteText note={note} checked={checked} selected={selected} onSelect={select} onAdd={canEdit ? onAdd : undefined} />
              </>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 ref={heading} tabIndex={-1} className="text-[20px] font-medium">
                Items
              </h2>
              {canEdit && !form ? (
                <Button size="sm" variant="secondary" onClick={() => startAdding()}>
                  Add an item
                </Button>
              ) : null}
            </div>
            {form && canEdit ? (
              <ItemForm
                key={addKey}
                note={note}
                draftKey={addKey}
                start={blank}
                at={at}
                submit="Add the item"
                onSubmit={async (body) => {
                  const key = formKey(`${addKey}:key`, JSON.stringify(body));
                  await save(() => postJson(`${url}/items`, { ...body, textRev, key }));
                  setPart("open");
                  setSelected(key);
                  goTo.current = `item-${key}`;
                }}
                onClose={() => setAdding("")}
              />
            ) : null}
            <div role="group" aria-label="Which items to show" className="flex flex-wrap gap-2">
              {(["open", "confirmed", "removed"] as Part[]).map((p) => (
                <button key={p} type="button" aria-pressed={part === p} onClick={() => setPart(p)} className={`rounded-full border px-4 py-2 text-[14px] ${part === p ? "border-ink bg-ink text-paper" : "border-fog bg-paper"}`}>
                  {{ open: "To decide", confirmed: "Confirmed", removed: "Removed" }[p]} ({p === "confirmed" && !checked ? "..." : count[p]})
                </button>
              ))}
            </div>
            {part === "open" ? (
              <div onKeyDown={rowKeys} className="flex flex-col gap-5">
                {all ? (
                  <section aria-labelledby="questions" className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 id="questions" className="text-[16px] font-medium">
                          Questions
                        </h3>
                        <p role="status" className="text-[14px]">
                          {answered} of {all} answered
                        </p>
                      </div>
                      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-fog">
                        <div className="h-full bg-ink" style={{ width: `${(100 * answered) / all}%` }} />
                      </div>
                      {canEdit && groups.length ? <p className="text-[12px] text-graphite">Keys, when a question has the focus: up and down to move, a number to answer, D for details, C to correct, L to see the line. An answer can open a new question.</p> : null}
                    </div>
                    {groups.map((g) => (
                      <section key={g.name} aria-label={`Questions: ${g.name}`} className="flex flex-col gap-2">
                        <h4 className="text-[13px] font-medium">
                          {g.name} ({g.rows.length})
                        </h4>
                        <ul className="flex flex-col gap-2">{g.rows.map(question)}</ul>
                      </section>
                    ))}
                    <LookedAt note={note} />
                  </section>
                ) : null}
                {ready.length || waiting.length ? (
                  <section aria-labelledby="ready" className="flex flex-col gap-3">
                    <h3 id="ready" className="text-[16px] font-medium">
                      No open question ({ready.length})
                    </h3>
                    {canEdit && ready.length > 1 ? (
                      <div className="flex flex-col gap-2 rounded-[12px] bg-paper p-3 text-[13px] text-graphite">
                        <p>Read the note first. Items with a question are never part of this.</p>
                        <div className="flex flex-wrap items-center gap-3">
                          <Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => window.confirm(`Confirm ${ready.length} items as they are shown, with their suggested codes?`) && void act("all", () => postJson(`${url}/confirm`, { textRev, items: ready.map((i) => ({ id: i.id, rev: i.rev })) }))}>
                            {busy === "all" ? "Saving" : `Confirm the ${ready.length} items with no open question`}
                          </Button>
                          <p className="font-medium text-ink">A wrong &quot;present&quot; can be in here.</p>
                        </div>
                      </div>
                    ) : null}
                    <ul className="flex flex-col gap-2">{ready.map(row)}</ul>
                    {waiting.length ? <p className="text-[13px] text-graphite">Not listed here: {waiting.length} lab {waiting.length === 1 ? "value" : "values"} in the questions about what was tested.</p> : null}
                  </section>
                ) : null}
              </div>
            ) : null}
            <p className="text-[13px] text-graphite">Medicines get RxNorm codes, labs and vitals get LOINC codes. Problems, procedures and allergies get no code: ICD-10, CPT and SNOMED are not part of this kit.</p>
            {listed.length ? (
              part === "open" ? null : (
                <ul className="flex flex-col gap-3">
                  {listed.map((i) => (
                    <ItemCard key={i.id} {...cardOf(i)} />
                  ))}
                </ul>
              )
            ) : (
              <p className="rounded-[16px] bg-paper p-5 text-[14px] text-graphite">
                {part === "confirmed" ? "Nothing is confirmed yet." : part === "removed" ? "Nothing was removed." : note.running ? "M1 is reading the note." : !note.readAt ? `${NOT_CHECKED}.` : items.length ? "Every item is decided." : "M1 marked nothing in this note. It can miss an item, so read the note yourself."}
              </p>
            )}
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 pb-12 sm:px-6">
          <section aria-labelledby="export" className="flex flex-col gap-3 rounded-[16px] bg-paper p-6">
            <h2 id="export" className="scroll-mt-6 text-[20px] font-medium">
              Export
            </h2>
            <p className="text-[14px] text-graphite">
              {!checked ? "Checking..." : note.changed ? "The note was changed after M1 read it, so the file is empty. Ask M1 to read the note again, and confirm each item again." : `The file holds the ${count.confirmed} confirmed ${count.confirmed === 1 ? "item" : "items"}. ${count.open ? `The ${count.open} open ${count.open === 1 ? "one is" : "ones are"} counted in it, and not listed.` : "No item is open."}${missed ? ` ${missed} confirmed ${missed === 1 ? "one was" : "were"} not found in the last reading. The file says so for each.` : ""}`}
            </p>
            {note.changed ? note.demo ? <p className="text-[14px]">Without Sully keys M1 cannot read a changed note. Add the sample again for a note with an export.</p> : null : count.confirmed ? (
              <div className="flex flex-wrap gap-2">
                <a className={buttonClass("primary", "sm")} href={`${url}/export?format=json`} download>
                  Download JSON
                </a>
                <a className={buttonClass("secondary", "sm")} href={`${url}/export?format=csv`} download>
                  Download CSV
                </a>
                <Link className={buttonClass("ghost", "sm")} href="/developers">
                  For developers
                </Link>
              </div>
            ) : (
              <p className="text-[14px]">Confirm an item first.</p>
            )}
          </section>
          <details className="rounded-[16px] border border-fog bg-paper p-6">
            <summary className="cursor-pointer text-[18px] font-medium">What was done ({note.log.length})</summary>
            <ul className="mt-4 flex flex-col gap-2 text-[14px]">
              {[...note.log].reverse().map((l, k) => (
                <li key={note.log.length - k} className="break-words">
                  <span className="text-graphite">
                    <LocalTime iso={l.at} />, {l.by}:
                  </span>{" "}
                  {l.what}
                </li>
              ))}
            </ul>
          </details>
          <ApiCallsPanel calls={note.calls} />
          {canEdit ? (
            <div className="flex flex-wrap gap-2">
              {notChecked.length || note.running ? null : (
                <Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => window.confirm("Ask M1 to read the whole note again? Items that nobody decided on are replaced. What you decided stays, unless M1 now says something new about it. Then that item is open again.") && void act("ask", () => postJson(`${url}/ask`, { textRev }))}>
                  {busy === "ask" ? "Asking" : "Ask M1 again"}
                </Button>
              )}
              <Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => void removeNote()}>
                {busy === "delete" ? "Deleting" : "Delete this note"}
              </Button>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
