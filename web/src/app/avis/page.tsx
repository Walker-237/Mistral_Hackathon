import AvisView from "@/components/AvisView";
import RequireCompany from "@/components/RequireCompany";

export default function Page() {
  return (
    <RequireCompany>
      <AvisView />
    </RequireCompany>
  );
}
