"use client";
import { useSyncExternalStore } from "react";
import type { AnalysisResult, Docs, Profile } from "./types";

export type PlanId = "decouverte" | "pro" | "equipe";

/** Everything the visitor sets lives in this browser (localStorage). A profile is sent to /api/analyse for a run, and nowhere else. */
export type Persisted = {
  demo: boolean; // "Mode démo": the 5 fictional companies with precomputed results
  companyId: string;
  customs: Profile[]; // companies created in the profile builder; each has its own results
  docs: Record<string, Docs>;
  results: Record<string, AnalysisResult>;
  plan: PlanId | null;
  paid: boolean;
  runs: { day: string; count: number }; // live analyses started today (UTC day), 3 max
};

const KEY = "veille:v3";
export const RUNS_PER_DAY = 3;
const DEFAULT: Persisted = { demo: false, companyId: "", customs: [], docs: {}, results: {}, plan: null, paid: false, runs: { day: "", count: 0 } };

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

/** Forget everything (profiles, results, plan): used by "Recommencer à zéro". Keeps the daily run counter. */
export function resetAll() {
  update((p) => ({ ...DEFAULT, runs: p.runs }));
}

export const todayUtc = () => new Date().toISOString().slice(0, 10);

/** false during server rendering and hydration, true afterwards: lets effects wait for the real localStorage values. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
