import DashboardHeader from "@/components/dashboard/header";
import { parseProjectCatalogFilters } from "@/lib/project-catalog-filters";
import { getProjectCatalogSummary } from "@/lib/project-guide-service";
import ProjectDashboard from "./project-dashboard";

export const dynamic = "force-dynamic";

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const projects = getProjectCatalogSummary();
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (typeof value === "string") params.set(key, value);
  }
  const { filters, errors } = parseProjectCatalogFilters(params, projects);

  return (
    <>
      <DashboardHeader title="Projects" subtitle="Browse practical projects linked to career roles and canonical skills." />
      <ProjectDashboard projects={projects} initialFilters={filters} initialFilterErrors={errors} />
    </>
  );
}
