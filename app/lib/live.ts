"use client";

/**
 * A page never shows a final state that the server has not confirmed.
 *
 * The browser keeps old copies of pages: Back and Forward, a second tab, and a page that was asleep all show how things were.
 * So the copy that came with the page is only a first copy. `checked` turns true when the server has answered, and false again
 * each time the page comes back (shown again, focused, or no longer hidden) and each time a check fails. While it is false,
 * the page shows "Checking..." in the place of every final state. An answer to a question from before the page came back
 * does not count: it may be old. The same goes for the answer to a save that comes late: it can bring newer data, but it never
 * confirms the state. The page then asks again.
 *
 * Buttons and text fields never depend on `checked`: a click that also focuses the window must not be lost, and the server
 * refuses a save from an old copy anyway.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { api, asAppError, ClientError } from "./client";
import type { AppError } from "./types";

const CHECK_TIMEOUT_MS = 8_000;
/** A page that stays open and in view is read again this often. */
const IDLE_MS = 15_000;
const RETRY_MS = 3_000;
/** The answer to a save tells how things were when the server saved. After this long, somebody else may have changed them. */
const LATE_MS = 2_000;

export type Live<T> = {
  data: T;
  checked: boolean;
  /** Why the last check failed. `gone` means that this person may not see it (any more). */
  problem?: AppError;
  gone: boolean;
  /** Runs a save, and puts its answer on the page when it is not older than what is there. Throws what the save throws. */
  save: (send: () => Promise<unknown>) => Promise<T>;
  /** Asks the server now. Undefined when that failed. */
  refresh: () => Promise<T | undefined>;
};

/** `read` takes the data out of the answer. `newer` says if an answer may replace what is on the page. Both must be stable. */
export function useLive<T>(url: string, initial: T, read: (answer: unknown) => T, options: { newer?: (next: T, now: T) => boolean; every?: (now: T) => number | undefined } = {}): Live<T> {
  const { newer, every } = options;
  const [data, setData] = useState(initial);
  const [checked, setChecked] = useState(false);
  const [problem, setProblem] = useState<AppError>();
  const [gone, setGone] = useState(false);
  const visit = useRef(0);
  /** The newest data, the number of the last question, and the last question whose answer is on the page. */
  const now = useRef(initial);
  const asked = useRef(0);
  const shown = useRef(0);

  /** True when the answer is on the page now. An older one changes nothing: not the data, and not what is confirmed. */
  const put = useCallback(
    (d: T, question: number): boolean => {
      if (newer ? !newer(d, now.current) : question < shown.current) return false;
      now.current = d;
      shown.current = Math.max(shown.current, question);
      setData(d);
      return true;
    },
    [newer],
  );
  const confirm = useCallback(() => {
    setChecked(true);
    setProblem(undefined);
    setGone(false);
  }, []);
  const refresh = useCallback(async () => {
    const mine = visit.current;
    const question = ++asked.current;
    try {
      const d = read(await api<unknown>(url, { cache: "no-store" }, CHECK_TIMEOUT_MS));
      if (!d) throw new Error("The server gave an unexpected answer.");
      if (mine !== visit.current) return undefined;
      if (put(d, question)) confirm();
      return now.current;
    } catch (err) {
      if (mine !== visit.current || question < shown.current) return undefined;
      setChecked(false);
      setProblem(asAppError(err));
      setGone(err instanceof ClientError && [401, 403, 404].includes(err.status ?? 0));
      return undefined;
    }
  }, [url, read, put, confirm]);
  const save = useCallback(
    async (send: () => Promise<unknown>) => {
      const mine = visit.current;
      const question = ++asked.current;
      const start = Date.now();
      const d = read(await send());
      const fits = put(d, question);
      if (fits && mine === visit.current && Date.now() - start < LATE_MS) confirm();
      else {
        if (fits) setChecked(false);
        void refresh();
      }
      return d;
    },
    [read, put, confirm, refresh],
  );

  useEffect(() => {
    const back = () => {
      // Out of sight: the old state goes away now, so it is not the first thing on the screen later.
      visit.current += 1;
      flushSync(() => setChecked(false));
      if (document.visibilityState === "visible") void refresh();
    };
    const first = setTimeout(() => void refresh(), 0);
    window.addEventListener("pageshow", back);
    window.addEventListener("focus", back);
    document.addEventListener("visibilitychange", back);
    return () => {
      clearTimeout(first);
      window.removeEventListener("pageshow", back);
      window.removeEventListener("focus", back);
      document.removeEventListener("visibilitychange", back);
    };
  }, [refresh]);

  const wait = problem ? RETRY_MS : (every?.(data) ?? IDLE_MS);
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && void refresh(), wait);
    return () => clearInterval(t);
  }, [wait, refresh]);

  return { data, checked, problem, gone, save, refresh };
}

/**
 * After a save, the pressed button is often gone or was off for a moment, and the keyboard would start again at the top of the
 * page. Put the ref on the heading of the same part (with tabIndex -1): when the focus was lost, it goes there. `open` is for a
 * part that opens and closes without a save.
 */
export function useFocusAfter<T extends HTMLElement>(busy: boolean, open = false) {
  const ref = useRef<T>(null);
  const was = useRef<string>(undefined);
  useEffect(() => {
    const now = `${busy} ${open}`;
    const lost = !document.activeElement || document.activeElement === document.body;
    if (was.current !== undefined && was.current !== now && !busy && lost) ref.current?.focus();
    was.current = now;
  }, [busy, open]);
  return ref;
}
