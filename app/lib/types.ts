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
  /** Details that a person should check, with the reason. Also for a detail that M1 gave and that the app could not place. */
  check?: Partial<Record<FieldName, string>>;
};

/** One code of a public list. */
export type CodeOption = { system: string; code: string; name: string; version: string; note?: string; similar?: true };
/** `suggested` is set only when the written words themselves are the name in the list and one code has it. */
export type CodeAnswer = {
  state: "one" | "choose" | "similar" | "none" | "failed";
  options: CodeOption[];
  suggested?: string;
  why?: string;
  /** The code depends on what was tested, and the note does not say it in the name. The app can ask once for a block of lab lines. */
  ask?: "sample";
};
/** What a person said was tested. "each" = not the same for the whole block, so every item is decided on its own. */
export const SAMPLES = ["blood", "urine", "each"] as const;
export type Sample = (typeof SAMPLES)[number];

// ---------- The app ----------

export type Role = "admin" | "reviewer" | "reader";
export type User = { id: string; role: Role; email: string; name: string; createdAt: string };
export type StoredAccount = User & { passwordHash: string };
export type By = { by: string; byId: string; at: string };

/** One item of a note: what M1 pointed at, or what a person added. Its words are always read from the note. */
export type Item = {
  id: string;
  /** Goes up with every change of this item. A decision names it, so nobody decides on something they have not seen. */
  rev: number;
  from: "m1" | "person";
  kind: Kind;
  name: Span;
  fields: Partial<Record<FieldName, Span>>;
  label: Label;
  why?: string;
  check?: Partial<Record<FieldName, string>>;
  /** A person set the kind, the label or the words. */
  setBy?: By;
  code?: CodeAnswer;
  confirmed?: By & { code: CodeOption | null };
  removed?: By;
  /** An earlier confirmation that does not count any more. The page shows it, and one click confirms it again. */
  was?: By & { label: Label; code: CodeOption | null };
  /** Why a person has to look at this item on its own: the note changed, or a newer reading says something else. */
  again?: string;
  /** The label that M1 gave in its last reading. */
  m1?: Label;
  sample?: By & { is: Sample };
  /** The last reading of the note did not find this item. A decision of a person stays, with this sign beside it. */
  missed?: true;
  /** A person answered a question about this item. Only for the count of answered questions. */
  asked?: true;
};

/** Words that M1 pointed at and that are not an item. They stay on the page until a person says that they looked at them. */
export type Maybe = { id: string; kind: Kind; name: Span; why?: string; seen?: By };
/** Something that M1 gave and that has no place in the note. `words` are the words of M1 and not of the note. */
export type Unplaced = { id: string; words: string; why: string; seen?: By };

export type NotChecked = { what: string; why: string };
export type Note = {
  id: string;
  clientKey?: string;
  createdAt: string;
  updatedAt: string;
  /** Goes up with every change of anything in the note. */
  version: number;
  demo: boolean;
  title: string;
  sourceName: string;
  sample?: string;
  createdBy: { id: string; name: string };
  allowed?: { by: string; at: string };
  text: string;
  /** Goes up when the words of the note change. */
  textRev: number;
  lines: Line[];
  items: Item[];
  maybe: Maybe[];
  unplaced: Unplaced[];
  orders: number[];
  notChecked: NotChecked[];
  /** Lines that were changed or added after M1 read the note. */
  unread: number[];
  /** The words were changed after M1 read the note, and M1 has not read all of it again. Until then the export is empty. */
  changed?: By;
  /** Set when M1 has read the note at least once and at least one part of its answers could be used. */
  readAt?: string;
  run?: { id: string; startedAt: string; server: string };
  error?: AppError;
  log: (By & { what: string })[];
  calls: ApiCall[];
};
/** A note as the browser gets it. */
export type NoteView = Omit<Note, "run" | "clientKey"> & { running: boolean; canEdit: boolean };
export type NoteRow = { id: string; title: string; createdAt: string; createdBy: string; sourceName: string; running: boolean; notChecked: boolean; open: number; unsure: number; confirmed: number };
