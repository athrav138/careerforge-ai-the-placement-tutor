export type CompletedSkillAttempt = {
  id: string;
  completedAt: Date | null;
  createdAt: Date;
  questions: { id: string; skillId: string | null }[];
  answers: { questionId: string; skillId: string | null; isCorrect: boolean }[];
};

export type SkillPerformanceSummary = {
  skillId: string;
  totalQuestions: number;
  attemptedQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  accuracy: number;
  assessmentCount: number;
  lastAssessedAt: Date;
};

export function getAttemptAnalysisAccess(
  attempt: { studentProfileId: string; status: string } | null,
  currentStudentProfileId: string,
): "NOT_FOUND" | "FORBIDDEN" | "INCOMPLETE" | null {
  if (!attempt) return "NOT_FOUND";
  if (attempt.studentProfileId !== currentStudentProfileId) return "FORBIDDEN";
  if (attempt.status !== "COMPLETED") return "INCOMPLETE";
  return null;
}

type MutableSummary = SkillPerformanceSummary & {
  attempts: Set<string>;
};

/** Rebuilds per-skill evidence from completed attempts; retries are idempotent. */
export function aggregateCompletedSkillAttempts(attempts: CompletedSkillAttempt[]): SkillPerformanceSummary[] {
  const summaries = new Map<string, MutableSummary>();

  for (const attempt of attempts) {
    const assessedAt = attempt.completedAt ?? attempt.createdAt;
    for (const question of attempt.questions) {
      if (!question.skillId) continue;
      const summary = getOrCreate(summaries, question.skillId, assessedAt);
      summary.totalQuestions += 1;
    }

    for (const answer of attempt.answers) {
      if (!answer.skillId) continue;
      const summary = getOrCreate(summaries, answer.skillId, assessedAt);
      summary.attemptedQuestions += 1;
      if (answer.isCorrect) summary.correctAnswers += 1;
      summary.attempts.add(attempt.id);
      if (assessedAt > summary.lastAssessedAt) summary.lastAssessedAt = assessedAt;
    }
  }

  return [...summaries.values()]
    .filter((summary) => summary.attemptedQuestions > 0)
    .map(({ attempts: distinctAttempts, ...summary }) => ({
      ...summary,
      incorrectAnswers: summary.attemptedQuestions - summary.correctAnswers,
      accuracy: (summary.correctAnswers / summary.attemptedQuestions) * 100,
      assessmentCount: distinctAttempts.size,
    }))
    .sort((left, right) => left.skillId.localeCompare(right.skillId));
}

function getOrCreate(summaries: Map<string, MutableSummary>, skillId: string, assessedAt: Date) {
  let summary = summaries.get(skillId);
  if (!summary) {
    summary = {
      skillId,
      totalQuestions: 0,
      attemptedQuestions: 0,
      correctAnswers: 0,
      incorrectAnswers: 0,
      accuracy: 0,
      assessmentCount: 0,
      lastAssessedAt: assessedAt,
      attempts: new Set<string>(),
    };
    summaries.set(skillId, summary);
  }
  return summary;
}
