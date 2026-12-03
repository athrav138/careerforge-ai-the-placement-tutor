import {
  ArrowDown,
  BarChart3,
  Bot,
  BrainCircuit,
  BriefcaseBusiness,
  Calculator,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Code2,
  Compass,
  FileSearch,
  Layers3,
  LineChart,
  MessagesSquare,
  Rocket,
  Route,
  Sparkles,
  Target,
} from "lucide-react";
import SiteNav from "@/components/site-nav";
import SiteFooter from "@/components/site-footer";
import Panel from "@/components/ui/panel";
import Button from "@/components/ui/button";
import SectionLabel from "@/components/ui/section-label";
import JourneyMap from "@/components/dashboard/journey-map";
import LandingCareerBackground from "@/components/landing/landing-career-background";
import CreatorCredit from "@/components/landing/creator-credit";
import Image from "next/image";

const valueStrip = [
  { title: "Personalized Preparation", icon: Target },
  { title: "AI-Powered Guidance", icon: BrainCircuit },
  { title: "Role-Based Learning", icon: BriefcaseBusiness },
  { title: "Continuous Progress Tracking", icon: LineChart },
  { title: "One Unified Platform", icon: Layers3 },
];

const beforeFlow = [
  "Multiple Disconnected Tools",
  "Scattered Learning Resources",
  "Unclear Skill & Resume Gaps",
  "Unstructured Exam Practice",
  "Blind Interview Readiness",
];

const afterFlow = [
  "One connected preparation workspace",
  "Career guidance from your profile",
  "Clear skill-gap priorities",
  "Structured practice and learning",
  "Progress across your preparation",
];

const workflow = [
  {
    title: "Create Your Profile",
    body: "Add education, skills, interests, projects, certifications, experience, and target career goals.",
  },
  {
    title: "Understand Your Career",
    body: "Explore career roles and compare their requirements with the skills in your profile.",
  },
  {
    title: "Identify Skill Gaps",
    body: "Compare your current skills with explicit expectations of your target role.",
  },
  {
    title: "Build Your Preparation Plan",
    body: "Follow a roadmap with skills, curated resources, projects, aptitude, resume, and interview drills.",
  },
  {
    title: "Track Placement Readiness",
    body: "Review progress across your preparation and use recommendations to choose a next step.",
  },
];

const modules = [
  {
    title: "Career Recommendation",
      body: "Explore career roles against the skills and profile information you have saved.",
    icon: Compass,
  },
  {
    title: "Skill Gap Analyzer",
    body: "Compare your saved skills with the requirements for a selected career role.",
    icon: BarChart3,
  },
  {
    title: "Personalized Roadmap",
    body: "Follow a structured, milestone-driven learning roadmap designed specifically for your skill gaps.",
    icon: Route,
  },
  {
    title: "Resume Analyzer",
    body: "Analyze your resume with AI to optimize structure, content density, metrics, and hiring impact.",
    icon: FileSearch,
  },
  {
    title: "ATS Optimization",
    body: "Maximize resume parser compatibility by diagnosing missing industry keywords and formatting friction.",
    icon: ClipboardCheck,
  },
  {
    title: "Project Recommendations",
    body: "Discover relevant production-ready project architectures that demonstrate real engineering mastery.",
    icon: Code2,
  },
  {
    title: "Aptitude Practice",
    body: "Master quantitative, logical, and verbal reasoning modules with timed sprints and skill analytics.",
    icon: Calculator,
  },
  {
    title: "Interview Preparation",
    body: "Drill technical, behavioral, and HR interview questions with automated AI evaluation.",
    icon: MessagesSquare,
  },
  {
    title: "Placement Readiness Analytics",
    body: "Understand progress across six preparation dimensions using your saved activity.",
    icon: LineChart,
  },
  {
    title: "AI Career Mentor",
    body: "Receive on-demand contextual advice for technical queries, resume pivots, and interview preparation.",
    icon: Bot,
  },
];

const personalizationInputs = ["Student Profile", "Skills", "Career Goal", "Resume", "Performance"];

const roles = [
  "Software Development Engineer",
  "Full Stack Developer",
  "AI / Machine Learning Engineer",
  "Data Scientist",
  "Cloud & DevOps Engineer",
  "Data Engineer",
];

const resumeJourney = [
  "Resume Upload",
  "Deep ATS Parsing",
  "Skill Gap Detection",
  "Project Recommendations",
  "Aptitude Sprints",
  "Mock Interviews",
  "Evidence Verification",
  "Placement Offer",
];

const readinessDimensions = [
  "Career direction",
  "Skill development",
  "Resume readiness",
  "Aptitude practice",
  "Interview preparation",
  "Learning progress",
];

const traditional = [
  "Scattered bookmarks & disconnected tools",
  "Generic non-targeted preparation advice",
  "No visibility into ATS resume filters",
  "Manual guessing of company skill bars",
  "Little visibility into preparation progress",
];

const careerForge = [
  "Unified intelligent placement ecosystem",
  "Hyper-personalized role-based learning",
  "Production ATS parser & diagnostic scoring",
  "Clear skill gaps for selected career roles",
  "Preparation progress in one place",
  "Verified GitHub and LinkedIn evidence sync",
];

const heroHighlights = ["Choose a career direction", "Build a focused preparation plan", "See progress across your work"];

function FlowColumn({ label, items, accent }: { label: string; items: string[]; accent: string }) {
  return (
    <div>
      <div className="mb-4 text-xs font-semibold uppercase tracking-[0.13em] text-[#79d8e3]">{label}</div>
      <div className="space-y-3">
        {items.map((item, index) => (
          <div key={item}>
            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#101c2d]/80 backdrop-blur-md px-4 py-3 shadow-md">
              <span className={`h-2.5 w-2.5 rounded-full ${accent} shadow-sm`} />
              <span className="text-sm font-semibold text-slate-200">{item}</span>
            </div>
            {index < items.length - 1 ? (
              <div className="flex h-5 items-center justify-center text-slate-500">
                <ArrowDown size={14} />
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <div className="landing-page bg-[#08111f] text-slate-100">
      <SiteNav />

      {/* Hero Section */}
      <section className="landing-hero relative isolate overflow-hidden">
        <LandingCareerBackground />
        <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-10 px-5 py-12 sm:px-6 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
          <div className="landing-hero-copy mx-auto min-w-0 w-full max-w-2xl text-center">
            <div className="mx-auto mb-6 inline-flex flex-wrap items-center gap-2 rounded-full border border-blue-200/15 bg-blue-300/[0.08] px-3.5 py-2 text-xs font-semibold tracking-[0.08em] text-blue-100">
              <Sparkles size={14} aria-hidden="true" />
              <span>CAREER DEVELOPMENT, WITH A PLAN</span>
            </div>

            <h1 className="mx-auto mb-6 max-w-[14ch] text-center text-4xl font-black leading-[1.08] tracking-tight text-white sm:text-5xl xl:text-[3.5rem]">
              Prepare for your next opportunity with{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-300 to-[#79d8e3]">
                a clearer path forward
              </span>
            </h1>

            <p className="mx-auto mb-8 max-w-xl text-center text-base leading-relaxed text-slate-300 md:text-lg">
              CareerForge AI brings career guidance, skill priorities, resume feedback, aptitude practice, interview
              preparation, and progress tracking into one student workspace.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-4">
              <Button href="/register" className="!px-6 !py-3 !text-sm">
                Build your plan
              </Button>
              <Button href="#features" variant="secondary" icon={false} className="!px-6 !py-3 !text-sm">
                See how it works <ChevronRight size={15} />
              </Button>
            </div>

            <div className="mx-auto mt-9 grid w-full max-w-xl gap-2 sm:grid-cols-3">
              {heroHighlights.map((highlight, index) => (
                <div key={highlight} className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-[#101c2d]/80 px-3 py-3 text-sm font-medium leading-5 text-slate-200">
                  <span aria-hidden="true" className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-300/10 text-[0.65rem] font-semibold text-blue-100">{index + 1}</span>
                  {highlight}
                </div>
              ))}
            </div>
          </div>
          <aside className="landing-hero-panel mx-auto min-w-0 w-full max-w-xl" aria-label="Career mentor guiding a student">
            <div className="relative overflow-hidden rounded-[1.75rem] border border-white/15 bg-[#101c2d] shadow-[0_24px_70px_rgba(2,8,23,0.45)]">
              <div className="relative aspect-[4/3] min-h-[200px] lg:min-h-[320px] xl:min-h-[375px]">
                <Image
                  src="/landing/career-student.jpg"
                  alt="A coding mentor guides a student through a programming project on a laptop"
                  fill
                  priority
                  sizes="(max-width: 639px) min(576px, calc(100vw - 40px)), (max-width: 1023px) 576px, (max-width: 1199px) 43vw, 502px"
                  className="object-cover"
                />
                <div className="pointer-events-none absolute inset-0 hidden bg-gradient-to-t from-[#08111f] via-[#08111f]/10 to-transparent sm:block" />
              </div>
              <div className="relative z-10 p-4 sm:absolute sm:inset-x-0 sm:bottom-0 sm:p-5">
                <div className="rounded-2xl border border-white/15 bg-[#08111f]/88 p-4 shadow-2xl backdrop-blur-xl">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-[#79d8e3]">
                          Placement readiness
                        </p>
                        <p className="mt-1.5 text-base font-bold text-white sm:text-lg">
                          Your preparation, organized
                        </p>
                      </div>
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#4dd4df]/25 bg-[#4dd4df]/10 text-[#79d8e3]">
                        <Target size={19} aria-hidden="true" />
                      </span>
                    </div>
                    <div className="mt-4 grid grid-cols-3 gap-2">
                      {[
                        { label: "Career", icon: Compass },
                        { label: "Skills", icon: BarChart3 },
                        { label: "Practice", icon: ClipboardCheck },
                      ].map(({ label, icon: Icon }) => (
                        <div key={label} className="rounded-xl border border-white/10 bg-white/[0.055] px-2 py-3 text-center">
                          <Icon size={16} className="mx-auto text-[#79d8e3]" aria-hidden="true" />
                          <span className="mt-1.5 block text-[0.68rem] font-semibold text-slate-200 sm:text-xs">{label}</span>
                        </div>
                      ))}
                    </div>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </section>

      {/* Value Proposition Strip */}
      <section className="landing-section border-y border-white/10 bg-[#0b1524]/90 py-8">
        <div className="max-w-6xl mx-auto px-6">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="text-base font-bold text-white flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#4dd4df] inline-block animate-pulse" />
              Connected Placement Preparation System
            </div>
            <div className="text-xs font-mono tracking-[0.18em] text-[#4dd4df]">
              CONNECTED PREPARATION WORKFLOW
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {valueStrip.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="landing-float flex items-center gap-3 rounded-2xl border border-white/10 bg-[#101c2d]/80 px-4 py-3.5 shadow-sm transition-all hover:border-[#4dd4df]/40 hover:-translate-y-1 hover:shadow-[0_0_20px_rgba(77,212,223,0.15)]"
                >
                  <Icon size={18} className="text-[#4dd4df] shrink-0" />
                  <span className="text-sm font-semibold text-slate-200">{item.title}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Before vs After Section */}
      <section className="landing-section max-w-6xl mx-auto px-6 py-20">
        <SectionLabel>THE PARADIGM SHIFT</SectionLabel>
        <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
          <div>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight mb-5 text-white">
              Placement Preparation Should Not Be Fragmented
            </h2>
            <p className="text-base leading-relaxed text-slate-300">
              Students juggle separate portals for resumes, test preps, mock questions, coding projects, and job boards.
              CareerForge AI replaces this guesswork with an interconnected intelligence pipeline where every test,
              project, and resume review strengthens your placement readiness score.
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <FlowColumn label="TRADITIONAL / DISCONNECTED" items={beforeFlow} accent="bg-amber-400" />
            <FlowColumn label="CAREERFORGE AI / UNIFIED" items={afterFlow} accent="bg-[#4dd4df]" />
          </div>
        </div>
      </section>

      {/* 5-Step Workflow Section */}
      <section id="how" className="landing-section border-t border-white/10 bg-[#0b1524]/60 py-20">
        <div className="max-w-6xl mx-auto px-6">
          <SectionLabel>HOW CAREERFORGE AI WORKS</SectionLabel>
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight mb-12 max-w-2xl text-white">
            A cohesive trajectory from onboarding to offer letter.
          </h2>
          <div className="grid gap-5 md:grid-cols-5">
            {workflow.map((step, index) => (
              <div
                key={step.title}
                className="landing-card relative rounded-2xl border border-white/10 bg-[#101c2d]/85 backdrop-blur-md p-4 shadow-lg transition-all hover:border-[#4dd4df]/40"
              >
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-[#4dd4df]/15 border border-[#4dd4df]/30 text-sm font-black font-mono text-[#4dd4df] shadow-[0_0_15px_rgba(77,212,223,0.2)]">
                  {String(index + 1).padStart(2, "0")}
                </div>
                <h3 className="mb-2 text-base font-bold text-white">{step.title}</h3>
                <p className="text-xs leading-relaxed text-slate-400">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Core Platform Modules Grid */}
      <section id="features" className="landing-section max-w-6xl mx-auto px-6 py-20 border-t border-white/10">
        <SectionLabel>CORE PLATFORM MODULES</SectionLabel>
        <h2 className="text-3xl sm:text-4xl font-black tracking-tight mb-4 max-w-2xl text-white">
          Engineered for every stage of your campus recruitment.
        </h2>
        <p className="mb-12 max-w-2xl text-base leading-relaxed text-slate-300">
          CareerForge AI links every major preparation pillar so actions taken in one module automatically
          inform your customized roadmap, aptitude focus, and interview recommendations.
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {modules.map((module, index) => {
            const Icon = module.icon;
            return (
              <Panel
                key={module.title}
                className="landing-card group rounded-2xl p-5 transition-all duration-300 hover:-translate-y-1 hover:border-[#4dd4df]/40 hover:shadow-[0_0_30px_rgba(77,212,223,0.15)]"
              >
                <div className="mb-5 flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-[#4dd4df] transition-all group-hover:border-[#4dd4df]/50 group-hover:bg-[#4dd4df]/20 group-hover:shadow-[0_0_15px_rgba(77,212,223,0.3)]">
                    <Icon size={20} />
                  </div>
                  <span className="text-xs font-mono font-semibold text-slate-500 group-hover:text-[#4dd4df] transition-colors">
                    MOD_{String(index + 1).padStart(2, "0")}
                  </span>
                </div>
                <h3 className="mb-2 text-lg font-bold text-white">{module.title}</h3>
                <p className="text-sm leading-relaxed text-slate-400">{module.body}</p>
              </Panel>
            );
          })}
        </div>
      </section>

      {/* Personalization Pipeline Section */}
      <section className="landing-section border-t border-white/10 bg-[#0b1524]/60 py-20">
        <div className="max-w-6xl mx-auto px-6 grid gap-10 lg:grid-cols-[0.9fr_1.1fr] items-center">
          <div>
            <SectionLabel>PERSONALIZATION PIPELINE</SectionLabel>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight mb-5 text-white">
              Dynamic Guidance Tailored to Your Specific Profile
            </h2>
            <p className="text-base leading-relaxed text-slate-300">
              No generic tutorials or one-size-fits-all roadmaps. CareerForge AI synthesizes your academic background,
              GitHub repositories, uploaded resume, and aptitude diagnostics to formulate high-impact, custom sprints.
            </p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-[#101c2d]/90 backdrop-blur-md p-5 shadow-2xl">
            <div className="grid gap-3 sm:grid-cols-5">
              {personalizationInputs.map((item) => (
                <div
                  key={item}
                  className="rounded-xl border border-white/10 bg-white/5 p-3 text-center text-xs font-semibold text-slate-300"
                >
                  {item}
                </div>
              ))}
            </div>
            <div className="flex h-10 items-center justify-center text-[#4dd4df]">
              <ArrowDown size={18} />
            </div>
            <div className="rounded-xl border border-[#4dd4df]/30 bg-[#4dd4df]/10 p-4 text-center shadow-[0_0_20px_rgba(77,212,223,0.15)]">
              <BrainCircuit className="mx-auto mb-2 text-[#4dd4df]" size={26} />
              <div className="font-black text-white text-base">Neural Skill & Match Processing</div>
            </div>
            <div className="flex h-10 items-center justify-center text-[#4dd4df]">
              <ArrowDown size={18} />
            </div>
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center font-bold text-emerald-400 text-sm">
              Adaptive Milestones & Verified Placement Readiness
            </div>
          </div>
        </div>
      </section>

      {/* Target Roles Grid */}
      <section className="landing-section max-w-6xl mx-auto px-6 py-20 border-t border-white/10">
        <SectionLabel>ROLE-BASED CURRICULA</SectionLabel>
        <h2 className="text-3xl sm:text-4xl font-black tracking-tight mb-4 text-white">
          Prepare Specifically for Your Desired Role
        </h2>
        <p className="mb-10 max-w-2xl text-base leading-relaxed text-slate-300">
          Target the exact skill bars, coding standards, and interview formats demanded by top technology employers.
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {roles.map((role) => (
            <div
              key={role}
              className="landing-card rounded-2xl border border-white/10 bg-[#101c2d]/85 p-5 transition-all hover:border-[#4dd4df]/40 hover:shadow-[0_0_25px_rgba(77,212,223,0.12)]"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2.5 rounded-xl bg-[#4dd4df]/10 text-[#4dd4df] border border-[#4dd4df]/20">
                  <BriefcaseBusiness size={20} />
                </div>
                <h3 className="text-base font-bold text-white">{role}</h3>
              </div>
              <div className="flex flex-wrap gap-2 mt-4">
                {["Core Competencies", "System Design", "Aptitude Drills", "Mock Rounds"].map((tag) => (
                  <span
                    key={tag}
                    className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-300"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Placement Readiness Section */}
      <section className="landing-section max-w-6xl mx-auto px-6 py-20 border-t border-white/10">
        <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] items-center">
          <div>
            <SectionLabel>PLACEMENT READINESS</SectionLabel>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight mb-5 text-white">
              Understand the parts of preparation you can strengthen
            </h2>
            <p className="text-base leading-relaxed text-slate-300">
              Bring your career direction, skill development, resume, aptitude, interview practice, and learning progress
              into one view. Use the information already saved in your workspace to decide what to focus on next.
            </p>
          </div>
          <Panel className="rounded-2xl p-5">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
              <div>
                <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#79d8e3]">Readiness dimensions</div>
                <div className="mt-2 text-lg font-semibold text-white">A broader view of your preparation</div>
              </div>
              <div className="rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-slate-300">
                Based on your saved progress
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {readinessDimensions.map((dimension) => (
                <div key={dimension} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3 text-sm font-medium text-slate-200">
                  <CheckCircle2 size={16} className="shrink-0 text-[#79d8e3]" aria-hidden="true" />
                  {dimension}
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </section>

      {/* Journey Map Section */}
      <section className="landing-section border-t border-white/10 bg-[#0b1524]/60 py-20">
        <div className="max-w-6xl mx-auto px-6">
          <Panel className="p-5 sm:p-6 rounded-2xl">
            <div className="mb-6">
              <div className="text-xs tracking-widest text-[#4dd4df] font-mono uppercase">
                COMPREHENSIVE STUDENT ROADMAP
              </div>
              <h2 className="mt-2 text-2xl md:text-3xl font-black text-white">Your Preparation Map</h2>
            </div>
            <JourneyMap />
          </Panel>
        </div>
      </section>

      {/* Comparison Section */}
      <section className="max-w-6xl mx-auto px-6 py-20 border-t border-white/10">
        <SectionLabel>THE ADVANTAGE</SectionLabel>
        <h2 className="text-3xl sm:text-4xl font-black tracking-tight mb-12 text-white">
          A cleaner, smarter way to secure top placements.
        </h2>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="landing-card rounded-2xl border border-white/10 bg-[#101c2d]/60 p-5 sm:p-6">
            <h3 className="mb-5 text-xl font-black text-slate-400">Traditional Preparation</h3>
            <div className="space-y-4">
              {traditional.map((item) => (
                <div key={item} className="flex items-center gap-3 text-sm text-slate-400">
                  <span className="h-2 w-2 rounded-full bg-red-400 shrink-0" />
                  {item}
                </div>
              ))}
            </div>
          </div>
          <div className="landing-card rounded-2xl border border-[#4dd4df]/40 bg-[#101c2d]/90 p-5 sm:p-6 shadow-[0_0_40px_rgba(77,212,223,0.12)]">
            <h3 className="mb-5 text-xl font-black text-white flex items-center gap-2">
              <Sparkles size={20} className="text-[#4dd4df]" />
              CareerForge AI Ecosystem
            </h3>
            <div className="space-y-4">
              {careerForge.map((item) => (
                <div key={item} className="flex items-center gap-3 text-sm font-semibold text-slate-100">
                  <CheckCircle2 size={18} className="text-[#4dd4df] shrink-0" />
                  {item}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Final Call to Action */}
      <section className="landing-section max-w-6xl mx-auto px-6 py-24 border-t border-white/10">
        <Panel className="landing-cta rounded-3xl p-5 sm:p-10 text-center">
          <div className="inline-flex mb-5 items-center justify-center rounded-full border border-[#4dd4df]/40 bg-[#4dd4df]/10 px-4 py-1.5 text-xs tracking-[0.2em] text-[#4dd4df] font-mono shadow-[0_0_20px_rgba(77,212,223,0.2)]">
            <Sparkles size={14} className="mr-2" />
            READY TO STAND OUT?
          </div>
          <h2 className="text-3xl sm:text-5xl font-black tracking-tight mb-5 text-white">
            Start Building Your Placement Readiness Today
          </h2>
          <p className="mb-8 max-w-2xl mx-auto text-base leading-relaxed text-slate-300">
            Diagnose your strengths, close high-priority skill gaps, build a verified engineering profile,
            and head into company interviews with complete confidence.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Button href="/register" className="!px-8 !py-3.5 !text-base">
              Start Your Journey
            </Button>
            <Button href="#features" variant="secondary" icon={false} className="!px-8 !py-3.5 !text-base">
              Explore All Modules <ChevronRight size={16} />
            </Button>
          </div>
        </Panel>
      </section>

      <CreatorCredit />
      <SiteFooter />
    </div>
  );
}
