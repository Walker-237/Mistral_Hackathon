"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import VeilleOrb from "./VeilleOrb";
import { useVeille } from "./VeilleProvider";
import { useHydrated } from "@/lib/store";

/** App pages need a company. A new visitor has none: no results are shown until they create one (or open the demo mode). */
export default function RequireCompany({ children }: { children: React.ReactNode }) {
  const hydrated = useHydrated();
  const { hasCompany } = useVeille();
  if (!hydrated) return <div className="min-h-[60vh]" aria-hidden />;
  if (hasCompany) return <>{children}</>;
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto flex max-w-md flex-col items-center pt-12 text-center">
      <VeilleOrb size="md" mood="sleepy" interactive />
      <h1 className="mt-10 text-[32px] font-light tracking-tight">Aucune veille pour l’instant</h1>
      <p className="mt-2 text-[15px] text-muted">Créez le profil de votre entreprise : Veille lira les avis publiés cette semaine et vous dira lesquels valent la peine.</p>
      <Link href="/bienvenue" className="btn mt-7 !px-6 !py-3">
        Commencer
      </Link>
      <Link href="/demo" className="mt-4 text-xs text-muted underline-offset-2 hover:text-ink hover:underline">
        Mode démo
      </Link>
    </motion.div>
  );
}
