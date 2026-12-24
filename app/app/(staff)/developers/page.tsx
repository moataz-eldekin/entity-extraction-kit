import { readFileSync } from "node:fs";
import path from "node:path";
import { connection } from "next/server";
import { PageHeading } from "@/components/ui/Card";
import { CopyButton } from "@/components/ui/CopyButton";
import { requirePageUser } from "@/lib/auth";
import { TEST_DATA_DIR } from "@/lib/config";

const file = (...p: string[]) => readFileSync(/* turbopackIgnore: true */ path.join(...p), "utf8");
type Result = { title: string; items: number; missed: number; cost: number };

const EXPORT = `# Log in first and keep the session cookie. Only confirmed items are listed.
curl --cookie cookies.txt "http://localhost:3000/api/notes/NOTE_ID/export?format=json"
curl --cookie cookies.txt "http://localhost:3000/api/notes/NOTE_ID/export?format=csv"`;
const CODES = `# RxNorm: free, no key. No answer means that the name is not in the list.
curl "https://rxnav.nlm.nih.gov/REST/rxcui.json?name=metformin&search=2"
# LOINC: a list in config/loinc.json, no request.`;

/** The National Library of Medicine asks every user of its data to show these words. */
const NLM =
  "This product uses publicly available data courtesy of the U.S. National Library of Medicine (NLM), National Institutes of Health, Department of Health and Human Services; NLM is not responsible for the product and does not endorse or recommend this or any other product.";

export default async function DevelopersPage() {
  await connection();
  await requirePageUser();
  const loinc = file(process.cwd(), "config", "LOINC_short_license.txt").trim();
  const script = file(process.cwd(), "examples", "extract.mjs");
  const results = JSON.parse(file(TEST_DATA_DIR, "plain", "result.json")) as Result[];
  const sample = JSON.parse(file(TEST_DATA_DIR, "plain", "p01-diabetes-visit.json")) as { items: unknown[] };
  const missed = results.reduce((n, r) => n + r.missed, 0);
  const items = results.reduce((n, r) => n + r.items, 0);
  return (
    <div className="flex flex-1 flex-col">
      <section className="mx-auto w-full max-w-[1200px] px-6 pt-10 pb-12">
        <PageHeading before="The same with" highlight="one request">
          This script needs no package. It sends a note to Sully M1 once, and keeps an item only when its words stand in the line, character for character.
        </PageHeading>
      </section>
      <section className="flex-1 bg-cream">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 py-12 sm:px-6">
          <Block title="examples/extract.mjs" text={script} />
          <section className="flex flex-col gap-3 rounded-[16px] bg-paper p-6">
            <h2 className="text-[20px] font-medium">What one request leaves out</h2>
            <p className="text-[15px] text-graphite">
              We ran this script live on three samples. It missed {missed} of {items} items. The app missed none of them, because it asks in several requests, reads every item a second time, and says &quot;Unsure, please check&quot; when the readings differ. One request has no second reading, so it never tells you where it is unsure.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[14px]">
                <thead>
                  <tr className="border-b border-fog">
                    <th className="py-2 pr-4 font-medium">Sample</th>
                    <th className="py-2 pr-4 font-medium">Missed</th>
                    <th className="py-2 font-medium">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r) => (
                    <tr key={r.title} className="border-b border-fog">
                      <td className="py-2 pr-4">{r.title}</td>
                      <td className="py-2 pr-4 whitespace-nowrap">
                        {r.missed} of {r.items}
                      </td>
                      <td className="py-2">${r.cost.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <Block title="What comes back (first 4 items of the first sample)" text={JSON.stringify({ items: sample.items.slice(0, 4) }, null, 2)} />
          <Block title="Codes" text={CODES} />
          <Block title="The export of this app" text={EXPORT} />
          <Block title="LOINC notice" text={loinc} />
          <Block title="NLM notice" text={NLM} />
        </div>
      </section>
    </div>
  );
}

function Block({ title, text }: { title: string; text: string }) {
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-[16px] bg-paper p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[20px] font-medium break-words">{title}</h2>
        <CopyButton text={text} />
      </div>
      <pre tabIndex={0} className="max-h-[560px] overflow-auto rounded-[4px] bg-cream p-4 font-mono text-[12px] leading-5 whitespace-pre-wrap break-words">{text}</pre>
    </section>
  );
}
