// Shared types used by the server and the browser.

/** A friendly error that is safe to show in the UI. */
export type AppError = { title: string; message: string; status?: number | null; code?: string; requestId?: string };

/** One request that the app made, recorded for the API calls panel. */
export type ApiCall = {
  id: string;
  label: string;
  method: string;
  path: string;
  requestHeaders: Record<string, string>;
  requestBody?: string; // truncated for display
  status: number | null;
  ok: boolean;
  latencyMs: number;
  requestId?: string;
  responsePreview?: string;
  error?: string;
  curl: string;
  demo: boolean;
  note?: string;
  /** What this call cost in US dollars, from the Sully price list. */
  cost?: number;
  at: string;
};

/** One numbered line of the note. from and to are character positions (to is not included). */
export type Line = { n: number; from: number; to: number };

export const KINDS = ["medicine", "problem", "lab", "procedure", "allergy"] as const;
export type Kind = (typeof KINDS)[number];
export const LABELS = ["present", "denied", "family", "past", "planned", "stopped", "unsure"] as const;
export type Label = (typeof LABELS)[number];
export const FIELDS = ["strength", "dose", "way", "value", "unit", "when", "reaction"] as const;
export type FieldName = (typeof FIELDS)[number];
export const FIELDS_OF: Record<Kind, FieldName[]> = { medicine: ["strength", "dose", "way"], lab: ["value", "unit", "when"], allergy: ["reaction"], problem: [], procedure: [] };

/** Words of the note, as a place in it. The words themselves are always read from the note. */
export type Span = { from: number; to: number };

/** One item that M1 pointed at, after code found its words in the note. */
export type Found = {
  id: string;
  kind: Kind;
  line: number;
  name: Span;
  fields: Partial<Record<FieldName, Span>>;
  /** What the app shows. "unsure" when the two readings do not agree. */
  label: Label;
  /** What each of the two readings said, and "stopped" when the look at the whole note speaks against the medicine. */
  readings: string[];
  /** Why the label is "unsure", in words for the reader. */
  why?: string;
  /** Fields that a person should check, with the reason. */
  check?: Partial<Record<FieldName, string>>;
};

/** One code of a public list. */
export type CodeOption = { system: string; code: string; name: string; version: string; note?: string; similar?: true };
/** `suggested` is set only when the written words themselves are the name in the list and one code has it. */
export type CodeAnswer = { state: "one" | "choose" | "similar" | "none" | "failed"; options: CodeOption[]; suggested?: string; why?: string };
