import { notFound } from "next/navigation";
import TenderExplorer from "@/components/TenderExplorer";
import { Chip, KpiCard, PageHeader, SummaryCard } from "@/components/ui";
import { getProfile, getProfiles, getStats, getTenders } from "@/lib/data";
import { fmtEur } from "@/lib/format";
import { companySummary } from "@/lib/summary";

export const dynamicParams = false;

export function generateStaticParams() {
  return getProfiles().map((p) => ({ id: p.id }));
}

export default async function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = getProfile(id);
  if (!profile) notFound();
  const stats = getStats(id);
  const tenders = getTenders(id);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader title={profile.name} subtitle={profile.description}>
        <div className="mt-3 flex flex-wrap gap-2">
          <Chip>{profile.sector}</Chip>
          <Chip>{profile.team_size} people</Chip>
          <Chip>revenue {fmtEur(profile.revenue_eur)}</Chip>
          <Chip>max contract {fmtEur(profile.max_contract_eur)}</Chip>
          <Chip>{profile.regions.length ? `depts ${profile.regions.join(", ")}` : "nationwide"}</Chip>
          <Chip>{profile.remote_ok ? "remote work ok" : "on site only"}</Chip>
        </div>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Tenders scanned" value={stats.scanned.toLocaleString("en-GB")} hint={`${stats.prefiltered} removed by the pre-filter`} />
        <KpiCard label="Keyword matches" value={stats.keywordMatches} hint="what a plain keyword alert would flag" />
        <KpiCard label="Agent recommendations" value={stats.go} hint={`${stats.analysed} analysed, ${stats.noGo} rejected`} />
      </div>

      <SummaryCard lines={companySummary(profile, stats, tenders)} />

      <TenderExplorer tenders={tenders} />

      <details className="card group p-5">
        <summary className="cursor-pointer list-none text-base font-semibold">
          Company profile used for the decisions <span className="ml-1 text-sm font-normal text-muted">(show)</span>
        </summary>
        <div className="mt-4 grid gap-6 text-sm sm:grid-cols-2">
          <ProfileList title="Services" items={profile.services} />
          <ProfileList title="Does not do" items={profile.excluded_services} />
          <ProfileList title="Certifications held" items={profile.certifications} />
          <ProfileList title="Not certified" items={profile.not_certified} />
          <ProfileList title="Business units" items={profile.business_units.map((b) => `${b.name}: ${b.scope}`)} />
        </div>
      </details>
    </div>
  );
}

function ProfileList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="mb-1.5 font-semibold">{title}</p>
      <ul className="space-y-1 text-muted">
        {items.map((i) => (
          <li key={i}>· {i}</li>
        ))}
      </ul>
    </div>
  );
}
