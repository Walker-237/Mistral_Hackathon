"use client";
import { useSyncExternalStore } from "react";
import type { AnalysisResult, Docs, Profile } from "./types";

export type PlanId = "decouverte" | "pro" | "equipe";

/** Everything the visitor sets lives in this browser (localStorage). Nothing is sent anywhere, except the profile to /api/analyse. */
export type Persisted = {
  companyId: string;
  custom: Profile | null;
  docs: Record<string, Docs>;
  results: Record<string, AnalysisResult>;
  plan: PlanId | null;
  paid: boolean;
};

const KEY = "veille:v2";
const DEFAULT: Persisted = { companyId: "nuageo", custom: null, docs: {}, results: {}, plan: null, paid: false };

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

/** Forget everything (profile, results, plan): used by "Recommencer". */
export function resetAll() {
  window.localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

/** false during server rendering and hydration, true afterwards: lets effects wait for the real localStorage values. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
