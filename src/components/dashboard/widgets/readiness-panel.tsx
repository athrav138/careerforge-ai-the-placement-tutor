import Panel from "@/components/ui/panel";
import Gauge from "@/components/ui/gauge";
import ScoreBar from "@/components/ui/score-bar";

type ReadinessPanelProps = {
  readiness: {
    overallScore: number;
    overallScoreAvailable: boolean;
    coverage: number;
    category: string;
    metrics: {
      career: { score: number; available: boolean };
      skills: { score: number; available: boolean };
      resume: { score: number; available: boolean };
      aptitude: { score: number; available: boolean };
      interview: { score: number; available: boolean };
      learning: { score: number; available: boolean };
      projects: { score: number; available: boolean };
      github: { score: number; available: boolean };
      linkedin: { score: number; available: boolean };
    };
    recommendations?: { id: string; title: string; detail: string; href: string }[];
  } | null;
};

export default function ReadinessPanel({ readiness }: ReadinessPanelProps) {
  const metrics = readiness?.metrics;
  return (
    <Panel className="rounded-2xl p-5">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#79d8e3]">Placement readiness</div>
          <h2 className="mt-2 text-xl font-bold tracking-tight text-white">Your current readiness</h2>
        </div>
        <div className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-300">
          {readiness?.category ?? "Waiting for data"}
        </div>
      </div>
      <div className="flex flex-col md:flex-row items-center gap-6">
        <div className="flex-1">
          <Gauge value={readiness?.overallScoreAvailable ? readiness.overallScore : null} />
          <p className="text-center text-xs text-slate-400">{readiness?.coverage ?? 0}% assessment coverage across measured preparation areas</p>
        </div>
        <div className="flex-1 w-full space-y-3.5">
          <ScoreBar label="Career Match" value={metrics?.career.available ? metrics.career.score : null} accent="#4dd4df" />
          <ScoreBar label="Technical Skills" value={metrics?.skills.available ? metrics.skills.score : null} accent="#10b981" />
          <ScoreBar label="Resume ATS" value={metrics?.resume.available ? metrics.resume.score : null} accent="#3b82f6" />
          <ScoreBar label="Aptitude Mastery" value={metrics?.aptitude.available ? metrics.aptitude.score : null} accent="#8b5cf6" />
          <ScoreBar label="Interview Confidence" value={metrics?.interview.available ? metrics.interview.score : null} accent="#f59e0b" />
          <ScoreBar label="Learning Progress" value={metrics?.learning.available ? metrics.learning.score : null} accent="#4dd4df" />
          <ScoreBar label="Projects" value={metrics?.projects?.available ? metrics.projects.score : null} accent="#ec4899" />
          <ScoreBar label="GitHub" value={metrics?.github?.available ? metrics.github.score : null} accent="#06b6d4" />
          <ScoreBar label="LinkedIn" value={metrics?.linkedin?.available ? metrics.linkedin.score : null} accent="#0284c7" />
        </div>
      </div>
    </Panel>
  );
}
