"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { Field, Input, Select } from "@/components/ui/Field";
import { api, asAppError, postJson, sendJson } from "@/lib/client";
import { useFocusAfter } from "@/lib/live";
import type { AppError, User } from "@/lib/types";

const ROLE = { admin: "Admin", reviewer: "Reviewer", reader: "Reader" };

export function PeopleManager({ people }: { people: User[] }) {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", role: "reviewer", password: "" });
  const [reset, setReset] = useState<{ id: string; password: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [done, setDone] = useState("");

  const status = useFocusAfter<HTMLParagraphElement>(busy);

  async function act(fn: () => Promise<unknown>, after: () => void, said: string) {
    setBusy(true);
    setError(null);
    setDone("");
    try {
      await fn();
      after();
      setDone(said);
      router.refresh();
    } catch (err) {
      setError(asAppError(err));
    } finally {
      setBusy(false);
    }
  }
  const add = (e: FormEvent) => {
    e.preventDefault();
    void act(() => postJson("/api/people", form), () => setForm({ name: "", email: "", role: "reviewer", password: "" }), "The account is added.");
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
      <ul className="flex flex-col gap-3">
        {people.map((p) => (
          <li key={p.id} className="flex flex-col gap-3 rounded-[16px] bg-paper p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[16px] font-medium">{p.name}</p>
                <p className="text-[14px] break-all text-graphite">{p.email}</p>
              </div>
              <Badge>{ROLE[p.role]}</Badge>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              {reset?.id === p.id ? (
                <>
                  <label className="flex flex-col gap-1 text-[13px]">
                    New password for {p.name}
                    <Input type="password" autoComplete="new-password" className="!w-[220px]" value={reset.password} onChange={(e) => setReset({ id: p.id, password: e.target.value })} />
                  </label>
                  <Button size="sm" disabled={busy} onClick={() => void act(() => sendJson(`/api/people/${p.id}`, "PATCH", { password: reset.password }), () => setReset(null), `The password of ${p.name} is changed.`)}>
                    Save
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setReset(null)}>
                    Cancel
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => setReset({ id: p.id, password: "" })}>
                  Set a new password
                </Button>
              )}
              {p.role === "admin" ? null : (
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => window.confirm(`Remove the login of ${p.name}? Notes and decisions stay.`) && void act(() => api(`/api/people/${p.id}`, { method: "DELETE" }), () => undefined, `The login of ${p.name} is removed.`)}>
                  Remove
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="flex flex-col gap-4 rounded-[16px] bg-paper p-6">
        <h2 className="text-[18px] font-medium">Add a person</h2>
        <Field label="Name" htmlFor="p-name">
          <Input id="p-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </Field>
        <Field label="Email" htmlFor="p-email">
          <Input id="p-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        </Field>
        <Field label="Role" htmlFor="p-role">
          <Select id="p-role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="reviewer">Reviewer</option>
            <option value="reader">Reader</option>
          </Select>
        </Field>
        <Field label="Password" htmlFor="p-password" hint="At least 8 characters.">
          <Input id="p-password" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} />
        </Field>
        <Button type="submit" disabled={busy}>
          {busy ? "Saving" : "Add"}
        </Button>
        <p ref={status} tabIndex={-1} role="status" className="text-[14px] text-graphite">
          {done}
        </p>
        {error ? <ErrorNotice error={error} /> : null}
      </form>
    </div>
  );
}
