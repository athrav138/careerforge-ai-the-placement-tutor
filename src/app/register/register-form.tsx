"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { signup } from "../login/actions";
import { authClient } from "@/lib/auth";
import BrandLogo from "@/components/brand-logo";

export default function Register() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);

  const handleGoogleLogin = async () => {
    setError("");
    try {
      const { error: oauthError } = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/dashboard",
      });
      if (oauthError) setError("Google sign-up is unavailable. Please try again.");
    } catch {
      setError("Google sign-up is unavailable. Please try again.");
    }
  };

  const handleVerifyEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!verificationEmail) return;

    const otp = String(new FormData(event.currentTarget).get("otp") ?? "").trim();
    if (!/^\d{4,12}$/.test(otp)) {
      setError("Enter the verification code from your email.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");
    try {
      const { data, error: verificationError } = await authClient.emailOtp.verifyEmail({
        email: verificationEmail,
        otp,
      });
      if (verificationError || !data?.status) {
        setError("That verification code is invalid or expired. Request a new code and try again.");
        return;
      }

      setVerificationEmail(null);
      setVerified(true);
      setMessage("Your email is verified. Sign in to continue.");
    } catch {
      setError("We couldn't verify that code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!verificationEmail) return;

    setLoading(true);
    setError("");
    setMessage("");
    try {
      const { error: resendError } = await authClient.emailOtp.sendVerificationOtp({
        email: verificationEmail,
        type: "email-verification",
      });
      if (resendError) {
        setError("We couldn't send another verification code. Please try again later.");
        return;
      }
      setMessage("A new verification code has been sent.");
    } catch {
      setError("We couldn't send another verification code. Please try again later.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="grid min-h-screen bg-[#08111f] text-white font-sans selection:bg-[#4dd4df]/30 lg:grid-cols-2">
      {/* Left side - Visuals */}
      <div className="relative hidden min-h-screen flex-col justify-between overflow-hidden bg-gradient-to-br from-[#142238] via-[#101c2d] to-[#08111f] p-12 lg:flex xl:p-16">
        <div className="absolute inset-0 z-0">
          <div aria-hidden="true" className="absolute -right-32 top-16 h-96 w-96 rounded-full bg-blue-400/[0.08] blur-3xl" />
        </div>

        <div className="relative z-10">
          <Link href="/" className="inline-flex h-12 items-center">
            <BrandLogo className="h-12 w-48" />
          </Link>
        </div>
        <div className="relative z-10 max-w-xl pb-8">
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.14em] text-[#79d8e3]">Your preparation workspace</p>
          <h2 className="text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">Build clarity around your next career move.</h2>
          <p className="mt-5 max-w-lg text-base leading-7 text-slate-300">Start with your goals and experience, then build a preparation plan around the skills you want to grow.</p>
          <div className="mt-8 flex flex-wrap gap-2 text-sm text-slate-200">
            {["Career direction", "Focused practice", "Visible progress"].map((item) => <span key={item} className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5">{item}</span>)}
          </div>
        </div>
        <p className="relative z-10 text-xs text-slate-400">CareerForge AI · The Placement Tutor</p>
      </div>

      {/* Right side - Form */}
      <div className="flex min-h-screen w-full items-center justify-center overflow-y-auto px-5 py-10 sm:px-8 lg:px-12">
        {/* Glow effect */}
        <div className="relative z-10 w-full max-w-md rounded-2xl border border-white/10 bg-[#101c2d]/80 p-5 shadow-[0_20px_55px_rgba(2,8,23,0.3)] sm:p-7">
          <div className="lg:hidden mb-8">
            <Link href="/" className="inline-block">
              <BrandLogo className="h-10 w-40" />
            </Link>
          </div>

          <h1 className="text-3xl font-semibold tracking-tight">
            {verificationEmail ? "Verify your email" : verified ? "Email verified" : "Create your account"}
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            {verificationEmail
              ? <>Enter the code sent to <span className="font-medium text-slate-200">{verificationEmail}</span>.</>
              : verified
                ? "Your account is ready."
                : "Set up your student profile and start shaping your preparation plan."}
          </p>

          {error && (
            <div role="alert" className="mt-5 mb-6 rounded-xl border border-red-300/20 bg-red-400/10 p-4 text-sm leading-6 text-red-100">
              {error}
            </div>
          )}
          {message && (
            <div role="status" className="mt-5 mb-6 rounded-xl border border-emerald-300/20 bg-emerald-400/10 p-4 text-sm leading-6 text-emerald-100">
              {message}
            </div>
          )}

          {!verificationEmail && !verified && (
            <>
          <button
            onClick={handleGoogleLogin}
            type="button"
            className="mt-7 mb-6 flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-3 font-medium text-white transition-colors hover:bg-white/[0.08]"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
              <path d="M12.0003 4.75C13.7703 4.75 15.3553 5.36 16.6053 6.54998L20.0303 3.125C17.9502 1.19 15.2353 0 12.0003 0C7.31028 0 3.25527 2.69 1.28027 6.60998L5.27028 9.70498C6.21525 6.86 8.87028 4.75 12.0003 4.75Z" fill="#EA4335" />
              <path d="M23.49 12.275C23.49 11.49 23.415 10.73 23.3 10H12V14.51H18.47C18.18 15.99 17.34 17.25 16.08 18.1L19.945 21.1C22.2 19.01 23.49 15.92 23.49 12.275Z" fill="#4285F4" />
              <path d="M5.26498 14.2949C5.02498 13.5699 4.88501 12.7999 4.88501 11.9999C4.88501 11.1999 5.01998 10.4299 5.26498 9.7049L1.275 6.60986C0.46 8.22986 0 10.0599 0 11.9999C0 13.9399 0.46 15.7699 1.28 17.3899L5.26498 14.2949Z" fill="#FBBC05" />
              <path d="M12.0004 24.0001C15.2404 24.0001 17.9654 22.935 19.9454 21.095L16.0804 18.095C15.0054 18.82 13.6204 19.245 12.0004 19.245C8.8704 19.245 6.21537 17.135 5.26537 14.29L1.27539 17.385C3.25539 21.31 7.3104 24.0001 12.0004 24.0001Z" fill="#34A853" />
            </svg>
            Continue with Google
          </button>

          <div className="relative mb-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-white/10"></div>
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-[#08111f] px-2 text-slate-500">Or continue with</span>
            </div>
          </div>

          <form aria-busy={loading} action={async (formData) => {
            setLoading(true);
            setError("");
            setMessage("");
            const email = String(formData.get("email") ?? "").trim().toLowerCase();
            try {
              const res = await signup(formData);
              if (res.error) setError(res.error);
              if (res.verificationRequired) setVerificationEmail(email);
              if (res.message) setMessage(res.message);
            } catch {
              setError("Unable to create your account. Please try again.");
            } finally {
              setLoading(false);
            }
          }} className="space-y-4">
            <div>
              <label htmlFor="register-name" className="mb-2 block text-sm font-medium text-slate-300">Full name</label>
              <input
                id="register-name"
                name="name"
                type="text"
                required
                autoComplete="name"
                className="w-full rounded-xl border border-white/10 bg-[#0b1524] px-4 py-3 text-sm text-white transition-colors placeholder:text-slate-500 focus:border-[#79d8e3] focus:outline-none focus:ring-2 focus:ring-[#79d8e3]/20"
                placeholder="Full name"
              />
            </div>
            <div>
              <label htmlFor="register-email" className="mb-2 block text-sm font-medium text-slate-300">Email address</label>
              <input
                id="register-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                className="w-full rounded-xl border border-white/10 bg-[#0b1524] px-4 py-3 text-sm text-white transition-colors placeholder:text-slate-500 focus:border-[#79d8e3] focus:outline-none focus:ring-2 focus:ring-[#79d8e3]/20"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label htmlFor="register-password" className="mb-2 block text-sm font-medium text-slate-300">Password</label>
              <input
                id="register-password"
                name="password"
                type="password"
                required
                autoComplete="new-password"
                className="w-full rounded-xl border border-white/10 bg-[#0b1524] px-4 py-3 text-sm text-white transition-colors placeholder:text-slate-500 focus:border-[#79d8e3] focus:outline-none focus:ring-2 focus:ring-[#79d8e3]/20"
                placeholder="Create password"
              />
            </div>
            <div>
              <label htmlFor="register-confirm-password" className="mb-2 block text-sm font-medium text-slate-300">Confirm password</label>
              <input
                id="register-confirm-password"
                name="confirmPassword"
                type="password"
                required
                autoComplete="new-password"
                className="w-full rounded-xl border border-white/10 bg-[#0b1524] px-4 py-3 text-sm text-white transition-colors placeholder:text-slate-500 focus:border-[#79d8e3] focus:outline-none focus:ring-2 focus:ring-[#79d8e3]/20"
                placeholder="Confirm password"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-[#4dd4df] px-4 py-3 font-semibold text-[#08111f] transition-all hover:brightness-105 disabled:cursor-wait disabled:opacity-60"
            >
              {loading ? "Creating account..." : "Create Account"}
            </button>
          </form>
            </>
          )}

          {verificationEmail && (
            <section aria-label="Email verification">
              <form onSubmit={handleVerifyEmail} aria-busy={loading} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="register-verification-code" className="mb-2 block text-sm font-medium text-slate-300">Verification code</label>
                  <input
                    id="register-verification-code"
                    name="otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    minLength={4}
                    maxLength={12}
                    pattern="[0-9]{4,12}"
                    disabled={loading}
                    className="w-full rounded-xl border border-white/10 bg-[#0b1524] px-4 py-3 text-sm text-white transition-colors placeholder:text-slate-500 focus:border-[#79d8e3] focus:outline-none focus:ring-2 focus:ring-[#79d8e3]/20"
                    placeholder="Enter your code"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-[#4dd4df] px-4 py-3 font-semibold text-[#08111f] transition-all hover:brightness-105 disabled:cursor-wait disabled:opacity-60"
                >
                  {loading ? "Verifying..." : "Verify Email"}
                </button>
              </form>
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={loading}
                className="mt-4 w-full text-sm font-medium text-[#79d8e3] transition-colors hover:text-white disabled:cursor-wait disabled:opacity-60"
              >
                Resend verification code
              </button>
            </section>
          )}

          {verified && (
            <Link
              href="/login"
              className="mt-6 flex min-h-12 w-full items-center justify-center rounded-xl bg-gradient-to-r from-blue-500 to-[#4dd4df] px-4 py-3 font-semibold text-[#08111f] transition-all hover:brightness-105"
            >
              Continue to sign in
            </Link>
          )}

          {!verified && (
            <p className="text-sm text-slate-400 text-center mt-8">
              Already have an account?{" "}
              <Link href="/login" className="font-semibold text-[#79d8e3] transition-colors hover:text-white">Sign in</Link>
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
