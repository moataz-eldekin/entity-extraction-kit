import path from "node:path";

/** Local JSON store for accounts and notes (gitignored). */
export const DATA_DIR = path.join(process.cwd(), "data");
/** The made-up notes shipped with the kit (note, answer key, saved replies). */
export const TEST_DATA_DIR = path.join(process.cwd(), "test-data");
/** The LOINC codes that this kit knows, each checked against the public list. */
export const LOINC_FILE = path.join(process.cwd(), "config", "loinc.json");

/** The longest note, in characters. */
export const MAX_NOTE = 12_000;
export const MAX_FILE_BYTES = 200_000;
/** A run that is older than this has stopped (for example, the server was restarted). */
export const RUN_TIMEOUT_MS = 6 * 60_000;

/** Sully prices in US dollars, from docs-sully/pricing.md. */
export const PRICES = { m1In: 1.5 / 1e6, m1CachedIn: 0.3 / 1e6, m1Out: 4.6 / 1e6 };

export type SullyConfig = { accountId: string; apiKey: string; baseUrl: string; demo: boolean };

/** Reads Sully settings from .env.local. Without an API key the app runs in demo mode. */
export function getSullyConfig(): SullyConfig {
  const apiKey = (process.env.SULLY_API_KEY ?? "").trim();
  const accountId = (process.env.SULLY_ACCOUNT_ID ?? "").trim();
  const baseUrl = ((process.env.SULLY_API_BASE_URL ?? "").trim() || "https://api.sully.ai").replace(/\/+$/, "");
  return { accountId, apiKey, baseUrl, demo: apiKey === "" };
}

export const isDemoMode = (): boolean => getSullyConfig().demo;
