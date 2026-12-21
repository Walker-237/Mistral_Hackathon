"use client";
import { useRouter } from "next/navigation";
import { FlaskConical } from "lucide-react";
import { useVeille } from "./VeilleProvider";

export default function DemoPicker() {
  const router = useRouter();
  const { demoProfiles, enterDemo } = useVeille();
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-[34px] font-light tracking-tight">Mode démo</h1>
      <div className="mt-4 flex gap-2.5 rounded-2xl bg-warn-bg p-4 text-sm leading-relaxed text-warn-fg">
        <FlaskConical size={16} className="mt-0.5 shrink-0" />
        <p>
          Ce mode ne fait <b>pas</b> d’analyse en direct. Il montre des résultats précalculés par l’agent sur 5 entreprises fictives et sur les avis publiés du 13 au 16 décembre 2026, non relus à la main. Pour une vraie analyse de votre entreprise, créez votre veille depuis l’accueil.
        </p>
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {demoProfiles.map((p) => (
          <button
            key={p.id}
            onClick={() => {
              enterDemo(p.id);
              router.push("/aujourdhui");
            }}
            className="card p-5 text-left transition-colors hover:border-line-strong"
          >
            <span className="block font-medium">{p.name}</span>
            <span className="mt-0.5 block text-sm text-muted">{p.sector}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
