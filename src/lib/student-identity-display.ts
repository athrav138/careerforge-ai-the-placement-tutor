type IdentityValues = {
  name?: string | null;
  email?: string | null;
} | null | undefined;

function nonEmpty(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed || undefined;
}

function emailName(email: string | null | undefined) {
  const address = nonEmpty(email);
  return address?.split("@")[0] || undefined;
}

export function resolveStudentIdentityDisplay(
  appSession: IdentityValues,
  authIdentity: IdentityValues,
) {
  const name = nonEmpty(appSession?.name)
    || nonEmpty(authIdentity?.name)
    || emailName(appSession?.email)
    || emailName(authIdentity?.email)
    || "Student profile";

  return {
    name,
    email: nonEmpty(appSession?.email) || nonEmpty(authIdentity?.email) || "Manage your account",
  };
}
