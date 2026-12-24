import { connection } from "next/server";
import { NoteList } from "@/components/NoteList";
import { ButtonLink } from "@/components/ui/Button";
import { PageHeading } from "@/components/ui/Card";
import { requirePageUser } from "@/lib/auth";
import { rowsOf } from "@/lib/rows";
import { listNotes } from "@/lib/store";

export default async function HomePage() {
  await connection();
  const user = await requirePageUser();
  const reviewer = user.role === "reviewer";
  return (
    <div className="flex flex-1 flex-col">
      <section className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-6 pt-10 pb-12 md:flex-row md:items-end md:justify-between">
        <PageHeading before="From a note to" highlight="checked items">
          {reviewer
            ? "M1 marks medicines, problems, labs, procedures and allergies in place. You confirm each one, and only what you confirmed goes into the export."
            : "You can read every note and export what a reviewer confirmed."}
        </PageHeading>
        {reviewer ? <ButtonLink href="/notes/new">Add a note</ButtonLink> : null}
      </section>
      <section className="flex-1 bg-cream">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 py-12 sm:px-6">
          <NoteList initial={rowsOf(await listNotes())} reviewer={reviewer} />
        </div>
      </section>
    </div>
  );
}
