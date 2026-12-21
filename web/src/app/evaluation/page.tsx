import { Info, TriangleAlert } from "lucide-react";
import { evaluation, profiles } from "@/lib/data";
import { pct } from "@/lib/format";
import type { EvalSet } from "@/lib/types";

export const metadata = { title: "Évaluation · Veille" };

const NAMES: Record<string, string> = {
  "Always no-go": "Toujours NO-GO",
  "Keyword baseline": "Mots-clés (référence)",
  "Agent, original run": "Agent, première version",
  "Agent, after error analysis": "Agent, après analyse d’erreurs",
  Agent: "Agent (figé)",
};
const SET: Record<string, { title: string; process: string; tag: string }> = {
  v1: { title: "Développement · étiquettes v1", process: "Étiquettes faites à l’aveugle par une personne, rapidement ; motifs peu détaillés.", tag: "agent corrigé sur ce jeu" },
  v2: { title: "Développement · étiquettes v2", process: "La même personne a révisé v1 après avoir vu les désaccords de l’agent (9 étiquettes GO sur 13 inversées). Pas indépendant de l’agent.", tag: "non indépendant" },
  holdout: { title: "Jeu de validation · 20 nouvelles paires", process: "Étiquettes à l’aveugle sur des paires jamais vues, agent, règles et prompt figés. Le seul test propre.", tag: "le seul test propre" },
};
const find = (s: EvalSet, p: string) => s.systems.find((x) => x.name.startsWith(p))!;

function Table({ set }: { set: EvalSet }) {
  const meta = SET[set.id];
  const clean = set.id === "holdout";
  return (
    <section className="card p-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-medium">{meta.title}</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${clean ? "bg-accent-tint text-accent-ink" : "bg-warn-bg text-warn-fg"}`}>{meta.tag}</span>
        <span className="ml-auto text-xs text-muted">
          {set.pairs} paires · {set.go} GO · {set.pairs - set.go} NO-GO
        </span>
      </div>
      <p className="mt-1.5 text-sm text-muted">{meta.process}</p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[680px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="py-2 pr-3 font-medium">Système</th>
              <th className="whitespace-nowrap py-2 pr-3 font-medium">Accord avec les étiquettes</th>
              <th className="py-2 pr-3 font-medium">GO annoncés</th>
              <th className="py-2 pr-3 font-medium">Précision GO</th>
              <th className="py-2 font-medium">Rappel GO</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {set.systems.map((s) => {
              const agent = s.name.startsWith("Agent");
              const final = s.name === "Agent" || s.name.includes("after");
              return (
                <tr key={s.name} className={final ? "font-semibold" : ""}>
                  <td className="py-3 pr-3">{NAMES[s.name] ?? s.name}</td>
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-3">
                      <span className="w-32 shrink-0 whitespace-nowrap tabular-nums">
                        {s.agree}/{s.n} ({pct(s.agree, s.n)})
                      </span>
                      <span className="hidden h-1.5 w-28 rounded-full bg-page sm:block">
                        <span className={`block h-full rounded-full ${agent ? "bg-accent" : "bg-ink/25"}`} style={{ width: `${(s.agree / s.n) * 100}%` }} />
                      </span>
                    </div>
                  </td>
                  <td className="whitespace-nowrap py-3 pr-3 tabular-nums">{s.go_answers}</td>
                  <td className="whitespace-nowrap py-3 pr-3 tabular-nums">{s.go_answers ? `${pct(s.tp, s.go_answers)} (${s.tp}/${s.go_answers})` : "n/c"}</td>
                  <td className="whitespace-nowrap py-3 tabular-nums">{`${pct(s.tp, s.positives)} (${s.tp}/${s.positives})`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted hover:text-ink">Accord par entreprise</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[600px] text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-1.5 pr-3 font-medium">Système</th>
                {profiles.map((p) => (
                  <th key={p.id} className="py-1.5 pr-3 font-medium">
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {set.systems.map((s) => (
                <tr key={s.name} className="border-t border-line">
                  <td className="py-1.5 pr-3">{NAMES[s.name] ?? s.name}</td>
                  {profiles.map((p) => (
                    <td key={p.id} className="py-1.5 pr-3 tabular-nums">
                      {s.by_profile[p.id] ? `${s.by_profile[p.id].agree}/${s.by_profile[p.id].n}` : "-"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

export default function EvaluationPage() {
  const hold = evaluation.find((s) => s.id === "holdout")!;
  const agent = find(hold, "Agent");
  const kw = find(hold, "Keyword");
  const none = find(hold, "Always");

  const callouts = [
    {
      icon: <TriangleAlert size={18} />,
      title: "L’agent n’a pas battu « toujours NO-GO »",
      text: `Sur le jeu de validation, il s’accorde avec les étiquettes ${pct(agent.agree, agent.n)} du temps, contre ${pct(none.agree, none.n)} pour une réponse NO-GO systématique. Sur le jeu de développement, il fait seulement égalité.`,
    },
    {
      icon: <TriangleAlert size={18} />,
      title: "Prudent, mais il rate des GO",
      text: `Il annonce ${agent.go_answers} GO sur ${agent.n} (les mots-clés : ${kw.go_answers}) : beaucoup moins de bruit. Mais il ne retrouve que ${agent.tp} des ${agent.positives} GO étiquetés, contre ${kw.tp} pour les mots-clés, au prix de ${kw.go_answers - kw.tp} fausses alertes.`,
    },
    {
      icon: <Info size={18} />,
      title: "Petits échantillons, une seule personne",
      text: "20 paires, 8 GO : une paire déplace un score de 5 points. Les étiquettes viennent d’une seule personne, et seules 3 sur 20 ont un motif écrit. Un second étiqueteur indépendant est prévu. Une partie de l’accord de l’agent vient de règles déterministes (zone, plafond de montant), pas du modèle.",
    },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-[34px] font-light tracking-tight">Évaluation</h1>
        <p className="mt-1 text-[15px] text-muted">Les recommandations de l’agent comparées à des étiquettes faites à la main. Trois jeux, produits différemment : ils ne sont pas interchangeables.</p>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {callouts.map((c) => (
          <div key={c.title} className="rounded-[20px] bg-warn-bg p-5 text-warn-fg">
            <div className="flex items-center gap-2 font-semibold">
              {c.icon}
              <span className="text-[15px] leading-snug">{c.title}</span>
            </div>
            <p className="mt-2 text-sm leading-relaxed">{c.text}</p>
          </div>
        ))}
      </div>

      {evaluation.map((s) => (
        <Table key={s.id} set={s} />
      ))}

      <section className="rounded-[20px] border border-dashed border-line-strong p-5">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-medium">Jeu de validation · second étiqueteur</h2>
          <span className="rounded-full bg-nogo-bg px-2.5 py-0.5 text-xs text-nogo-fg">en attente</span>
        </div>
        <p className="mt-1.5 text-sm text-muted">Une deuxième personne, indépendante, étiquette les mêmes 20 paires avec un motif écrit pour chacune ; l’accord entre étiqueteurs sera calculé ici.</p>
      </section>

      <section className="card p-6">
        <h2 className="text-lg font-medium">Méthode</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ink/80">
          <li>Chaque avis du BOAMP passe un pré-filtre (code CPV, zone, délai) puis une lecture par Mistral : nature de l’achat, exigences, GO / NO-GO avec motifs cités.</li>
          <li>Deux règles déterministes s’appliquent avant le modèle : hors zone d’intervention, et montant au-dessus du plafond de l’entreprise.</li>
          <li>Les décisions sont comparées à des étiquettes manuelles, à une alerte par mots-clés et à la réponse « toujours NO-GO ». Le jeu de validation a été étiqueté avant de voir la moindre sortie de l’agent.</li>
          <li>Limites : les pièces de consultation (RC, DCE) ne sont pas lues, seul l’avis l’est ; les profils sont fictifs ; une citation vérifiée prouve que les mots existent, pas que le raisonnement est juste.</li>
        </ol>
        <p className="mt-3 text-xs text-muted">Les décisions affichées dans « Aujourd’hui » sont la sortie brute de l’agent sur des avis publiés du 13 au 16 décembre, non relue et hors évaluation.</p>
      </section>
    </div>
  );
}
