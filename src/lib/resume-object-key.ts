export type ResumeObjectIdentity = {
  studentProfileId: string;
  resumeId: string;
  fileName: string;
};

export function createResumeObjectKey(
  studentProfileId: string,
  resumeId: string,
  fileName: string,
): string {
  return `resumes/${studentProfileId}/${resumeId}/${fileName}`;
}

export function parseResumeObjectKey(key: string): ResumeObjectIdentity | null {
  const parts = key.split("/");
  if (
    parts.length !== 4
    || parts[0] !== "resumes"
    || parts.some((part) => !part || part === "." || part === ".." || part.includes("\\") || part.includes("\0"))
  ) {
    return null;
  }

  const [, studentProfileId, resumeId, fileName] = parts;
  if (!studentProfileId || !resumeId || !fileName) return null;
  return { studentProfileId, resumeId, fileName };
}
