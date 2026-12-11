import type { MentorContext } from "@/lib/mentor/types";

const DEFAULT_QUESTIONS = [
  "What should I focus on today?",
  "What are my biggest skill gaps for my target role?",
  "How can I improve my resume?",
];

/**
 * Deterministic, evidence-based starter questions. No model call is needed —
 * each question is only offered when the corresponding evidence exists, and
 * missing data produces honest fallback questions instead of invented claims.
 */
export function buildSuggestedQuestions(context: MentorContext): string[] {
  const questions: string[] = [];
  const role = context.career.title ?? context.skillGaps?.careerTitle ?? null;
  const roleSuffix = role ? ` for ${role}` : "";

  if (context.skillGaps && (context.skillGaps.topGaps.length > 0 || context.skillGaps.skillsNeedingAssessment.length > 0)) {
    questions.push(`What are my biggest skill gaps${roleSuffix}, and what should I learn first?`);
  }
  if (context.roadmap.priorityTasks.length > 0) {
    questions.push("Which roadmap task should I complete next?");
  }
  if (context.aptitude.weakSkills.length > 0) {
    const weakest = context.aptitude.weakSkills[0];
    questions.push(`Why do I keep missing ${weakest.name} questions, and how do I improve?`);
  }
  if (context.interview.completedCount > 0 && context.interview.weakestDimension) {
    questions.push(`Give me feedback on my mock interview ${context.interview.weakestDimension.replace(/([A-Z])/g, " $1").toLowerCase().trim()} and a practice question.`);
  }
  if (context.resume.atsScore !== null && context.resume.atsScore < 75) {
    questions.push("Which resume findings should I fix first?");
  }
  if (context.profileQuality && context.profileQuality.overallScore < 70) {
    questions.push("How can I improve my profile quality score?");
  }
  if (context.readiness.recommendations.length > 0) {
    questions.push("What is the single most valuable thing I can do for placements this week?");
  }
  if (context.projects.recommended.length > 0 && context.projects.completed.length === 0) {
    questions.push("Which project should I build to strengthen my portfolio?");
  }

  for (const fallback of DEFAULT_QUESTIONS) {
    if (questions.length >= 4) break;
    if (!questions.includes(fallback)) questions.push(fallback);
  }
  return questions.slice(0, 4);
}
