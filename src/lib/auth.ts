"use client";

import { createAuthClient } from "@neondatabase/auth/next";

export const authClient = createAuthClient();

export type UserSession = {
  name: string;
  email: string;
  emailVerified?: boolean;
  createdAt?: string | null;
  onboardingComplete: boolean;
};

export async function getSession(): Promise<UserSession | null> {
  try {
    const response = await fetch("/api/auth/me", {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    });
    if (response.status === 401) return null;
    if (!response.ok) throw new Error("Unable to verify your session. Please try again.");

    const data = (await response.json()) as { user?: UserSession | null };
    return data.user ?? null;
  } catch {
    throw new Error("Unable to verify your session. Please try again.");
  }
}

export async function clearSession() {
  const { error } = await authClient.signOut({});
  if (error) throw error;
}

export async function isAuthenticated() {
  return Boolean(await getSession());
}
