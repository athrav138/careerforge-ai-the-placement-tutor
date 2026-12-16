"use client";

import { Suspense, useActionState, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { login } from "./actions";
import { authClient } from "@/lib/auth";
import BrandLogo from "@/components/brand-logo";
import AuthLoading from "@/components/auth/auth-loading";

function LoginForm() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [loginState, loginAction, loginPending] = useActionState(login, undefined);
  const router = useRouter();
  const searchParams = useSearchParams();
  const authError = searchParams.get("error");
  const providerError = authError === "profile_sync_failed"
    ? "Your identity was verified, but your CareerForge profile could not be loaded. Please try again."
    : authError === "auth_failed" || authError === "oauth_failed"
      ? "Google sign-in was canceled or could not be completed. Please try again."
      : "";

  useEffect(() => {
    if (loginState?.redirectTo) router.replace(loginState.redirectTo);
  }, [loginState?.redirectTo, router]);

  const handleGoogleLogin = async () => {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const { error: oauthError } = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/auth/callback",
        errorCallbackURL: "/login?error=oauth_failed",
      });
      if (oauthError) setError("Google sign-in is unavailable. Please try again.");
    } catch {
      setError("Google sign-in is unavailable. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="grid min-h-screen bg-[#08111f] text-white font-sans selection:bg-[#4dd4df]/30 lg:grid-cols-2">
      {/* Left side - Visuals */}
      <div className="relative hidden min-h-screen flex-col justify-between gap-8 overflow-hidden bg-gradient-to-br from-[#142238] via-[#101c2d] to-[#08111f] p-10 lg:flex xl:p-16">
        <div className="absolute inset-0 z-0">
          <div aria-hidden="true" className="absolute -right-32 top-16 h-96 w-96 rounded-full bg-blue-400/[0.08] blur-3xl" />
          <div aria-hidden="true" className="absolute -bottom-32 -left-32 h-96 w-96 rounded-full bg-[#4dd4df]/[0.06] blur-3xl" />
        </div>

        <div className="relative z-10">
          <Link href="/" className="inline-flex h-12 items-center">
            <BrandLogo className="h-12 w-48" />
          </Link>
        </div>
        <div className="relative z-10 mx-auto w-full max-w-xl flex-1 content-center py-2">
          <div className="mb-5 flex items-center gap-2 text-sm font-medium text-[#b7eaf0]">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#79d8e3]" />
            Career prep, together
          </div>
          <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/15 bg-[#0b1524] shadow-[0_24px_70px_rgba(2,8,23,0.45)]">
            <Image
              src="/landing/career-student.jpg"
              alt="Students collaborating on a laptop during career preparation"
              fill
              priority
              sizes="(min-width: 1280px) 42vw, (min-width: 1024px) 45vw, 100vw"
              className="object-cover object-center"
            />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-tr from-[#08111f]/35 via-[#08111f]/10 to-blue-200/[0.08]" />
          </div>
          <div className="mt-7">
            <p className="mb-3 text-sm font-semibold uppercase tracking-[0.14em] text-[#79d8e3]">Your preparation workspace</p>
            <h2 className="text-3xl font-semibold leading-tight tracking-tight xl:text-4xl">Build a stronger resume. Prepare smarter. Move closer to your career goals.</h2>
            <p className="mt-4 max-w-lg text-base leading-7 text-slate-300">Get AI-powered resume insights and personalized career preparation with CareerForge AI.</p>
          </div>
        </div>
        <p className="relative z-10 text-xs text-slate-400">CareerForge AI · The Placement Tutor</p>
      </div>

      {/* Right side - Form */}
      <div className="flex min-h-screen w-full items-center justify-center overflow-y-auto px-5 py-10 sm:px-8 lg:px-12">
        <div className="relative z-10 w-full max-w-md rounded-2xl border border-white/10 bg-[#101c2d]/80 p-5 shadow-[0_20px_55px_rgba(2,8,23,0.3)] sm:p-7">
          <div className="mb-8 lg:hidden">
            <Link href="/" className="inline-block">
              <BrandLogo className="h-10 w-40" />
            </Link>
          </div>

          <h1 className="text-3xl font-semibold tracking-tight">Welcome back</h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">Sign in to continue your career preparation.</p>

          {(error || loginState?.error || providerError) && (
            <div role="alert" className="mt-5 mb-6 rounded-xl border border-red-300/20 bg-red-400/10 p-4 text-sm leading-6 text-red-100">
              {error || loginState?.error || providerError}
            </div>
          )}

          <button
            onClick={handleGoogleLogin}
            type="button"
            disabled={loading}
            className="mt-7 mb-6 flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-3 font-medium text-white transition-colors hover:bg-white/[0.08]"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
              <path d="M12.0003 4.75C13.7703 4.75 15.3553 5.36 16.6053 6.54998L20.0303 3.125C17.9502 1.19 15.2353 0 12.0003 0C7.31028 0 3.25527 2.69 1.28027 6.60998L5.27028 9.70498C6.21525 6.86 8.87028 4.75 12.0003 4.75Z" fill="#EA4335" />
              <path d="M23.49 12.275C23.49 11.49 23.415 10.73 23.3 10H12V14.51H18.47C18.18 15.99 17.34 17.25 16.08 18.1L19.945 21.1C22.2 19.01 23.49 15.92 23.49 12.275Z" fill="#4285F4" />
              <path d="M5.26498 14.2949C5.02498 13.5699 4.88501 12.7999 4.88501 11.9999C4.88501 11.1999 5.01998 10.4299 5.26498 9.7049L1.275 6.60986C0.46 8.22986 0 10.0599 0 11.9999C0 13.9399 0.46 15.7699 1.28 17.3899L5.26498 14.2949Z" fill="#FBBC05" />
              <path d="M12.0004 24.0001C15.2404 24.0001 17.9654 22.935 19.9454 21.095L16.0804 18.095C15.0054 18.82 13.6204 19.245 12.0004 19.245C8.8704 19.245 6.21537 17.135 5.26537 14.29L1.27539 17.385C3.25539 21.31 7.3104 24.0001 12.0004 24.0001Z" fill="#34A853" />
            </svg>
            {loading ? "Connecting to Google..." : "Continue with Google"}
          </button>

          <div className="relative mb-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-white/10"></div>
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-[#08111f] px-2 text-slate-500">Or continue with</span>
            </div>
          </div>

          <form action={loginAction} aria-busy={loading || loginPending} className="space-y-5">
            <div>
              <label htmlFor="login-email" className="mb-2 block text-sm font-medium text-slate-300">Email address</label>
              <input
                id="login-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                className="w-full rounded-xl border border-white/10 bg-[#0b1524] px-4 py-3 text-sm text-white transition-colors placeholder:text-slate-500 focus:border-[#79d8e3] focus:outline-none focus:ring-2 focus:ring-[#79d8e3]/20"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label htmlFor="login-password" className="mb-2 block text-sm font-medium text-slate-300">Password</label>
              <input
                id="login-password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                className="w-full rounded-xl border border-white/10 bg-[#0b1524] px-4 py-3 text-sm text-white transition-colors placeholder:text-slate-500 focus:border-[#79d8e3] focus:outline-none focus:ring-2 focus:ring-[#79d8e3]/20"
                placeholder="Enter password"
              />
            </div>

            <div className="flex justify-end">
              <Link href="/forgot-password" className="text-sm font-medium text-[#79d8e3] transition-colors hover:text-white">
                Forgot password?
              </Link>
            </div>

            <button
              type="submit"
              disabled={loading || loginPending}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-[#4dd4df] px-4 py-3 font-semibold text-[#08111f] transition-all hover:brightness-105 disabled:cursor-wait disabled:opacity-60"
            >
              {loginPending ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="text-sm text-slate-400 text-center mt-8">
            Don&apos;t have an account?{" "}
            <Link href="/register" className="font-semibold text-[#79d8e3] transition-colors hover:text-white">Create account</Link>
          </p>
        </div>
      </div>
    </main>
  );
}

export default function Login() {
  return <Suspense fallback={<AuthLoading label="Preparing sign in…" />}><LoginForm /></Suspense>;
}
