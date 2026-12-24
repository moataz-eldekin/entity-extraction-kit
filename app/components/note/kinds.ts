import type { Kind } from "@/lib/types";

/** The color of a kind. It never stands alone: the name of the kind is always written beside it. */
export const TINT: Record<Kind, string> = {
  medicine: "bg-sky text-ink",
  problem: "bg-sage text-ink",
  lab: "bg-fog text-ink",
  procedure: "bg-cream text-ink ring-1 ring-ink/40 ring-inset",
  allergy: "bg-ink text-paper",
};
