import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import RegisterForm from "./register-form";

export default async function RegisterPage() {
  await connection();

  let isAuthenticated = false;
  try {
    isAuthenticated = Boolean(await getCurrentUser());
  } catch {
    // Keep the registration form available when the auth service is temporarily unavailable.
    console.warn("Neon Auth session check is temporarily unavailable on the registration page.");
  }

  if (isAuthenticated) redirect("/dashboard");
  return <RegisterForm />;
}
