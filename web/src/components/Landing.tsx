"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, BookOpenCheck, Quote, Scale } from "lucide-react";
import Orb from "./Orb";
import { useVeille } from "./VeilleProvider";

const spring = { type: "spring" as const, stiffness: 240, damping: 26 };

const POINTS = [
  { icon: BookOpenCheck, title: "Elle lit", text: "Chaque matin, Veille lit les avis du BOAMP à votre place, y compris les 40 pages que personne n’a envie d’ouvrir." },
  { icon: Quote, title: "Elle cite", text: "Chaque GO ou NO-GO s’appuie sur une phrase de l’avis ou de votre profil, copiée telle quelle. Rien d’inventé." },
  { icon: Scale, title: "Vous décidez", text: "Veille propose, vous tranchez. Ce qu’elle ne peut pas savoir est marqué « à vérifier », jamais deviné." },
];

export default function Landing() {
  const router = useRouter();
  const { demoProfiles, setCompany } = useVeille();
  const [demo, setDemo] = useState(false);
  return (
    <div className="mx-auto max-w-4xl pt-6 text-center sm:pt-14">
      <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={spring} className="flex justify-center">
        <Orb size={120} />
      </motion.div>
      <motion.h1 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.08 }} className="mx-auto mt-12 max-w-3xl text-[40px] font-light leading-[1.08] tracking-tight sm:text-[62px]">
        Veille lit les appels d’offres. Vous choisissez les bons.
      </motion.h1>
      <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.16 }} className="mx-auto mt-5 max-w-xl text-lg text-muted">
        Un briefing chaque matin : les marchés publics qui valent la peine pour votre PME, avec les preuves.
      </motion.p>
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.24 }} className="mt-9 flex flex-wrap items-center justify-center gap-3">
        <Link href="/offres" className="btn !px-6 !py-3 !text-base">
          Commencer <ArrowRight size={16} />
        </Link>
        <button onClick={() => setDemo((d) => !d)} className="btn-ghost !bg-white/70 !px-5 !py-3 !text-base" aria-expanded={demo}>
          Essayer avec une entreprise exemple
        </button>
      </motion.div>
      <AnimatePresence>
        {demo && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {demoProfiles.map((p) => (
                <button
                  key={p.id}
                  className="btn !bg-white !text-ink ring-1 ring-line hover:!bg-ink hover:!text-white"
                  onClick={() => {
                    setCompany(p.id);
                    router.push("/aujourdhui");
                  }}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.09, delayChildren: 0.35 } } }} className="mt-20 grid gap-4 text-left sm:grid-cols-3">
        {POINTS.map((p) => (
          <motion.div key={p.title} variants={{ hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: spring } }} className="card p-6">
            <p.icon size={20} className="text-go-fg" />
            <h2 className="mt-4 text-lg font-medium">{p.title}</h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{p.text}</p>
          </motion.div>
        ))}
      </motion.div>

      <p className="mx-auto mt-10 max-w-xl text-sm leading-relaxed text-muted">
        Veille est honnête sur ses limites : sur un jeu de test à l’aveugle, l’agent est prudent et rate des GO.{" "}
        <Link href="/evaluation" className="text-ink underline underline-offset-2">
          Voir les résultats de l’évaluation
        </Link>
        .
      </p>
    </div>
  );
}
