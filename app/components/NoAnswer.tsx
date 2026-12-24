import Link from "next/link";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import type { AppError } from "@/lib/types";

/** The server could not confirm what is on the page. With `gone`, this person may not see it (any more). */
export function NoAnswer({ problem, gone = false }: { problem: AppError; gone?: boolean }) {
  if (!gone) return <ErrorNotice error={{ title: "The app could not check this page", message: "The server did not answer, so nothing on this page is shown as confirmed. The app tries again every few seconds." }} />;
  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-6 py-12">
      <ErrorNotice error={problem} />
      <Link href="/" className="text-[14px] underline underline-offset-4">
        Back to the first page
      </Link>
    </div>
  );
}
