import { redirect } from "next/navigation";
import { connection } from "next/server";
import LoginForm from "./login-form";
import { getCurrentUser } from "@/lib/auth-server";

export default async function LoginPage() {
  await connection();

  let isAuthenticated = false;
  try {
    isAuthenticated = Boolean(await getCurrentUser());
  } catch {
    // Keep the sign-in form available when the auth service is temporarily unavailable.
    console.warn("Neon Auth session check is temporarily unavailable on the login page.");
  }

  if (isAuthenticated) redirect("/dashboard");
  return <LoginForm />;
}
