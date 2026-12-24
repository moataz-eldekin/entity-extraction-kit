import { connection } from "next/server";
import { NewNoteForm } from "@/components/note/NewNoteForm";
import { PageHeading } from "@/components/ui/Card";
import { requirePageUser } from "@/lib/auth";
import { isDemoMode } from "@/lib/config";
import { listSamples } from "@/lib/samples";

export default async function NewNotePage() {
  await connection();
  const user = await requirePageUser("reviewer");
  return (
    <div className="flex flex-1 flex-col">
      <section className="mx-auto w-full max-w-[1200px] px-6 pt-10 pb-12">
        <PageHeading before="Add a" highlight="note">
          Paste a note, open a .txt file, or start with a made-up sample.
        </PageHeading>
      </section>
      <section className="flex-1 bg-cream">
        <div className="mx-auto w-full max-w-[1200px] px-4 py-12 sm:px-6">
          <NewNoteForm userId={user.id} samples={await listSamples()} demo={isDemoMode()} />
        </div>
      </section>
    </div>
  );
}
