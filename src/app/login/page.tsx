import { redirect } from "next/navigation";
import { connection } from "next/server";
import LoginForm from "./login-form";
import { getCurrentUser } from "@/lib/auth-server";

export default async function LoginPage() {
  await connection();

  let isAuthenticated = false;
  try {
    isAuthenticated = Boolean(await getCurrentUser());
  } catch (error) {
    // Keep the sign-in form available when the auth service is temporarily unavailable.
    console.error("Unable to check session on login page:", error);
  }

  if (isAuthenticated) redirect("/dashboard");
  return <LoginForm />;
}
