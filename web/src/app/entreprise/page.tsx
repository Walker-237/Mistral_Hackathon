import CompanyView from "@/components/CompanyView";
import RequireCompany from "@/components/RequireCompany";

export default function Page() {
  return (
    <RequireCompany>
      <CompanyView />
    </RequireCompany>
  );
}
