import { notFound } from "next/navigation";
import DashboardFixturePage from "./fixture-view";

export const dynamic = "force-dynamic";

/**
 * UI fixture route — only available when DASHBOARD_FIXTURE_ENABLED=1 is set
 * (the offline test runner sets it). Returns 404 otherwise so synthetic test
 * data is never exposed in a normal/production deployment.
 */
export default function Page() {
  if (process.env.DASHBOARD_FIXTURE_ENABLED !== "1") {
    notFound();
  }
  return <DashboardFixturePage />;
}
