import { notFound } from "next/navigation";
import { ExternalLink, GraduationCap, BriefcaseBusiness, FolderKanban } from "lucide-react";
import { getPublicPortfolio } from "@/lib/public-portfolio";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Career Portfolio | CareerForge AI",
  robots: { index: false, follow: false },
};

export default async function PublicPortfolioPage({
  params,
}: {
  params: Promise<{ profileId: string }>;
}) {
  const { profileId } = await params;
  const portfolio = await getPublicPortfolio(profileId);
  if (!portfolio) notFound();

  return (
    <main className="min-h-screen bg-[#08111f] px-4 py-12 text-slate-100 sm:px-8">
      <div className="mx-auto max-w-4xl">
        <header className="rounded-3xl border border-white/10 bg-[#0b1728] p-7 shadow-2xl sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">CareerForge AI · Portfolio</p>
          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-5xl">{portfolio.name}</h1>
          {portfolio.targetCareer && (
            <p className="mt-3 flex items-center gap-2 text-lg text-slate-300">
              <BriefcaseBusiness size={18} className="text-cyan-300" aria-hidden="true" />
              {portfolio.targetCareer}
            </p>
          )}
          {portfolio.headline && <p className="mt-3 text-lg text-slate-200">{portfolio.headline}</p>}
          {portfolio.summary && <p className="mt-4 max-w-2xl whitespace-pre-wrap text-sm leading-7 text-slate-300">{portfolio.summary}</p>}
          {(portfolio.education.length > 0 || portfolio.graduationYear) && (
            <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-400">
              <GraduationCap size={17} className="text-cyan-300" aria-hidden="true" />
              {[...portfolio.education, portfolio.graduationYear ? `Class of ${portfolio.graduationYear}` : null]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
          {portfolio.links.length > 0 && (
            <nav aria-label="Public profile links" className="mt-6 flex flex-wrap gap-3">
              {portfolio.links.map((link) => (
                <a
                  key={link.label}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold text-slate-100 transition-colors hover:border-cyan-300/40 hover:bg-white/5"
                >
                  {link.label}<ExternalLink size={14} aria-hidden="true" />
                </a>
              ))}
            </nav>
          )}
        </header>

        {portfolio.skills.length > 0 && <section className="mt-8" aria-labelledby="skills-heading"><h2 id="skills-heading" className="text-xl font-bold">Skills</h2><ul className="mt-4 flex flex-wrap gap-2">{portfolio.skills.map((skill: {name: string; category: string}, index: number) => <li key={`${skill.name}-${index}`} className="rounded-full border border-cyan-300/15 bg-cyan-300/5 px-3 py-1.5 text-sm text-cyan-100">{skill.name}</li>)}</ul></section>}

        {portfolio.portfolioProjects.length > 0 && <section className="mt-8" aria-labelledby="portfolio-projects-heading"><h2 id="portfolio-projects-heading" className="text-xl font-bold">Portfolio projects</h2><div className="mt-4 grid gap-4 sm:grid-cols-2">{portfolio.portfolioProjects.map((project: {title: string; description: string | null; technologies: string[]; skillsDemonstrated: string[]; repositoryUrl: string | null; demoUrl: string | null; featured: boolean; status: string}, index: number) => <article key={`${project.title}-${index}`} className="rounded-2xl border border-white/10 bg-[#0b1728] p-5"><div className="flex items-start justify-between gap-3"><h3 className="text-lg font-semibold">{project.title}</h3>{project.featured && <span className="rounded-full bg-cyan-300/10 px-2 py-1 text-xs text-cyan-100">Featured</span>}</div><p className="mt-1 text-xs uppercase tracking-wide text-slate-400">{project.status.replaceAll("_", " ")}</p>{project.description && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-300">{project.description}</p>}{project.technologies.length > 0 && <p className="mt-3 text-sm text-slate-300">{project.technologies.join(" · ")}</p>}{project.skillsDemonstrated.length > 0 && <p className="mt-2 text-xs text-slate-400">Skills: {project.skillsDemonstrated.join(", ")}</p>}{(project.repositoryUrl || project.demoUrl) && <div className="mt-4 flex gap-4 text-sm text-cyan-200">{project.repositoryUrl && <a href={project.repositoryUrl} target="_blank" rel="noopener noreferrer">Repository</a>}{project.demoUrl && <a href={project.demoUrl} target="_blank" rel="noopener noreferrer">Live demo</a>}</div>}</article>)}</div></section>}

        {portfolio.github?.repositories?.length > 0 && <section className="mt-8" aria-labelledby="github-heading"><h2 id="github-heading" className="text-xl font-bold">Featured GitHub repositories</h2><div className="mt-4 grid gap-3 sm:grid-cols-2">{portfolio.github.repositories.map((repo: {id: string; name: string; url: string | null; description: string | null; primaryLanguage: string | null}) => <a key={repo.id} href={repo.url ?? undefined} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-white/10 bg-[#0b1728] p-4 hover:border-cyan-300/30"><h3 className="font-semibold">{repo.name}</h3><p className="mt-1 text-sm text-slate-400">{repo.description || repo.primaryLanguage || "Public repository"}</p></a>)}</div></section>}

        <section className="mt-8" aria-labelledby="projects-heading">
          <div className="mb-4 flex items-center gap-3">
            <FolderKanban size={20} className="text-cyan-300" aria-hidden="true" />
            <h2 id="projects-heading" className="text-xl font-bold">Completed projects</h2>
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs text-slate-300">{portfolio.projects.length}</span>
          </div>
          {portfolio.projects.length ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {portfolio.projects.map((project, index) => (
                <article key={`${project.title}-${index}`} className="rounded-2xl border border-white/10 bg-[#0b1728] p-5">
                  <h3 className="text-lg font-semibold">{project.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-300">
                    {project.summary || "Completed as part of a career preparation project."}
                  </p>
                  {project.skills.length > 0 && (
                    <div className="mt-4">
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Skills demonstrated</h4>
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {project.skills.map((skill) => (
                          <li key={skill} className="rounded-full border border-cyan-300/15 bg-cyan-300/5 px-2.5 py-1 text-xs text-cyan-100">{skill}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {(project.repositoryUrl || project.demoUrl) && (
                    <div className="mt-5 flex flex-wrap gap-4 text-sm font-semibold text-cyan-200">
                      {project.repositoryUrl && <a href={project.repositoryUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1">Repository <ExternalLink size={13} aria-hidden="true" /></a>}
                      {project.demoUrl && <a href={project.demoUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1">Live demo <ExternalLink size={13} aria-hidden="true" /></a>}
                    </div>
                  )}
                  {project.completedAt && <p className="mt-4 text-xs text-slate-500">Completed {new Date(project.completedAt).toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" })}</p>}
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-[#0b1728] p-6 text-sm text-slate-400">
              No completed project evidence has been added yet.
            </div>
          )}
        </section>

        <footer className="mt-10 border-t border-white/10 pt-5 text-center text-xs text-slate-500">
          Shared portfolio · Contact details and private learning records are not displayed.
        </footer>
      </div>
    </main>
  );
}
