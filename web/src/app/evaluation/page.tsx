import { evaluation, getProfiles } from "@/lib/data";
import { pct } from "@/lib/format";
import type { EvalSet } from "@/lib/types";
import { Chip, PageHeader } from "@/components/ui";

export const metadata = { title: "Evaluation | TenderWatch" };

const find = (set: EvalSet, name: string) => set.systems.find((s) => s.name.startsWith(name))!;

function SetCard({ set }: { set: EvalSet }) {
  const profiles = getProfiles();
  const clean = set.id === "holdout";
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold">{set.title}</h2>
        {clean ? <Chip tone="accent">the only clean test</Chip> : <Chip tone="warn">tuned on this set</Chip>}
        <span className="ml-auto text-xs text-muted">
          {set.pairs} pairs · {set.go} labeled GO · {set.pairs - set.go} NO-GO
        </span>
      </div>
      <p className="mt-1.5 text-sm text-muted">{set.process}</p>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="py-2 pr-3 font-medium">System</th>
              <th className="py-2 pr-3 font-medium">Agreement with labels</th>
              <th className="py-2 pr-3 font-medium">GO answers</th>
              <th className="py-2 pr-3 font-medium">GO precision</th>
              <th className="py-2 font-medium">GO recall</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {set.systems.map((s) => {
              const isAgent = s.name.startsWith("Agent");
              const isFinal = s.name === "Agent" || s.name.includes("after");
              return (
                <tr key={s.name} className={isFinal ? "font-semibold" : ""}>
                  <td className="py-3 pr-3">{s.name}</td>
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-3">
                      <span className="w-24 shrink-0 tabular-nums">
                        {s.agree}/{s.n} ({pct(s.agree, s.n)})
                      </span>
                      <span className="hidden h-1.5 w-28 rounded-full bg-bg sm:block">
                        <span className={`block h-full rounded-full ${isAgent ? "bg-accent" : "bg-ink/25"}`} style={{ width: `${(s.agree / s.n) * 100}%` }} />
                      </span>
                    </div>
                  </td>
                  <td className="py-3 pr-3 tabular-nums">{s.go_answers}</td>
                  <td className="py-3 pr-3 tabular-nums">{s.go_answers ? `${pct(s.tp, s.go_answers)} (${s.tp})` : "n/a"}</td>
                  <td className="py-3 tabular-nums">{`${pct(s.tp, s.positives)} (${s.tp} of ${s.positives})`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted hover:text-ink">Agreement by company</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[560px] text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-1.5 pr-3 font-medium">System</th>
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
                  <td className="py-1.5 pr-3">{s.name}</td>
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

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Evaluation"
        subtitle="How well do the agent's go / no-go answers match hand labels? Three label sets, from one labeler, produced differently: they are not interchangeable."
      />

      <section className="card border-accent/30 bg-accent-soft/40 p-5">
        <h2 className="text-base font-semibold">The honest reading</h2>
        <ul className="mt-2 space-y-2 text-sm leading-relaxed text-ink/80">
          <li>
            <b>The agent is conservative.</b> On the hold-out it says GO on {agent.go_answers} of {agent.n} tenders, where a keyword alert says GO on {kw.go_answers}. It makes {agent.go_answers - agent.tp} false GOs
            against {kw.go_answers - kw.tp} for the keywords: it removes most of the noise.
          </li>
          <li>
            <b>Its recall is low.</b> It finds {agent.tp} of the {agent.positives} labeled GOs; the keyword alert finds {kw.tp}, at the price of {kw.go_answers - kw.tp} false alarms.
          </li>
          <li>
            <b>It did not beat &ldquo;always no-go&rdquo; on agreement.</b> It ties on the development set and is below on the hold-out ({pct(agent.agree, agent.n)} against {pct(none.agree, none.n)}).
          </li>
          <li>
            <b>The labels look inconsistent with the profiles.</b> All 6 hold-out tenders labeled GO that the agent rejected carry an explicit blocker in the profile or the notice (a 1.6M€ contract for a 500k€ cap, structural works for a
            finishing contractor, supplies for a training firm...). Only 3 of 20 labels have a written reason, so this cannot be verified.
          </li>
          <li>
            <b>Small samples.</b> 20 pairs and 8 GOs: one pair moves a score by 5 points. A share of the agent&apos;s agreement comes from deterministic rules (area, amount cap), not the model.
          </li>
        </ul>
      </section>

      {evaluation.map((s) => (
        <SetCard key={s.id} set={s} />
      ))}

      <section className="rounded-[1.25rem] border border-dashed border-line bg-white/60 p-5">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold">Hold-out, rater 2</h2>
          <Chip>pending</Chip>
        </div>
        <p className="mt-1.5 text-sm text-muted">A second, independent labeler on the same 20 pairs, with a written reason for each label, then inter-rater agreement. Results will appear here.</p>
      </section>

      <section className="card p-5">
        <h2 className="text-base font-semibold">Limits</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink/80">
          <li>The consultation documents (DCE/RC) are not read: only the BOAMP notice is. Unstated requirements are flagged &ldquo;to verify&rdquo;, never guessed.</li>
          <li>About 8% of notices carry no CPV code, so the pre-filter falls back on keywords in the title; it can also drop a relevant tender filed under an unexpected code.</li>
          <li>Profiles are fictional and labels come from one person.</li>
          <li>The amount rule compares the extracted total with the company&apos;s cap, so a multi-year framework agreement can be misread. The area rule relies on BOAMP department codes.</li>
          <li>A verified quote proves the words exist, not that the reasoning drawn from them is right.</li>
          <li>The decisions shown on the company pages are raw agent output on notices published 13-16 December: not part of this evaluation and not reviewed by hand.</li>
        </ul>
      </section>
    </div>
  );
}
