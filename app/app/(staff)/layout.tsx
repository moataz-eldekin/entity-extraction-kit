import { TopBar } from "@/components/TopBar";
import { getCurrentUser } from "@/lib/auth";
import { isDemoMode } from "@/lib/config";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  return (
    <>
      <TopBar demo={isDemoMode()} user={user} />
      <main className="flex flex-1 flex-col">{children}</main>
      <footer className="mx-auto w-full max-w-[1200px] px-6 py-10 text-[14px] text-graphite print:hidden">
        Built on Sully M1. M1 points at words, code checks that they stand in the note and looks up the codes, and a person confirms every item. M1 can miss an item or get a label wrong. Nothing here is sent to a health record. This app includes content of LOINC and uses data of the U.S. National Library of Medicine; neither endorses it.
      </footer>
    </>
  );
}
