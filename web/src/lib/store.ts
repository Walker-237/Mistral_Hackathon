"use client";
import { useSyncExternalStore } from "react";
import type { Docs, Profile } from "./types";

/** Everything the visitor sets lives in this browser (localStorage). Nothing is sent anywhere. */
export type Persisted = { companyId: string; custom: Profile | null; docs: Record<string, Docs> };

const KEY = "veille:v1";
const DEFAULT: Persisted = { companyId: "nuageo", custom: null, docs: {} };

let raw: string | null = null;
let value: Persisted = DEFAULT;
const listeners = new Set<() => void>();

function snapshot(): Persisted {
  const now = typeof window === "undefined" ? null : window.localStorage.getItem(KEY);
  if (now !== raw) {
    raw = now;
    try {
      value = now ? { ...DEFAULT, ...(JSON.parse(now) as Partial<Persisted>) } : DEFAULT;
    } catch {
      value = DEFAULT;
    }
  }
  return value;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export function usePersisted(): Persisted {
  return useSyncExternalStore(subscribe, snapshot, () => DEFAULT);
}

export function update(fn: (p: Persisted) => Persisted) {
  const next = fn(snapshot());
  window.localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}
