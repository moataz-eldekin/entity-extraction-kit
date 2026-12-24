"use client";

/**
 * Typed text that is not saved yet. It is kept in the browser tab (sessionStorage), so a failed save, a timeout or a reload
 * never loses it. It is removed only after the server confirms the save.
 */
import { useCallback, useSyncExternalStore } from "react";

const memory = new Map<string, string>();
const listeners = new Set<() => void>();
const PREFIX = "entity-extraction:";

export function read(key: string): string | null {
  if (memory.has(key)) return memory.get(key)!;
  try {
    return sessionStorage.getItem(PREFIX + key);
  } catch {
    return null; // storage is blocked: the text lives as long as the page
  }
}
export function write(key: string, value: string | null) {
  if (value === null) memory.delete(key);
  else memory.set(key, value);
  try {
    if (value === null) sessionStorage.removeItem(PREFIX + key);
    else sessionStorage.setItem(PREFIX + key, value);
  } catch {
    // storage is blocked or full: the memory copy is used
  }
  listeners.forEach((l) => l());
}
/** Every key with this start, in a steady order. */
export function keysOf(start: string): string[] {
  const keys = new Set([...memory.keys()]);
  try {
    for (let i = 0; i < sessionStorage.length; i++) if (sessionStorage.key(i)!.startsWith(PREFIX)) keys.add(sessionStorage.key(i)!.slice(PREFIX.length));
  } catch {
    // storage is blocked: the memory has them all
  }
  return [...keys].filter((k) => k.startsWith(start)).sort();
}
export const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** The draft for a key (or the saved text when there is none), a setter, and "forget" for after a save. */
export function useDraft(key: string, saved = ""): [string, (v: string) => void, (sent?: string) => void] {
  const draft = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
  const set = useCallback((v: string) => write(key, v), [key]);
  // Text typed while the save was on its way is not in `sent`, so it stays.
  const forget = useCallback(
    (sent?: string) => {
      if (sent === undefined || read(key) === sent || read(key) === null) write(key, null);
    },
    [key],
  );
  return [draft ?? saved, set, forget];
}

/**
 * A name for a form that adds something. The same content gets the same name until it is changed, so a form that is sent again
 * after its answer got lost does not add a second one.
 */
export function formKey(key: string, content: string): string {
  try {
    const old = JSON.parse(read(key) ?? "") as { content: string; name: string };
    if (old.content === content) return old.name;
  } catch {
    // no name yet
  }
  const name = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  write(key, JSON.stringify({ content, name }));
  return name;
}
/** After the form went through: the same content again is a new one. */
export const forgetFormKey = (key: string) => write(key, null);
