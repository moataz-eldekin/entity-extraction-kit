"use client";

/** The parts that every row in the list has. A row can have the focus, and its choices have numbers for the keyboard. */
import type { KeyboardEvent, ReactNode } from "react";
import { lineAt } from "@/lib/items";
import { around } from "@/lib/lines";
import type { NoteView, Span } from "@/lib/types";

export function RowShell({ id, row, label, selected = false, onSelect, children }: { id: string; label?: string; row: "question" | "ready"; selected?: boolean; onSelect?: () => void; children: ReactNode }) {
  return (
    <li id={id} data-row={row} aria-label={label} tabIndex={0} onClick={selected ? undefined : onSelect} className={`flex scroll-mt-24 flex-col gap-1.5 rounded-[12px] border bg-paper px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-ink ${selected ? "border-ink outline-2 outline-ink" : "border-fog"}`}>
      {children}
    </li>
  );
}

/** The words of the note, with a little of their line. */
export function Around({ note, at }: { note: NoteView; at: Span }) {
  const a = around(note, at);
  return (
    <>
      <span className="text-graphite">{a.before}</span>
      <span className="text-[15px] font-medium">{a.words}</span>
      <span className="text-graphite">{a.after}</span> <span className="text-[12px] whitespace-nowrap text-graphite">line {lineAt(note.lines, at)?.n}</span>
    </>
  );
}

/** `n` is the key that presses this button while its row has the focus. */
export function Choice({ n, pressed, strong = false, disabled, title, label, onClick, children }: { n?: number; pressed?: boolean; strong?: boolean; disabled?: boolean; title?: string; label?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      data-key={n}
      aria-keyshortcuts={n ? String(n) : undefined}
      aria-pressed={pressed}
      aria-label={label}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`max-w-full rounded-[14px] border px-2.5 py-1 text-left text-[13px] break-words disabled:cursor-not-allowed disabled:opacity-50 ${pressed ? "border-ink bg-ink text-paper" : strong ? "border-sage bg-sage hover:brightness-95" : "border-fog bg-paper hover:bg-cream"}`}
    >
      {n && n < 10 ? <span aria-hidden className={`mr-1.5 text-[11px] ${pressed ? "" : "text-graphite"}`}>{n}</span> : null}
      {children}
    </button>
  );
}
export const Small = ({ k, disabled, onClick, children }: { k?: string; disabled?: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" data-key={k} aria-keyshortcuts={k?.toUpperCase()} disabled={disabled} onClick={onClick} className="py-1 text-[13px] underline-offset-4 hover:underline disabled:opacity-50">
    {children}
  </button>
);

/**
 * Keys for the list. They work only while a row, or a button in it, has the focus, and never while somebody types.
 * Up and down go from row to row. A number presses the choice with this number, D opens the details, C corrects, L shows the line.
 */
export function rowKeys(e: KeyboardEvent<HTMLElement>) {
  const from = e.target as HTMLElement;
  if (e.ctrlKey || e.metaKey || e.altKey || from.closest("input, textarea, select")) return;
  const row = from.closest<HTMLElement>("[data-row]");
  if (!row) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-row]")];
    const next = all[all.indexOf(row) + (e.key === "ArrowDown" ? 1 : -1)];
    e.preventDefault();
    next?.focus();
    next?.scrollIntoView({ block: "nearest" });
    return;
  }
  // A key that is held down must not answer the next question too.
  if (e.repeat || !/^[1-9a-z]$/i.test(e.key)) return;
  const button = row.querySelector<HTMLButtonElement>(`[data-key="${e.key.toLowerCase()}"]`);
  if (!button || button.disabled) return;
  e.preventDefault();
  button.click();
}
