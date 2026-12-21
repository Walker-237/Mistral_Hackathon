export const metadata = { title: "Veille" };
import TodayView from "@/components/TodayView";
import RequireCompany from "@/components/RequireCompany";

export default function Page() {
  return (
    <RequireCompany>
      <TodayView />
    </RequireCompany>
  );
}
