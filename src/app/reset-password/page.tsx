"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { updatePassword } from "@/app/login/actions";
import BrandLogo from "@/components/brand-logo";
import AuthLoading from "@/components/auth/auth-loading";

function ResetPasswordForm() {
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const token = useSearchParams().get("token") ?? "";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#08111f] px-5 py-10 text-white sm:px-8">
      <section className="w-full max-w-md rounded-2xl border border-white/10 bg-[#101c2d] p-6 shadow-[0_20px_55px_rgba(2,8,23,0.3)] sm:p-9">
        <Link href="/" aria-label="CareerForge AI home" className="inline-block">
          <BrandLogo className="h-10 w-40" />
        </Link>
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">Choose a new password</h1>

        {error && <p role="alert" className="mt-5 rounded-xl border border-red-300/20 bg-red-400/10 p-3 text-sm leading-6 text-red-100">{error}</p>}
        {message && <p role="status" className="mt-5 rounded-xl border border-emerald-300/20 bg-emerald-400/10 p-3 text-sm leading-6 text-emerald-100">{message}</p>}

        <form
          className="mt-6 space-y-4"
          action={async (formData) => {
            setLoading(true);
            setError("");
            setMessage("");
            const result = await updatePassword(formData);
            if (result?.error) setError(result.error);
            if (result?.message) setMessage(result.message);
            setLoading(false);
          }}
        >
          <input type="hidden" name="token" value={token} />
          <div>
            <label className="mb-2 block text-sm text-slate-300" htmlFor="password">New password</label>
            <input id="password" name="password" type="password" minLength={8} autoComplete="new-password" required className="w-full rounded-xl border border-white/10 bg-[#0b1524] px-4 py-3 text-sm text-white outline-none focus:border-[#79d8e3] focus:ring-2 focus:ring-[#79d8e3]/20" />
          </div>
          <div>
            <label className="mb-2 block text-sm text-slate-300" htmlFor="confirmPassword">Confirm new password</label>
            <input id="confirmPassword" name="confirmPassword" type="password" minLength={8} autoComplete="new-password" required className="w-full rounded-xl border border-white/10 bg-[#0b1524] px-4 py-3 text-sm text-white outline-none focus:border-[#79d8e3] focus:ring-2 focus:ring-[#79d8e3]/20" />
          </div>
          <button disabled={loading || !token} className="min-h-12 w-full rounded-xl bg-gradient-to-r from-blue-500 to-[#4dd4df] px-4 py-3 font-semibold text-[#08111f] transition hover:brightness-105 disabled:opacity-60">
            {loading ? "Updating password…" : token ? "Update password" : "Invalid or expired reset link"}
          </button>
        </form>
        {message && <Link href="/login" className="mt-5 inline-block text-sm font-medium text-[#79d8e3] hover:text-white">Sign in</Link>}
      </section>
    </main>
  );
}

export default function ResetPasswordPage() {
  return <Suspense fallback={<AuthLoading label="Preparing password reset…" />}><ResetPasswordForm /></Suspense>;
}
