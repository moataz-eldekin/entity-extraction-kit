"use client";

import { ArrowRight, FileText, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { LocalTime } from "@/components/LocalDay";
import { NoAnswer } from "@/components/NoAnswer";
import { Badge } from "@/components/ui/Badge";
import { useLive } from "@/lib/live";
import type { NoteRow } from "@/lib/types";

const read = (a: unknown) => (a as { notes: NoteRow[] }).notes;
const every = (rows: NoteRow[]) => (rows.some((r) => r.running) ? 2000 : undefined);

export function NoteList({ initial, reviewer }: { initial: NoteRow[]; reviewer: boolean }) {
  const { data: rows, checked, problem, gone } = useLive("/api/notes", initial, read, { every });
  if (gone) return <NoAnswer problem={problem!} gone />;
  return (
    <>
      {problem ? <NoAnswer problem={problem} /> : null}
      <h2 className="text-[22px] font-medium tracking-[-0.02em]">Notes ({rows.length})</h2>
      {rows.length ? (
        <ul className="flex flex-col gap-3">
          {rows.map((n) => (
            <li key={n.id}>
              <Link href={`/notes/${n.id}`} className="flex flex-col gap-3 rounded-[16px] bg-paper p-5 hover:brightness-[0.98] md:flex-row md:items-center md:justify-between">
                <span className="flex min-w-0 items-start gap-3">
                  <FileText aria-hidden className="mt-1 h-5 w-5 shrink-0" strokeWidth={1.5} />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-[17px] font-medium break-words">{n.title}</span>
                    <span className="text-[13px] break-words text-graphite">
                      {n.sourceName}. Added <LocalTime iso={n.createdAt} /> by {n.createdBy}
                    </span>
                  </span>
                </span>
                <span className="flex shrink-0 flex-wrap items-center gap-2">
                  {n.running ? (
                    <Badge tone="outline">
                      <LoaderCircle aria-hidden className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                      M1 is reading
                    </Badge>
                  ) : null}
                  {n.notChecked ? <Badge tone="ink">Parts not checked</Badge> : null}
                  {n.unsure ? <Badge tone="outline">{n.unsure} unsure</Badge> : null}
                  <Badge>{n.open} to decide</Badge>
                  <Badge tone={checked && n.confirmed ? "sky" : "fog"}>{checked ? `${n.confirmed} confirmed` : "Checking..."}</Badge>
                  <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-[16px] bg-paper p-6 text-graphite">{reviewer ? "Nothing here yet. Add a note, or start with a made-up sample." : "Nothing here yet. A reviewer adds notes."}</p>
      )}
    </>
  );
}
