"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useVeille } from "./VeilleProvider";
import DocsEditor from "./DocsEditor";
import { fmtEur } from "@/lib/format";

const Tags = ({ items, muted }: { items: string[]; muted?: boolean }) =>
  items.length ? (
    <div className="flex flex-wrap gap-2">
      {items.map((s) => (
        <span key={s} className={`rounded-full px-3 py-1 text-sm ${muted ? "bg-nogo-bg text-nogo-fg" : "bg-page"}`}>
          {s}
        </span>
      ))}
    </div>
  ) : (
    <p className="text-sm text-muted">n/c</p>
  );

export default function CompanyView() {
  const router = useRouter();
  const { company: c, docs, setDocs, isCustom, restart, refDate } = useVeille();
  const refs = Object.entries(c.references_by_sector ?? {}).filter(([, n]) => n > 0);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
      <div className="space-y-5">
        <div>
          <h1 className="text-[34px] font-light tracking-tight">{c.name}</h1>
          <p className="mt-1 text-[15px] text-muted">{c.description || c.sector}</p>
          {isCustom && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/analyse" className="btn">Relancer l’analyse</Link>
              <button className="btn-ghost" onClick={() => { restart(); router.push("/"); }}>Recommencer à zéro</button>
            </div>
          )}
        </div>
        <section className="card grid grid-cols-2 gap-5 p-6 sm:grid-cols-4">
          {[
            ["Effectif", `${c.team_size || "n/c"}`],
            ["Chiffre d’affaires", c.revenue_eur ? fmtEur(c.revenue_eur) : "n/c"],
            ["Marché maximum", c.max_contract_eur ? fmtEur(c.max_contract_eur) : "n/c"],
            ["Zone", c.remote_ok ? "À distance possible" : `${c.regions.length} départements`],
          ].map(([k, v]) => (
            <div key={k}>
              <p className="text-xs text-muted">{k}</p>
              <p className="mt-1 text-lg font-light">{v}</p>
            </div>
          ))}
        </section>
        <section className="card space-y-6 p-6">
          <div>
            <h2 className="mb-2 text-sm font-semibold">Ce que vous faites</h2>
            <Tags items={c.services} />
          </div>
          <div>
            <h2 className="mb-2 text-sm font-semibold">Ce que vous ne faites pas</h2>
            <Tags items={c.excluded_services} muted />
          </div>
          <div>
            <h2 className="mb-2 text-sm font-semibold">Départements</h2>
            <Tags items={c.regions} />
          </div>
          <div>
            <h2 className="mb-2 text-sm font-semibold">Certifications</h2>
            <Tags items={c.certifications} />
          </div>
          {refs.length > 0 && (
            <div>
              <h2 className="mb-2 text-sm font-semibold">Références par secteur</h2>
              <Tags items={refs.map(([s, n]) => `${s} : ${n}`)} />
            </div>
          )}
        </section>
        {isCustom && (
          <details className="card p-5 text-sm">
            <summary className="cursor-pointer font-medium">Profil au format JSON (comme data/profiles/*.json)</summary>
            <pre className="mt-3 max-h-80 overflow-auto rounded-xl bg-page p-4 text-xs leading-relaxed">{JSON.stringify({ ...c, custom: undefined }, null, 1)}</pre>
          </details>
        )}
      </div>
      <section className="lg:sticky lg:top-6 lg:self-start">
        <h2 className="mb-1 text-lg font-medium">Documents administratifs</h2>
        <p className="mb-4 text-sm text-muted">Ce que vous avez sous la main. Rien n’est téléversé : ces cases servent à cocher les pièces dans chaque dossier et à signaler ce qui manque.</p>
        <DocsEditor docs={docs} onChange={setDocs} refDate={refDate} />
      </section>
    </div>
  );
}
