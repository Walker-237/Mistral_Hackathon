import { getDataset } from "./data";
import type { Profile, Tender } from "./types";

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

export const SYSTEM = `Tu es Veille, l'assistant d'une entreprise française qui suit les marchés publics.
Règles :
- Réponds en français, en 2 à 5 phrases courtes, en texte brut (pas de markdown, pas de gras, pas de puces).
- Appuie-toi UNIQUEMENT sur le CONTEXTE fourni (profil de l'entreprise, décisions de l'agent, documents). N'invente rien.
- Cite toujours le numéro de l'avis (par ex. « avis 26-120614 ») quand tu parles d'un appel d'offres.
- Si la réponse n'est pas dans le contexte, dis-le simplement : « Je ne sais pas, ce n'est pas dans les avis analysés ».
- Pour « quels documents me manquent », compare les pièces demandées (pieces_demandees) aux DOCUMENTS déclarés par l'entreprise, et cite les avis concernés.
- Les statuts sont : GO, À vérifier (GO sous réserve) et NO-GO. Les dates sont celles des avis ; la date de référence est donnée dans le contexte.`;

/** `own`: decisions computed in the browser session (company built in the profile builder); otherwise the demo decisions. */
export function buildContext(profile: Profile, documents: string, own?: Tender[]): string {
  const ds = getDataset();
  const tenders = own ?? ds.tenders.filter((t) => t.profileId === profile.id);
  const p = {
    nom: profile.name,
    secteur: profile.sector,
    services: profile.services,
    exclus: profile.excluded_services,
    zones: profile.remote_ok ? `${profile.regions.join(", ")} + à distance` : profile.regions.join(", "),
    effectif: profile.team_size,
    ca_eur: profile.revenue_eur,
    marche_max_eur: profile.max_contract_eur,
    certifications: profile.certifications,
    non_certifie: profile.not_certified,
  };
  const lines = tenders.map((t) =>
    JSON.stringify({
      avis: t.id,
      acheteur: clip(t.buyer, 80),
      dept: t.dept,
      objet: clip(t.title, 140),
      statut: t.status === "go" ? "GO" : t.status === "verify" ? "À vérifier" : "NO-GO",
      confiance: t.confidence,
      echeance: t.deadline?.slice(0, 10) ?? null,
      montant_eur: t.amountEur,
      raisons: t.reasons.map((r) => clip(r.text, 200)),
      pieces_demandees: t.decision === "go" ? t.checklist.slice(0, 12) : undefined,
      a_verifier: t.toVerify.slice(0, 5).map((v) => clip(v, 100)),
    }),
  );
  return [
    `Date de référence : ${ds.refDate}.`,
    `PROFIL : ${JSON.stringify(p)}`,
    `DOCUMENTS : ${documents}`,
    tenders.length ? `AVIS ANALYSÉS (${tenders.length}) :\n${lines.join("\n")}` : "AVIS ANALYSÉS : aucun pour cette entreprise (démo).",
  ].join("\n");
}
