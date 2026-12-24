import { notFound } from "next/navigation";
import { connection } from "next/server";
import { NotePage } from "@/components/note/NotePage";
import { requirePageUser } from "@/lib/auth";
import { viewOf } from "@/lib/pipeline";
import { getNote } from "@/lib/store";

export default async function Page({ params }: PageProps<"/notes/[id]">) {
  await connection();
  const user = await requirePageUser();
  const note = await getNote((await params).id);
  if (!note) notFound();
  return <NotePage key={note.id} initial={viewOf(note, user)} userId={user.id} />;
}
