import Link from "@/components/NavLink";
import { getGlobalStats, getTenders } from "@/lib/data";
import { fmtDate, fmtEur } from "@/lib/format";
import { overallSummary } from "@/lib/summary";
import { Chip, DecisionBadge, KpiCard, PageHeader, SummaryCard } from "@/components/ui";

export default function Dashboard() {
  const g = getGlobalStats();
  const latest = g.perCompany
    .flatMap(({ profile }) => getTenders(profile.id).filter((t) => t.decision === "go").map((t) => ({ t, profile })))
    .slice(0, 8);
  const maxBar = Math.max(1, ...g.perCompany.map((c) => c.stats.keywordMatches));

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader title="Overview" subtitle="Real BOAMP notices, read by the agent for five fictional companies. Choose a company on the left to see its tenders." />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Tenders scanned" value={g.tendersScanned.toLocaleString("en-GB")} hint="published notices, all companies" />
        <KpiCard label="Keyword matches" value={g.keywordMatches} hint="what a plain keyword alert would flag" />
        <KpiCard label="Agent recommendations" value={g.recommendations} hint="GO decisions after reading each notice" />
      </div>

      <SummaryCard title="Summary" lines={overallSummary(g)} />

      <section>
        <h2 className="mb-3 text-base font-semibold">Companies</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {g.perCompany.map(({ profile: p, stats: s }) => (
            <Link key={p.id} href={`/company/${p.id}/`} className="card block p-5 transition-shadow hover:shadow-lg">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{p.name}</p>
                  <p className="text-xs text-muted">{p.sector}</p>
                </div>
                <Chip tone="accent">{s.go} GO</Chip>
              </div>
              <div className="mt-4 space-y-2.5 text-xs">
                <div>
                  <div className="mb-1 flex justify-between text-muted">
                    <span>Keyword matches</span>
                    <span>{s.keywordMatches}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-bg">
                    <div className="h-full rounded-full bg-ink/25" style={{ width: `${(s.keywordMatches / maxBar) * 100}%` }} />
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-muted">
                    <span>Agent recommendations</span>
                    <span>{s.go}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-bg">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${(s.go / maxBar) * 100}%` }} />
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-base font-semibold">Latest recommendations</h2>
        </div>
        <ul className="divide-y divide-line px-2 py-2">
          {latest.map(({ t, profile }) => (
            <li key={`${profile.id}-${t.id}`}>
              <Link href={`/company/${profile.id}/`} className="flex items-start gap-4 rounded-2xl px-3 py-3 hover:bg-bg">
                <span className="mt-0.5 w-16 shrink-0">
                  <DecisionBadge decision="go" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-1 text-sm font-medium">{t.title}</span>
                  <span className="text-xs text-muted">
                    {profile.name} · {t.buyer}
                  </span>
                </span>
                <span className="hidden shrink-0 text-right text-xs sm:block">
                  <span className="block font-medium">{fmtEur(t.amountEur)}</span>
                  <span className="block text-muted">due {fmtDate(t.deadline)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
