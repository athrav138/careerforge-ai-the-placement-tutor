export type ResumeAnalysisResult = {
  atsScore: number;
  matchedSkills: string[];
  missingSkills: string[];
  detectedSkills: string[];
  keywords: string[];
  recommendations: string[];
  sectionScore: number;
};

const RESUME_SECTIONS = [
  { name: "Education", keywords: ["education", "academic", "university", "college", "school"] },
  { name: "Experience", keywords: ["experience", "employment", "work history", "jobs"] },
  { name: "Projects", keywords: ["projects", "personal projects", "academic projects"] },
  { name: "Skills", keywords: ["skills", "technologies", "core competencies", "technical skills"] },
  { name: "Summary", keywords: ["summary", "objective", "profile", "about me"] },
] as const;

export function scoreResumeText(
  extractedText: string,
  requiredSkills: string[],
  availableSkills: string[],
): ResumeAnalysisResult {
  const text = extractedText.toLowerCase();
  const detectedSkills = availableSkills.filter((skill) => text.includes(skill.toLowerCase()));
  const detectedSkillSet = new Set(detectedSkills);
  const matchedSkills = requiredSkills.filter((skill) => detectedSkillSet.has(skill));
  const missingSkills = requiredSkills.filter((skill) => !detectedSkillSet.has(skill));
  const recommendations: string[] = [];

  let detectedSectionsCount = 0;
  for (const section of RESUME_SECTIONS) {
    if (section.keywords.some((keyword) => text.includes(keyword))) {
      detectedSectionsCount += 1;
    } else {
      recommendations.push(`Consider adding an explicit "${section.name}" section to your resume.`);
    }
  }

  const sectionScore = Math.round((detectedSectionsCount / RESUME_SECTIONS.length) * 100);
  if (missingSkills.length > 0) {
    recommendations.push(`Add the following critical skills if you possess them: ${missingSkills.slice(0, 3).join(", ")}.`);
  }

  const skillScore = requiredSkills.length > 0
    ? Math.round((matchedSkills.length / requiredSkills.length) * 100)
    : 100;

  return {
    atsScore: Math.round((skillScore * 0.6) + (sectionScore * 0.4)),
    matchedSkills,
    missingSkills,
    detectedSkills,
    keywords: detectedSkills,
    recommendations,
    sectionScore,
  };
}
