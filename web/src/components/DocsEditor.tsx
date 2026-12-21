"use client";
import { useState } from "react";
import { X } from "lucide-react";
import { customDocs, DOC_LIST, MAX_CUSTOM_DOCS } from "@/lib/docs";
import type { Docs, DocState } from "@/lib/types";

/** Checklist of the usual legal documents. No upload: the company only says it has them, and until when. */
export default function DocsEditor({ docs, onChange, refDate }: { docs: Docs; onChange: (d: Docs) => void; refDate?: string }) {
  const set = (k: string, patch: Partial<DocState>) => onChange({ ...docs, [k]: { ...(docs as Record<string, DocState>)[k], ...patch } } as Docs);
  const [draft, setDraft] = useState("");
  const mine = customDocs(docs);
  const add = () => {
    const label = draft.replace(/\s+/g, " ").trim().slice(0, 60);
    const key = `x:${label.toLowerCase().replace(/[^a-z0-9à-ÿ]+/g, "-").replace(/^-|-$/g, "") || "doc"}` as const;
    if (!label || key in docs || mine.length >= MAX_CUSTOM_DOCS) return;
    onChange({ ...docs, [key]: { have: true, label } });
    setDraft("");
  };
  const rows = [...DOC_LIST.map((d) => ({ key: d.key as string, label: d.label, hint: d.hint, custom: false })), ...mine.map((c) => ({ key: c.key as string, label: c.label, hint: "document ajouté par vous", custom: true }))];
  return (
    <>
    <ul className="divide-y divide-line rounded-2xl border border-line bg-card">
      {rows.map((d) => {
        const s = (docs as Record<string, DocState>)[d.key];
        return (
          <li key={d.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
              <input type="checkbox" checked={Boolean(s?.have)} onChange={(e) => set(d.key, { have: e.target.checked })} className="h-4 w-4 accent-black" />
              <span>
                <span className="block text-sm font-medium">{d.label}</span>
                <span className="block text-xs text-muted">{d.hint}</span>
              </span>
            </label>
            {d.custom && (
              <button type="button" onClick={() => { const next = { ...docs } as Record<string, DocState>; delete next[d.key]; onChange(next as Docs); }} className="grid h-6 w-6 place-items-center rounded-full hover:bg-line" aria-label={`Retirer ${d.label}`}>
                <X size={13} />
              </button>
            )}
            {s?.have && d.key !== "references" && (
              <div className="flex flex-col items-end gap-1">
                <label className="flex items-center gap-2 text-xs text-muted">
                  Valable jusqu’au
                  <input type="date" value={s?.validity ?? ""} onChange={(e) => set(d.key, { validity: e.target.value || undefined })} className="!w-auto !rounded-lg !px-2 !py-1 !text-sm" />
                </label>
                {refDate && s?.validity && s.validity < refDate && <span className="text-xs text-urgent">Date dépassée : sera signalé « expiré ».</span>}
              </div>
            )}
          </li>
        );
      })}
    </ul>
    {mine.length < MAX_CUSTOM_DOCS && (
      <div className="mt-3 flex gap-2">
        <input value={draft} onChange={(ev) => setDraft(ev.target.value)} onKeyDown={(ev) => { if (ev.key === "Enter") { ev.preventDefault(); add(); } }} maxLength={60} aria-label="Ajouter un document" placeholder="Autre document (ex. Qualibat, attestation MASE)" className="min-w-0 flex-1 rounded-2xl border border-line bg-card px-4 py-2.5 text-sm" />
        <button type="button" onClick={add} className="btn-ghost rounded-full px-4 text-sm">Ajouter</button>
      </div>
    )}
    </>
  );
}
