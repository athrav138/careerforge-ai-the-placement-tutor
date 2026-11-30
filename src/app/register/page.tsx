import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import RegisterForm from "./register-form";

export default async function RegisterPage() {
  await connection();

  let isAuthenticated = false;
  try {
    isAuthenticated = Boolean(await getCurrentUser());
  } catch (error) {
    // Keep the registration form available when the auth service is temporarily unavailable.
    console.error("Unable to check session on registration page:", error);
  }

  if (isAuthenticated) redirect("/dashboard");
  return <RegisterForm />;
}
