import Link from "next/link";
import { notFound } from "next/navigation";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import { getProjectDetailByKey } from "@/lib/project-guide-service";

function returnHref(value: string | string[] | undefined) {
  if (typeof value !== "string") return "/dashboard/projects";
  const source = new URLSearchParams(value);
  const safe = new URLSearchParams();
  for (const key of ["q", "role", "difficulty", "technology", "skillName"]) {
    const entry = source.get(key);
    if (entry) safe.set(key, entry.slice(0, key === "q" ? 100 : 120));
  }
  return `/dashboard/projects${safe.size ? `?${safe.toString()}` : ""}`;
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-6"><h2 id={`${id}-heading`} className="text-xl font-bold text-ink">{title}</h2><div className="mt-3 text-sm leading-6 text-muted">{children}</div></section>;
}

function List({ items }: { items: string[] }) {
  return <ul className="list-disc space-y-2 pl-5">{items.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>;
}

export default async function ProjectGuidePage({
  params,
  searchParams,
}: {
  params: Promise<{ projectKey: string }>;
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const [{ projectKey }, query] = await Promise.all([params, searchParams]);
  let result: ReturnType<typeof getProjectDetailByKey>;
  try {
    result = getProjectDetailByKey(projectKey);
  } catch {
    notFound();
  }
  if (!result) notFound();
  const { project, guide } = result;
  const backHref = returnHref(query.from);
  const role = guide ? project.roles.find((item) => item.key === guide.primaryRoleId) : project.roles.find((item) => item.isPrimary) ?? project.roles[0];

  return (
    <div className="space-y-6">
      <Link href={backHref} className="inline-flex rounded-lg border border-line px-3 py-2 text-sm font-semibold text-ink hover:border-cyan">Back to project catalog</Link>
      <DashboardHeader title={project.title} subtitle={`${project.difficulty.charAt(0) + project.difficulty.slice(1).toLowerCase()} · ${project.estimatedHours} estimated hours · ${role?.title ?? "Career project"}`} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-6">
          {!guide ? <Panel className="rounded-2xl border-amber-200 bg-amber-50 p-5"><h2 className="font-bold text-amber-950">Detailed guide unavailable</h2><p className="mt-2 text-sm text-amber-900">This catalog entry has no learning guide yet. Its project description and role and skill links remain available below.</p></Panel> : (
            <>
              <Panel className="space-y-5 rounded-2xl p-5 sm:p-7">
                <Section id="overview" title="Project overview"><p className="whitespace-pre-line">{guide.overview}</p></Section>
                <Section id="problem" title="Problem statement"><dl className="grid gap-4 sm:grid-cols-2">{Object.entries(guide.problemStatement).map(([label, value]) => <div key={label}><dt className="font-semibold capitalize text-ink">{label.replace(/([A-Z])/g, " $1")}</dt><dd className="mt-1">{value}</dd></div>)}</dl></Section>
                <Section id="objectives" title="Learning objectives"><List items={guide.learningObjectives} /></Section>
                <Section id="prerequisites" title="Prerequisites"><div className="grid gap-4 sm:grid-cols-3"><div><h3 className="mb-2 font-semibold text-ink">Mandatory</h3>{guide.prerequisites.mandatory.length ? <ul className="space-y-1">{guide.prerequisites.mandatory.map((item) => <li key={item.skillId}>{item.skillName}</li>)}</ul> : <p>None listed.</p>}</div><div><h3 className="mb-2 font-semibold text-ink">Recommended</h3>{guide.prerequisites.recommended.length ? <ul className="space-y-1">{guide.prerequisites.recommended.map((item) => <li key={item.skillId}>{item.skillName ?? item.skillId}</li>)}</ul> : <p>None listed.</p>}</div><div><h3 className="mb-2 font-semibold text-ink">Optional preparation</h3>{guide.prerequisites.optional.length ? <List items={guide.prerequisites.optional} /> : <p>None listed.</p>}</div></div></Section>
                <Section id="skills" title="Skills and practice"><div className="space-y-3">{guide.skillMappings.map((item) => <article key={item.skillId} className="rounded-xl border border-line p-3"><h3 className="font-semibold text-ink">{item.skillName}</h3><p className="mt-1">{item.whyNeeded}</p><p className="mt-1"><span className="font-semibold text-ink">Practice:</span> {item.practiceLocation}</p></article>)}</div></Section>
                <Section id="stack" title="Suggested technology stack"><ul className="flex flex-wrap gap-2">{guide.technologyStack.recommended.map((item) => <li key={item} className="rounded-full border border-line px-3 py-1 text-xs font-semibold text-ink">{item}</li>)}</ul><p className="mt-3">{guide.technologyStack.selectionGuidance}</p></Section>
                <Section id="phases" title="Implementation roadmap"><ol className="space-y-4">{guide.implementationPhases.map((phase) => <li key={phase.order} className="rounded-xl border border-line p-4"><div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-bold text-ink">Phase {phase.order}: {phase.name}</h3><span className="text-xs text-muted">Output: {phase.output}</span></div><p className="mt-2">{phase.description}</p><p className="mt-2"><span className="font-semibold text-ink">Tasks:</span> {phase.tasks}</p>{phase.skillsPracticed.length > 0 && <p className="mt-2"><span className="font-semibold text-ink">Skills practiced:</span> {phase.skillsPracticed.join(", ")}</p>}<p className="mt-2"><span className="font-semibold text-ink">Done when:</span> {phase.completionCriteria}</p></li>)}</ol></Section>
                <Section id="deliverables" title="Deliverables"><List items={guide.deliverables} /></Section>
                <Section id="testing" title="Testing and validation"><div className="grid gap-4 sm:grid-cols-2">{Object.entries(guide.testingAndValidation).map(([label, checks]) => <div key={label}><h3 className="mb-2 font-semibold capitalize text-ink">{label}</h3><List items={checks} /></div>)}</div></Section>
                <Section id="rubric" title="Assessment rubric"><div className="overflow-x-auto"><table className="w-full min-w-[480px] text-left"><thead><tr className="border-b border-line text-ink"><th className="py-2 pr-3">Criterion</th><th className="py-2 pr-3">Points</th><th className="py-2">Evidence</th></tr></thead><tbody>{guide.assessmentRubric.map((item) => <tr key={item.criterion} className="border-b border-line/70 align-top"><td className="py-2 pr-3 font-semibold text-ink">{item.criterion}</td><td className="py-2 pr-3">{item.points}</td><td className="py-2">{item.evidence}</td></tr>)}</tbody><tfoot><tr><th className="py-2 pr-3 text-ink">Total</th><th className="py-2 pr-3 text-ink">{guide.assessmentRubric.reduce((total, item) => total + item.points, 0)} / 100</th><td /></tr></tfoot></table></div></Section>
                <Section id="portfolio" title="Portfolio and placement guidance"><div className="space-y-4"><div><h3 className="font-semibold text-ink">README sections</h3><List items={guide.placementGuidance.readmeSections} /></div><div><h3 className="font-semibold text-ink">Suggested repository structure</h3><List items={guide.placementGuidance.repositoryStructure} /></div><div><h3 className="font-semibold text-ink">Evidence to demonstrate</h3><List items={guide.placementGuidance.evidenceToDemonstrate} /></div><div><h3 className="font-semibold text-ink">Presentation suggestions</h3><List items={guide.placementGuidance.presentationSuggestions} /></div><div><h3 className="font-semibold text-ink">Resume bullets to adapt</h3><List items={guide.placementGuidance.resumeBullets} /></div><div><h3 className="font-semibold text-ink">Interview questions</h3><List items={guide.placementGuidance.interviewQuestions} /></div><div><h3 className="font-semibold text-ink">Technical discussion topics</h3><List items={guide.placementGuidance.technicalDiscussionTopics} /></div></div></Section>
                <Section id="extensions" title="Extension opportunities"><List items={guide.extensionOpportunities} /></Section>
              </Panel>
            </>
          )}
          {!guide && <Panel className="space-y-5 rounded-2xl p-5"><Section id="description" title="Project description"><p>{project.description}</p></Section><Section id="skills" title="Canonical skills"><ul className="flex flex-wrap gap-2">{project.skills.map((skill) => <li key={skill.key} className="rounded-full border border-line px-3 py-1">{skill.name}</li>)}</ul></Section></Panel>}
        </div>
        <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start" aria-label="Project navigation and related modules">
          <Panel className="rounded-2xl p-4"><h2 className="font-bold text-ink">On this page</h2><nav className="mt-3 grid gap-2 text-sm">{(guide ? [["overview", "Overview"], ["problem", "Problem"], ["objectives", "Objectives"], ["prerequisites", "Prerequisites"], ["skills", "Skills"], ["stack", "Technology stack"], ["phases", "Implementation roadmap"], ["deliverables", "Deliverables"], ["testing", "Testing"], ["rubric", "Assessment rubric"], ["portfolio", "Portfolio guidance"], ["extensions", "Extensions"]] : [["description", "Description"], ["skills", "Skills"]]).map(([id, label]) => <a key={id} href={`#${id}`} className="rounded px-2 py-1 text-muted hover:bg-slate-50 hover:text-ink">{label}</a>)}</nav></Panel>
          <Panel className="rounded-2xl p-4"><h2 className="font-bold text-ink">Continue learning</h2><div className="mt-3 grid gap-2 text-sm"><Link className="text-cyan hover:underline" href="/dashboard/skills">Review your skill gaps</Link><Link className="text-cyan hover:underline" href="/dashboard/roadmap">Open your learning roadmap</Link><Link className="text-cyan hover:underline" href="/dashboard/github">Review GitHub portfolio</Link></div><p className="mt-3 text-xs leading-5 text-muted">These links do not create progress records or connect a repository to this project.</p></Panel>
        </aside>
      </div>
    </div>
  );
}
