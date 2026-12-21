import { FlaskConical } from "lucide-react";

/** The sign-up journey is a demo: say so on every step. */
export default function SimBanner({ children }: { children?: React.ReactNode }) {
  return (
    <div className="mx-auto mb-8 flex max-w-2xl items-start gap-2.5 rounded-2xl border border-black/5 bg-white/60 px-4 py-2.5 text-xs leading-relaxed text-muted">
      <FlaskConical size={14} className="mt-0.5 shrink-0" />
      <p>{children ?? "Parcours de démonstration, simulé : aucune création de compte, aucun paiement réel. Vos réponses restent dans ce navigateur."}</p>
    </div>
  );
}
