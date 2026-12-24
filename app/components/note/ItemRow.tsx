"use client";

/**
 * One open item in one compact row: the words with a little of the line around them, and the choices as buttons. The whole card opens
 * on demand. Nothing is chosen in advance. Where a label and a code are missing, the second choice saves.
 */
import { useEffect, useRef, useState } from "react";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { FIELD_NAME, fieldsOf, hasCodes, isUnsure, KIND_TAG, LABEL_HELP, LABEL_NAME, mustPick, questions, suggestedCode } from "@/lib/items";
import { type AppError, type CodeOption, type FieldName, type Item, LABELS, type NoteView } from "@/lib/types";
import { ItemCard } from "./ItemCard";
import { TINT } from "./kinds";
import { Around, Choice, RowShell, Small } from "./RowParts";

type Props = { note: NoteView; item: Item; checked: boolean; selected: boolean; userId: string; onSelect: () => void; onShow: () => void; send: (body: Record<string, unknown>) => Promise<unknown>; busy: string; error?: AppError; act: (name: string, body: Record<string, unknown>) => void };

const systemName = (o: CodeOption) => (o.system.includes("loinc") ? "LOINC" : "RxNorm");
/** So many codes fit in a row. All of them are in the details, and the row says how many more there are. */
const IN_ROW = 4;

export function ItemRow(p: Props) {
  const { note, item: i, selected, busy, error, act } = p;
  const [open, setOpen] = useState<"" | "details" | "correct">("");
  const [pick, setPick] = useState<{ rev: number; label?: string; code?: string }>({ rev: i.rev });
  // The row and its open form are two elements. The focus goes from one to the other, and is not lost.
  const was = useRef(open);
  useEffect(() => {
    if (was.current === open) return;
    was.current = open;
    if (open !== "correct" && (!document.activeElement || document.activeElement === document.body)) document.getElementById(`item-${i.id}`)?.focus();
  }, [open, i.id]);
  const mine = pick.rev === i.rev ? pick : { rev: i.rev };
  const asks = questions(i);
  const row = asks.length ? "question" : "ready";
  if (open) return <ItemCard {...p} row={row} correct={open === "correct"} onLess={() => setOpen("")} />;

  const unsure = isUnsure(i);
  // The code of an earlier confirmation stays with it. The row shows it, and "Confirm again" takes both.
  const before = i.was ? (i.was.code ? i.code?.options.find((o) => o.code === i.was!.code!.code)?.code : "none") : undefined;
  const failed = hasCodes(i.kind) && (!i.code || i.code.state === "failed");
  const pickCode = (mustPick(i) || failed) && !before;
  const fixed = !hasCodes(i.kind) ? "none" : (before ?? suggestedCode(i)?.code ?? "none");
  const decide = (label: string | undefined, code: string | undefined) => {
    if ((unsure && !label) || (pickCode && !code)) return setPick({ rev: i.rev, label, code });
    act("confirm", { do: "confirm", ...(unsure ? { label } : {}), code: pickCode ? code : fixed });
  };
  const shown = i.code?.options.find((o) => o.code === fixed);
  const options = pickCode ? (i.code?.options ?? []) : [];
  const first = options.length === IN_ROW + 1 ? options : options.slice(0, IN_ROW);
  const labelTurn = unsure && !mine.label;
  const off = Boolean(busy);
  const fields = fieldsOf(note.text, i);
  return (
    <RowShell id={`item-${i.id}`} row={row} selected={selected} onSelect={p.onSelect}>
      <p className="text-[14px] leading-snug break-words">
        <span className={`mr-1.5 inline-block rounded-[4px] px-1.5 text-[11px] font-medium ${TINT[i.kind]}`}>{KIND_TAG[i.kind]}</span>
        <Around note={note} at={i.name} />
      </p>
      <p className="text-[13px] leading-snug break-words text-graphite">
        {unsure ? <span className="font-medium text-ink">Unsure, please check. </span> : <span className="text-ink">{LABEL_NAME[i.label]}. </span>}
        {i.was ? <span className="text-ink">Earlier choice: {LABEL_NAME[i.was.label]}{hasCodes(i.kind) ? `, ${i.was.code ? `${i.was.code.code} ${i.was.code.name}` : "no code"}` : ""}, by {i.was.by}. </span> : null}
        {i.again ? <><span className="font-medium text-ink">Please confirm again. </span>{i.again} </> : null}
        {i.why ? `${i.why} ` : ""}
        {Object.entries(i.check ?? {}).map(([f, why]) => `Please check the ${FIELD_NAME[f as FieldName].toLowerCase()}. ${why} `)}
        {fields.length ? `${fields.map(([f, w]) => `${FIELD_NAME[f]}: ${w}`).join(". ")}. ` : ""}
        {shown ? `${systemName(shown)} ${shown.code} ${shown.name}. ` : ""}
        {hasCodes(i.kind) && !pickCode && !shown ? (i.code?.state === "none" ? "No code found. " : "No code. ") : ""}
        {i.setBy ? `${i.from === "person" ? "Added" : "Set"} by ${i.setBy.by}. ` : ""}
        {i.missed ? <span className="text-ink">Not found in the last reading. </span> : null}
      </p>
      {unsure && note.canEdit ? (
        <span role="group" aria-label="How is it meant?" className="flex flex-wrap gap-1.5">
          {LABELS.map((l, k) => (
            <Choice key={l} n={labelTurn ? k + 1 : undefined} title={LABEL_HELP[l]} pressed={mine.label === l} disabled={off} onClick={() => decide(l, mine.code)}>
              {LABEL_NAME[l]}
            </Choice>
          ))}
        </span>
      ) : null}
      {pickCode && note.canEdit ? (
        <span role="group" aria-label="Which code?" className="flex flex-wrap items-center gap-1.5">
          <span className="basis-full text-[12px] text-graphite">
            {failed ? "The code list did not answer." : i.code?.state === "similar" ? "No exact name found. These names are only similar:" : `Which ${systemName(options[0])} code? ${i.code?.why ?? ""}`}
          </span>
          {first.map((o, k) => (
            <Choice key={o.code} n={labelTurn ? undefined : k + 1} pressed={mine.code === o.code} disabled={off} onClick={() => decide(mine.label, o.code)}>
              {o.name} <span className="font-mono text-[11px] text-graphite">{o.code}</span>
              {o.similar ? " (similar name)" : ""}
            </Choice>
          ))}
          <Choice n={labelTurn ? undefined : first.length + 1} pressed={mine.code === "none"} disabled={off} onClick={() => decide(mine.label, "none")}>
            No code
          </Choice>
          {failed ? (
            <Choice n={labelTurn ? undefined : first.length + 2} disabled={off} onClick={() => act("codes", { do: "codes" })}>
              Ask the code list again
            </Choice>
          ) : null}
          {options.length > first.length ? <Small onClick={() => setOpen("details")}>{options.length - first.length} more codes</Small> : null}
        </span>
      ) : null}
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {!unsure && !pickCode && note.canEdit ? (
          <Choice n={1} strong disabled={off} onClick={() => decide(undefined, undefined)}>
            {busy === "confirm" ? "Saving" : i.again ? `Confirm again: ${LABEL_NAME[i.label].toLowerCase()}` : row === "question" ? `Confirm: ${LABEL_NAME[i.label].toLowerCase()}` : "Confirm"}
          </Choice>
        ) : busy ? (
          <span className="text-[13px]">Saving</span>
        ) : unsure && pickCode && note.canEdit ? (
          <span className="text-[12px] text-graphite">{mine.label || mine.code ? `Now choose the ${mine.label ? "code" : "label"}. That saves.` : "Two choices: a label and a code. The second one saves."}</span>
        ) : null}
        {note.canEdit ? (
          <>
            <Small k="c" disabled={off} onClick={() => setOpen("correct")}>Correct</Small>
            <Small disabled={off} onClick={() => act("remove", { do: "remove" })}>{busy === "remove" ? "Saving" : "Remove"}</Small>
          </>
        ) : null}
        <Small k="l" onClick={p.onShow}>Show in line</Small>
        <Small k="d" onClick={() => setOpen("details")}>Details</Small>
      </span>
      {error ? <ErrorNotice error={error} /> : null}
    </RowShell>
  );
}
