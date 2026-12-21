"use client";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import SimBanner from "./SimBanner";
import { useVeille } from "./VeilleProvider";
import type { PlanId } from "@/lib/store";

export const PLANS: { id: PlanId; name: string; price: number; tagline: string; features: string[]; featured?: boolean }[] = [
  { id: "decouverte", name: "Découverte", price: 0, tagline: "Pour essayer la veille sur votre entreprise.", features: ["1 profil d’entreprise", "Analyse de 25 avis", "Raisons citées et points à vérifier", "Assistant « Demandez à Veille »"] },
  { id: "pro", name: "Pro", price: 49, tagline: "Pour une PME qui répond régulièrement.", features: ["3 profils d’entreprise", "Briefing quotidien", "Checklist des pièces par avis", "Suivi des documents expirés"], featured: true },
  { id: "equipe", name: "Équipe", price: 149, tagline: "Pour plusieurs équipes ou plusieurs sites.", features: ["10 profils d’entreprise", "Routage par équipe", "Historique des décisions", "Support par e-mail"] },
];

export default function Plans() {
  const router = useRouter();
  const { setPlan, hasCompany, company, isCustom } = useVeille();
  return (
    <div className="mx-auto max-w-5xl">
      <SimBanner>Offres et prix fictifs, pour la démonstration. Rien n’est facturé et aucune fonction ne dépend de l’offre choisie.</SimBanner>
      <div className="text-center">
        <p className="text-sm text-muted">{hasCompany && isCustom ? `Profil de ${company.name} enregistré · dernière étape` : "Dernière étape"}</p>
        <h1 className="mt-1 text-[36px] font-light tracking-tight sm:text-[46px]">Choisissez votre offre</h1>
        <p className="mt-2 text-[15px] text-muted">Sans engagement. Après le paiement simulé, Veille lance l’analyse de votre profil.</p>
      </div>
      <motion.div initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.09 } } }} className="mt-10 grid gap-4 md:grid-cols-3">
        {PLANS.map((p) => (
          <motion.div
            key={p.id}
            variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 240, damping: 26 } } }}
            whileHover={{ y: -4 }}
            className={`flex flex-col rounded-[24px] p-7 ${p.featured ? "bg-ink text-on-ink" : "card"}`}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-medium">{p.name}</h2>
              {p.featured && <span className="rounded-full bg-on-ink/15 px-2.5 py-0.5 text-xs">Le plus choisi</span>}
            </div>
            <p className={`mt-1 text-sm ${p.featured ? "text-on-ink/65" : "text-muted"}`}>{p.tagline}</p>
            <p className="mt-6 flex items-baseline gap-1">
              <span className="whitespace-nowrap text-[44px] font-light leading-none tracking-tight">{p.price}&nbsp;€</span>
              <span className={`text-sm ${p.featured ? "text-on-ink/60" : "text-muted"}`}>{p.price ? "/ mois" : "gratuit"}</span>
            </p>
            <ul className="mt-6 flex-1 space-y-2.5 text-sm">
              {p.features.map((f) => (
                <li key={f} className="flex gap-2.5">
                  <Check size={16} className={`mt-0.5 shrink-0 ${p.featured ? "text-accent" : "text-accent-ink"}`} />
                  {f}
                </li>
              ))}
            </ul>
            <button
              className={`mt-8 ${p.featured ? "btn !bg-card !text-ink" : "btn"}`}
              onClick={() => {
                setPlan(p.id);
                router.push("/paiement");
              }}
            >
              Choisir {p.name}
            </button>
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
}
