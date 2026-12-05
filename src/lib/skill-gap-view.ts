export type SkillGapViewState = "loading" | "error" | "empty" | "populated";

export function getSkillGapViewState(input: { loading: boolean; error: boolean; hasData: boolean }): SkillGapViewState {
  if (input.loading) return "loading";
  if (input.error) return "error";
  return input.hasData ? "populated" : "empty";
}
