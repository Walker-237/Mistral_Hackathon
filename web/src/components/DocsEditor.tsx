"use client";
import { DOC_LIST } from "@/lib/docs";
import type { DocKey, Docs } from "@/lib/types";

/** Checklist of the usual legal documents. No upload: the company only says it has them, and until when. */
export default function DocsEditor({ docs, onChange, refDate }: { docs: Docs; onChange: (d: Docs) => void; refDate?: string }) {
  const set = (k: DocKey, patch: Partial<Docs[DocKey]>) => onChange({ ...docs, [k]: { ...docs[k], ...patch } });
  return (
    <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
      {DOC_LIST.map((d) => {
        const s = docs[d.key];
        return (
          <li key={d.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
              <input type="checkbox" checked={s.have} onChange={(e) => set(d.key, { have: e.target.checked })} className="h-4 w-4 accent-black" />
              <span>
                <span className="block text-sm font-medium">{d.label}</span>
                <span className="block text-xs text-muted">{d.hint}</span>
              </span>
            </label>
            {s.have && d.key !== "references" && (
              <div className="flex flex-col items-end gap-1">
                <label className="flex items-center gap-2 text-xs text-muted">
                  Valable jusqu’au
                  <input type="date" value={s.validity ?? ""} onChange={(e) => set(d.key, { validity: e.target.value || undefined })} className="!w-auto !rounded-lg !px-2 !py-1 !text-sm" />
                </label>
                {refDate && s.validity && s.validity < refDate && <span className="text-xs text-urgent">Date dépassée : sera signalé « expiré ».</span>}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
