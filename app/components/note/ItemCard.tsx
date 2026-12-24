"use client";

/** One item in the list: its words, its label, its details, its code, and the decision of a person. */
import { MapPin } from "lucide-react";
import { useState } from "react";
import { LocalTime } from "@/components/LocalDay";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { FIELD_NAME, fieldsOf, hasCodes, isUnsure, itemWords, KIND_NAME, LABEL_HELP, LABEL_NAME, lineAt, NO_CODE, ownLook, questions, UNSURE } from "@/lib/items";
import { lineText } from "@/lib/lines";
import { type AppError, type CodeOption, type FieldName, type Item, LABELS, type NoteView } from "@/lib/types";
import { ItemForm } from "./ItemForm";
import { TINT } from "./kinds";

type Props = { note: NoteView; item: Item; checked: boolean; selected: boolean; userId: string; onSelect: () => void; onShow: () => void; send: (body: Record<string, unknown>) => Promise<unknown>; busy: string; error?: AppError; act: (name: string, body: Record<string, unknown>) => void; /** Set when this is the open form of a row. */ row?: "question" | "ready"; correct?: boolean; onLess?: () => void };

export function ItemCard({ note, item: i, checked, selected, userId, onSelect, onShow, send, busy, error, act, row, correct = false, onLess }: Props) {
  const [correcting, setCorrecting] = useState(correct);
  // What the person picked, for this version of the item only.
  const [pick, setPick] = useState<{ rev: number; label?: string; code?: string }>({ rev: i.rev });
  const mine = pick.rev === i.rev ? pick : { rev: i.rev };
  const unsure = isUnsure(i);
  // An earlier choice is chosen again, so that one click confirms it.
  const before = i.was ? (i.was.code ? (i.code?.options.some((o) => o.code === i.was!.code!.code) ? i.was.code.code : undefined) : "none") : undefined;
  const code = mine.code ?? before ?? (i.code?.state === "one" ? i.code.suggested : !i.code || i.code.state === "none" || i.code.state === "failed" ? "none" : undefined);
  const words = itemWords(note.text, i);
  const fields = fieldsOf(note.text, i);
  const line = lineAt(note.lines, i.name);
  const open = !i.confirmed && !i.removed;

  return (
    <li id={`item-${i.id}`} data-row={row} tabIndex={row ? 0 : -1} className={`scroll-mt-24 rounded-[16px] border bg-paper p-4 ${selected ? "border-ink outline-2 outline-ink" : "border-fog"}`} onClick={selected ? undefined : onSelect}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[17px] font-medium break-words">{words}</p>
            <p className="text-[13px] text-graphite">
              {fields.map(([f, w]) => `${FIELD_NAME[f]}: ${w}`).join(". ")}
              {fields.length ? ". " : ""}
              {i.from === "person" ? `Added by ${i.setBy?.by ?? "a person"}` : i.setBy ? `Set by ${i.setBy.by}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onShow();
            }}
            className="inline-flex items-center gap-1 rounded-full border border-fog px-3 py-1 text-[13px] hover:bg-cream"
          >
            <MapPin aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} />
            Show in line {line?.n}
          </button>
          {onLess ? (
            <button type="button" data-key="d" aria-keyshortcuts="D" onClick={onLess} className="rounded-full border border-fog px-3 py-1 text-[13px] hover:bg-cream">
              Less
            </button>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <span className={`inline-flex items-center rounded-[30px] px-3 py-1 text-[12px] font-medium ${TINT[i.kind]}`}>{KIND_NAME[i.kind]}</span>
          {unsure ? <span className="inline-flex items-center rounded-[30px] border-2 border-dashed border-ink px-3 py-0.5 text-[12px] font-medium">{UNSURE}</span> : <Badge tone="outline">{LABEL_NAME[i.label]}</Badge>}
        </div>
        {i.missed ? <p className="rounded-[4px] border-l-2 border-ink bg-cream px-2 py-1 text-[13px]">Not found in the last reading. {i.confirmed ? "It stays in the export, with this sign. Read the line again." : "Read the line again."}</p> : null}
        {open && i.again ? (
          <div className="flex flex-col gap-1 rounded-[4px] border-l-2 border-ink bg-cream px-2 py-1.5 text-[13px]">
            <p className="font-medium">{i.was ? "Please confirm again" : "Please look at this one on its own"}</p>
            <p>{i.again}</p>
            {i.was ? (
              <p className="text-graphite">
                Earlier choice: {LABEL_NAME[i.was.label]}
                {hasCodes(i.kind) ? `, ${i.was.code ? `${i.was.code.code} ${i.was.code.name}` : "no code"}` : ""}, by {i.was.by}, <LocalTime iso={i.was.at} />
              </p>
            ) : null}
          </div>
        ) : null}
        {open && (unsure || i.again || ownLook(i)) && line ? (
          <p className="text-[13px] break-words text-graphite">
            Line {line.n}: &quot;{lineText(note, line.n)}&quot;
          </p>
        ) : null}
        {i.why && open ? <p className="text-[14px] text-graphite">{i.why}</p> : null}
        {open
          ? Object.entries(i.check ?? {}).map(([f, why]) => (
              <p key={f} className="rounded-[4px] border-l-2 border-ink bg-cream px-2 py-1 text-[13px]">
                Please check the {FIELD_NAME[f as FieldName].toLowerCase()}. {why}
              </p>
            ))
          : null}

        {i.confirmed ? (
          <div className="flex flex-col gap-1 rounded-[12px] bg-cream p-3 text-[14px]">
            <p className="font-medium">
              {checked ? (
                <>
                  Confirmed by {i.confirmed.by}, <LocalTime iso={i.confirmed.at} />
                </>
              ) : (
                "Checking..."
              )}
            </p>
            {i.confirmed.code ? <CodeText o={i.confirmed.code} /> : <p className="text-graphite">{hasCodes(i.kind) ? "No code" : "No code for this kind"}</p>}
          </div>
        ) : null}
        {i.removed ? (
          <p className="text-[14px] text-graphite">
            Removed by {i.removed.by}, <LocalTime iso={i.removed.at} />
          </p>
        ) : null}

        {open && !correcting ? (
          <>
            {unsure ? (
              <fieldset disabled={!note.canEdit} className="flex flex-col gap-2">
                <legend className="mb-1.5 text-[13px] font-medium">Read line {line?.n} and choose the label</legend>
                <div className="flex flex-wrap gap-1.5">
                  {LABELS.map((l) => (
                    <label key={l} title={LABEL_HELP[l]} className={`cursor-pointer rounded-full border px-3 py-1.5 text-[13px] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink ${mine.label === l ? "border-ink bg-ink text-paper" : "border-fog"}`}>
                      <input type="radio" name={`label-${i.id}`} className="sr-only" checked={mine.label === l} onChange={() => setPick({ ...mine, label: l })} />
                      {LABEL_NAME[l]}
                    </label>
                  ))}
                </div>
                {mine.label ? <p className="text-[12px] text-graphite">{LABEL_HELP[mine.label as keyof typeof LABEL_HELP]}</p> : null}
              </fieldset>
            ) : null}
            {hasCodes(i.kind) ? <Codes item={i} disabled={!note.canEdit} value={code} set={(c) => setPick({ ...mine, code: c })} /> : null}
          </>
        ) : null}

        {error ? <ErrorNotice error={error} /> : null}
        {correcting && open ? (
          <ItemForm
            note={note}
            draftKey={`${userId}:${note.id}:correct:${i.id}`}
            start={{ kind: i.kind, label: unsure ? "" : i.label, line: String(line?.n ?? ""), words, fields: Object.fromEntries(fields) }}
            submit="Save the correction"
            onSubmit={(body) => send({ ...body, do: "correct", rev: i.rev }).then(() => undefined)}
            onClose={() => (correct && onLess ? onLess() : setCorrecting(false))}
          />
        ) : note.canEdit ? (
          <div className="flex flex-wrap gap-2">
            {open ? (
              <>
                <Button size="sm" disabled={Boolean(busy) || (unsure && !mine.label) || (hasCodes(i.kind) && !code)} onClick={() => act("confirm", { do: "confirm", ...(unsure ? { label: mine.label } : {}), code: hasCodes(i.kind) ? code : "none" })}>
                  {busy === "confirm" ? "Saving" : "Confirm"}
                </Button>
                <Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => setCorrecting(true)}>
                  Correct
                </Button>
                <Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => act("remove", { do: "remove" })}>
                  {busy === "remove" ? "Saving" : "Remove"}
                </Button>
                {hasCodes(i.kind) && (!i.code || i.code.state === "failed") ? (
                  <Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => act("codes", { do: "codes" })}>
                    {busy === "codes" ? "Asking" : "Ask the code list again"}
                  </Button>
                ) : null}
              </>
            ) : (
              <Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => act("back", { do: "back" })}>
                {busy ? "Saving" : i.confirmed ? "Take the confirmation back" : "Put back"}
              </Button>
            )}
          </div>
        ) : null}
        {open && note.canEdit && !correcting && questions(i).some((q) => q === "label" || q === "code") && ((unsure && !mine.label) || (hasCodes(i.kind) && !code)) ? (
          <p className="text-[12px] text-graphite">To confirm, choose {[unsure && !mine.label ? "the label" : "", hasCodes(i.kind) && !code ? "a code, or \"No code\"" : ""].filter(Boolean).join(" and ")}.</p>
        ) : null}
      </div>
    </li>
  );
}

const systemName = (o: CodeOption) => (o.system.includes("loinc") ? "LOINC" : "RxNorm");
function CodeText({ o }: { o: CodeOption }) {
  return (
    <span className="min-w-0 text-[14px] break-words">
      <span className="font-mono text-[13px]">
        {systemName(o)} {o.code}
      </span>{" "}
      {o.name}
      {o.similar ? <Badge tone="ink" className="ml-2">similar name</Badge> : null}
      <span className="block text-[12px] text-graphite">
        {o.note ? `${o.note} ` : ""}List version {o.version}
      </span>
    </span>
  );
}

function Codes({ item: i, value, set, disabled }: { item: Item; value?: string; set: (code: string) => void; disabled: boolean }) {
  const a = i.code;
  const none = !a || a.state === "none" || a.state === "failed";
  const title = !a || a.state === "failed" ? "Codes not checked: the list did not answer" : a.state === "none" ? NO_CODE : a.state === "one" ? "Suggested code" : a.state === "choose" ? "More than one code fits. Choose" : "No exact name found. These names are only similar";
  // A long list of products with one strength is folded, and its length is told.
  const first = a?.options.length === 5 ? a.options : (a?.options.slice(0, 4) ?? []);
  const more = a?.options.slice(first.length) ?? [];
  const choice = (id: string, o?: CodeOption) => (
    <label key={id} className={`flex cursor-pointer gap-2 rounded-[8px] border p-2.5 has-focus-visible:outline-2 has-focus-visible:outline-ink ${value === id ? "border-ink bg-cream" : "border-fog"}`}>
      <input type="radio" name={`code-${i.id}`} className="mt-1 h-4 w-4 shrink-0 accent-ink" checked={value === id} onChange={() => set(id)} />
      {o ? <CodeText o={o} /> : <span className="text-[14px]">No code</span>}
    </label>
  );
  return (
    <fieldset disabled={disabled} className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-[13px] font-medium">{title}</legend>
      {a?.why ? <p className="text-[13px] text-graphite">{a.why}</p> : null}
      {none ? null : (
        <>
          {first.map((o) => choice(o.code, o))}
          {more.length ? (
            <details open={more.some((o) => o.code === value) || undefined}>
              <summary className="cursor-pointer py-1 text-[13px] underline-offset-4 hover:underline">
                {more.length} more {more.length === 1 ? "code" : "codes"}
              </summary>
              <div className="mt-1.5 flex flex-col gap-1.5">{more.map((o) => choice(o.code, o))}</div>
            </details>
          ) : null}
          {choice("none")}
        </>
      )}
    </fieldset>
  );
}
