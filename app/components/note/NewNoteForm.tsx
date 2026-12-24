"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { api, asAppError } from "@/lib/client";
import { forgetFormKey, formKey, useDraft } from "@/lib/drafts";
import type { Sample } from "@/lib/samples";
import type { AppError } from "@/lib/types";

const SOURCES = { sample: "A made-up sample", note: "Your own note" };
type Source = keyof typeof SOURCES;

export function NewNoteForm({ userId, samples, demo }: { userId: string; samples: Sample[]; demo: boolean }) {
  const router = useRouter();
  const [source, setSource] = useState<Source>("sample");
  const [slug, setSlug] = useState(samples[0]?.slug ?? "");
  const [title, setTitle, forgetTitle] = useDraft(`${userId}:new-title`);
  const [text, setText, forgetText] = useDraft(`${userId}:new-text`);
  const [file, setFile] = useState<File | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    if (source === "sample") form.set("sample", slug);
    else {
      form.set("title", title);
      if (allowed) form.set("allowed", "yes");
      if (file) form.set("file", file);
      else form.set("text", text);
    }
    const keyName = `${userId}:new-key`;
    form.set("key", formKey(keyName, JSON.stringify([...form.entries()].map(([k, v]) => [k, v instanceof File ? [v.name, v.size, v.lastModified] : v]))));
    try {
      const { id } = await api<{ id: string }>("/api/notes", { method: "POST", body: form });
      forgetFormKey(keyName);
      if (source === "note") {
        forgetTitle(title);
        if (!file) forgetText(text);
      }
      router.push(`/notes/${id}`);
    } catch (err) {
      setError(asAppError(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
      <div className="flex min-w-0 flex-col gap-6 rounded-[16px] bg-paper p-5 md:p-8">
        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-2 text-[14px] font-medium">What do you want to add?</legend>
          {(Object.keys(SOURCES) as Source[]).map((k) => (
            <label key={k} className={`cursor-pointer rounded-full border px-5 py-2.5 text-[15px] font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink ${source === k ? "border-ink bg-cream" : "border-fog"}`}>
              <input type="radio" name="source" className="sr-only" checked={source === k} onChange={() => setSource(k)} />
              {SOURCES[k]}
            </label>
          ))}
        </fieldset>
        {source === "sample" ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[14px] font-medium">Samples. The people and the notes are made up.</legend>
            {samples.map((s) => (
              <label key={s.slug} className={`flex cursor-pointer gap-3 rounded-[12px] border p-4 has-focus-visible:outline-2 has-focus-visible:outline-ink ${slug === s.slug ? "border-ink bg-cream" : "border-fog hover:bg-cream/60"}`}>
                <input type="radio" name="sample" className="mt-1 h-4 w-4 shrink-0 accent-ink" checked={slug === s.slug} onChange={() => setSlug(s.slug)} />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-[16px] font-medium">{s.title}</span>
                  <span className="text-[14px] text-graphite">
                    {s.type[0].toUpperCase() + s.type.slice(1)}. {s.about}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
        ) : (
          <div className="flex flex-col gap-5">
            {demo ? <ErrorNotice error={{ title: "Demo mode", message: 'Without Sully keys, M1 cannot read your note. You can add it, and the page will say "Not checked, a person must read it". You can still add items by hand.' }} /> : null}
            <Field label="Title" htmlFor="title" hint="Do not put a patient's name in the title.">
              <Input id="title" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} placeholder="For example: Clinic note, December 24, room 3" />
            </Field>
            <Field label="Paste the note" htmlFor="text" hint="At most 12,000 characters. The app keeps every character as it is.">
              <Textarea id="text" rows={14} value={text} disabled={Boolean(file)} onChange={(e) => setText(e.target.value)} />
            </Field>
            <Field label="Or open a .txt file" htmlFor="file" hint="Plain text, saved as UTF-8.">
              <Input id="file" type="file" accept=".txt,text/plain" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </Field>
            {file ? <p className="text-[14px] break-words text-graphite">The app uses the file {file.name}, not the text above.</p> : null}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-6">
        <section aria-labelledby="notice" className="flex flex-col gap-3 rounded-[16px] bg-paper p-6 text-[14px]">
          <h2 id="notice" className="text-[16px] font-medium">
            Before you add a real note
          </h2>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-graphite">
            <li>The whole note goes to Sully M1. You need a signed BAA with Sully for that, and your own review of this app.</li>
            <li>The names of medicines, without the rest of the note, go to RxNav, a public service of the U.S. National Library of Medicine.</li>
            <li>The note stays on this server until somebody deletes it.</li>
          </ul>
          {source === "sample" ? (
            <p>The samples are made up, so they need no permission.{demo ? " M1's answers are saved from a live run, so this costs nothing." : " This asks M1 live, for about 2 cents."}</p>
          ) : (
            <label className="flex gap-3 rounded-[12px] bg-cream p-3">
              <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-ink" checked={allowed} onChange={(e) => setAllowed(e.target.checked)} />
              <span>We are allowed to use this note here and to send it to Sully.</span>
            </label>
          )}
        </section>
        {error ? <ErrorNotice error={error} /> : null}
        <Button type="submit" disabled={busy}>
          {busy ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" strokeWidth={1.5} /> : null}
          {busy ? "Adding" : source === "note" ? "Add the note" : "Add the sample"}
        </Button>
      </div>
    </form>
  );
}
