"use client";

/**
 * The note, line by line, with every item marked in place. All words are read from the note itself.
 *
 * Each piece of text knows its character position (data-from), so words that a person selects become an exact place in the note.
 * The small tags are not part of the text and cannot be selected.
 */
import { Plus, X } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { isOpen, isUnsure, KIND_TAG, LABEL_NAME } from "@/lib/items";
import { overlap, wordsAt } from "@/lib/place";
import type { Item, Line, NoteView, Span } from "@/lib/types";
import { TINT } from "./kinds";

type Props = { note: NoteView; checked: boolean; selected?: string; onSelect: (id: string) => void; onAdd?: (at: Span) => void };

export function NoteText({ note, checked, selected, onSelect, onAdd }: Props) {
  const box = useRef<HTMLOListElement>(null);
  const [picked, setPicked] = useState<{ textRev: number; at?: Span; problem?: string }>();
  const { text, lines, textRev } = note;

  useEffect(() => {
    if (!onAdd) return;
    const look = () => {
      const s = window.getSelection();
      if (!s || s.isCollapsed || !s.rangeCount || !box.current?.contains(s.anchorNode) || !box.current.contains(s.focusNode)) return;
      const range = s.getRangeAt(0);
      let from = positionOf(range.startContainer, range.startOffset, box.current);
      let to = positionOf(range.endContainer, range.endOffset, box.current);
      if (from === undefined || to === undefined || from >= to) return;
      while (from < to && /\s/.test(text[from])) from++;
      while (to > from && /\s/.test(text[to - 1])) to--;
      if (from === to) return;
      const at = { from, to };
      setPicked(lines.some((l) => from! >= l.from && to! <= l.to) ? { textRev, at } : { textRev, problem: "Select words inside one line." });
    };
    document.addEventListener("selectionchange", look);
    return () => document.removeEventListener("selectionchange", look);
  }, [onAdd, text, lines, textRev]);

  const shown = note.items.filter((i) => !i.removed);
  const now = picked?.textRev === textRev ? picked : undefined;
  return (
    <div className="relative">
      <ol ref={box} aria-label="The note" className="flex flex-col gap-1.5 text-[16px] leading-[1.9]">
        {lines.map((l) => (
          <li key={`${l.n}-${l.from}`} id={`line-${l.n}`} className="grid scroll-mt-24 grid-cols-[2rem_1fr] gap-2">
            <span aria-hidden className="pt-0.5 text-right text-[12px] text-graphite select-none">
              {l.n}
            </span>
            <div className="min-w-0">
              <p className="break-words whitespace-pre-wrap">
                <LineText text={text} line={l} items={shown.filter((i) => overlap(i.name, l))} checked={checked} selected={selected} onSelect={onSelect} />
              </p>
              {note.unread.includes(l.n) ? <Remark>This line was changed after M1 read the note. A person must read it, or ask M1 again.</Remark> : null}
              {note.orders.includes(l.n) ? <Remark>This line looks like words to a program, and not like a part of the record. Nothing in it is shown as certain.</Remark> : null}
            </div>
          </li>
        ))}
      </ol>
      {onAdd && now ? (
        <div role="status" className="sticky bottom-3 z-10 mt-4 flex flex-wrap items-center gap-3 rounded-[16px] border border-ink bg-paper p-3 text-[14px] shadow-lg">
          <span className="min-w-0 flex-1 break-words">{now.at ? <>Selected: &quot;{wordsAt(text, now.at)}&quot;</> : now.problem}</span>
          {now.at ? (
            <Button
              size="sm"
              onClick={() => {
                onAdd(now.at!);
                setPicked(undefined);
                window.getSelection()?.removeAllRanges();
              }}
            >
              <Plus aria-hidden className="h-4 w-4" strokeWidth={1.5} />
              Add as an item
            </Button>
          ) : null}
          <button type="button" aria-label="Close" onClick={() => setPicked(undefined)} className="rounded-full p-1.5 hover:bg-cream">
            <X aria-hidden className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
      ) : null}
    </div>
  );
}

const Remark = ({ children }: { children: string }) => <p className="mb-1 rounded-[4px] border-l-2 border-ink bg-cream px-2 py-1 text-[13px] leading-normal text-graphite select-none">{children}</p>;

/** Where a point of the selection stands in the note. */
function positionOf(node: Node, offset: number, box: HTMLElement): number | undefined {
  // The point is between two elements: take the start of the next piece of text.
  if (node.nodeType !== Node.TEXT_NODE) {
    const next = node.childNodes[offset];
    const pieces = [...box.querySelectorAll<HTMLElement>("[data-from]")];
    const after = pieces.find((p) => (next ? next === p || next.contains(p) || Boolean(next.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING) : Boolean(node.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING) && !node.contains(p)));
    if (after) return Number(after.dataset.from);
    const last = pieces[pieces.length - 1];
    return last && Number(last.dataset.from) + (last.textContent?.length ?? 0);
  }
  const piece = node.parentElement?.closest<HTMLElement>("[data-from]");
  if (piece) return Number(piece.dataset.from) + offset;
  // A point inside a tag counts as the end of the words before the tag.
  const words = node.parentElement?.closest<HTMLElement>("[data-mark]")?.querySelector<HTMLElement>("[data-from]");
  return words ? Number(words.dataset.from) + (words.textContent?.length ?? 0) : undefined;
}

function LineText({ text, line, items, checked, selected, onSelect }: { text: string; line: Line; items: Item[]; checked: boolean; selected?: string; onSelect: (id: string) => void }) {
  // Items whose names overlap share one mark, with one tag for each.
  const marks: { at: Span; items: Item[] }[] = [];
  for (const i of [...items].sort((a, b) => a.name.from - b.name.from)) {
    const last = marks[marks.length - 1];
    if (last && overlap(last.at, i.name)) {
      last.at = { from: last.at.from, to: Math.max(last.at.to, i.name.to) };
      last.items.push(i);
    } else marks.push({ at: { ...i.name }, items: [i] });
  }
  const out: React.ReactNode[] = [];
  let pos = line.from;
  const plain = (to: number) => {
    if (to > pos)
      out.push(
        <span key={pos} data-from={pos}>
          {text.slice(pos, to)}
        </span>,
      );
    pos = to;
  };
  for (const m of marks) {
    plain(m.at.from);
    out.push(
      <span key={`m${m.at.from}`} data-mark>
        {m.items.map((i, k) => (
          <Mark key={i.id} item={i} value={m.items.length > 1 && i.fields.value ? wordsAt(text, i.fields.value) : ""} checked={checked} selected={selected === i.id} onSelect={() => onSelect(i.id)}>
            {k === 0 ? <span data-from={m.at.from}>{text.slice(m.at.from, m.at.to)}</span> : null}
          </Mark>
        ))}
      </span>,
    );
    pos = m.at.to;
  }
  plain(line.to);
  return out;
}

function Mark({ item: i, value, checked, selected, onSelect, children }: { item: Item; value: string; checked: boolean; selected: boolean; onSelect: () => void; children: React.ReactNode }) {
  const label = isUnsure(i) ? "unsure" : i.label === "present" ? "" : LABEL_NAME[i.label].toLowerCase();
  const state = i.confirmed ? (checked ? "confirmed" : "checking...") : i.again ? "confirm again" : "";
  const missed = i.missed ? "not found in the last reading" : "";
  return (
    <mark
      id={`mark-${i.id}`}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={() => window.getSelection()?.isCollapsed !== false && onSelect()}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        onSelect();
      }}
      className={`scroll-mt-24 mx-0.5 cursor-pointer rounded-[4px] box-decoration-clone px-1 py-0.5 ${TINT[i.kind]} ${selected ? "outline-3 outline-offset-1 outline-ink" : (isUnsure(i) || i.again) && isOpen(i) ? "outline-2 outline-offset-1 outline-ink outline-dashed" : ""}`}
    >
      {children}
      <span className="ml-1 text-[11px] font-medium whitespace-nowrap select-none">
        {[`${KIND_TAG[i.kind]}${value ? ` ${value}` : ""}`, label, state, missed].filter(Boolean).join(", ")}
      </span>
    </mark>
  );
}
