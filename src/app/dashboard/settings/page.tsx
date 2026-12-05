"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import { Settings as SettingsIcon, SlidersHorizontal } from "lucide-react";
import { authClient, clearSession, getSession } from "@/lib/auth";
import PwaInstallButton from "@/components/pwa-install-button";

type Preferences = { mentorTone: string; recommendationFrequency: string; portfolioVisibility: string };
const initialPreferences: Preferences = { mentorTone: "SUPPORTIVE", recommendationFrequency: "WEEKLY", portfolioVisibility: "PRIVATE" };
const fieldClass = "mt-1 w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400";

export default function Settings() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [preferences, setPreferences] = useState(initialPreferences);
  const [loading, setLoading] = useState(true);
  const [preferencesWritable, setPreferencesWritable] = useState(true);
  const [settingsNotice, setSettingsNotice] = useState("");
  const [working, setWorking] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      getSession(),
      fetch("/api/profile/preferences", { credentials: "include", cache: "no-store" }),
    ]).then(async ([session, response]) => {
      const data = await response.json().catch(() => ({})) as { error?: string; settings?: Preferences; writable?: boolean };
      if (!response.ok) throw new Error(data.error ?? "Could not load your saved settings.");
      if (!active) return;
      setEmail(session?.email ?? "");
      setPreferences({ ...initialPreferences, ...data.settings });
      setPreferencesWritable(data.writable !== false);
      setSettingsNotice(data.writable === false
        ? "Saved preferences are temporarily unavailable because the account database needs a schema update. Defaults are shown, and changes are disabled until it is updated."
        : "");
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Could not load your settings.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const submitEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(""); setMessage(""); setWorking("email");
    const form = new FormData(event.currentTarget);
    const newEmail = String(form.get("newEmail") ?? "").trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(newEmail)) { setError("Enter a valid email address."); setWorking(""); return; }
    if (newEmail === email.toLowerCase()) { setError("Enter an email address different from your current one."); setWorking(""); return; }
    try {
      const { error: authError } = await authClient.changeEmail({ newEmail, callbackURL: "/dashboard/settings" });
      if (authError) throw authError;
      setMessage("Email change requested. Follow the verification link sent by your sign-in provider; your account email updates after confirmation.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Email change could not be requested."); }
    finally { setWorking(""); }
  };

  const submitPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(""); setMessage(""); setWorking("password");
    const form = new FormData(event.currentTarget);
    const currentPassword = String(form.get("currentPassword") ?? "");
    const newPassword = String(form.get("newPassword") ?? "");
    const confirmation = String(form.get("confirmPassword") ?? "");
    if (newPassword.length < 8) { setError("New password must contain at least 8 characters."); setWorking(""); return; }
    if (newPassword !== confirmation) { setError("New password and confirmation do not match."); setWorking(""); return; }
    try {
      const { error: authError } = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true });
      if (authError) throw authError;
      (event.currentTarget as HTMLFormElement).reset();
      setMessage("Password changed. Other active sessions were signed out.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Password could not be changed."); }
    finally { setWorking(""); }
  };

  const savePreference = async (key: keyof Preferences, value: string) => {
    setError(""); setMessage(""); setWorking(key);
    try {
      const response = await fetch("/api/profile", { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [key]: value }) });
      const data = await response.json() as { error?: string; settings?: Preferences };
      if (!response.ok) throw new Error(data.error ?? "Preference could not be saved.");
      setPreferences((current) => ({ ...current, ...data.settings }));
      setMessage("Preference saved.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Preference could not be saved."); }
    finally { setWorking(""); }
  };

  const exportData = async () => {
    setError(""); setMessage(""); setWorking("export");
    try {
      const response = await fetch("/api/profile?format=export", { credentials: "include", cache: "no-store" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(data.error ?? "Your data export could not be prepared.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a"); link.href = url; link.download = "careerforge-data-export.json";
      document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
      setMessage("Your CareerForge data export has been downloaded.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Your data export could not be prepared."); }
    finally { setWorking(""); }
  };

  const logout = async () => {
    setLoggingOut(true); setError("");
    try { await clearSession(); router.replace("/"); router.refresh(); }
    catch { setError("We could not end your session. Please try again."); setLoggingOut(false); }
  };

  return <>
    <DashboardHeader title="Settings" subtitle="Manage your account, mentoring preferences and privacy." />
    {loading ? <Panel className="rounded-2xl p-5 text-sm text-slate-300"><span role="status">Loading saved settings…</span></Panel> : <div className="grid gap-5 lg:grid-cols-2">
      <Panel className="rounded-2xl p-5">
        <div className="mb-4 flex items-center gap-2"><SlidersHorizontal size={17} className="text-cyan" /><h2 className="font-bold text-ink">Account</h2></div>
        <p className="mb-4 text-sm text-slate-400">Signed in as <span className="text-slate-200">{email || "your account"}</span>. Email and password are managed by Neon Auth.</p>
        <form onSubmit={submitEmail} className="space-y-3 border-t border-white/10 pt-4">
          <label className="block text-sm text-slate-300">New email<input name="newEmail" type="email" required autoComplete="email" className={fieldClass} /></label>
          <button disabled={Boolean(working)} className="rounded-lg bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">{working === "email" ? "Requesting…" : "Request email change"}</button>
        </form>
        <form onSubmit={submitPassword} className="mt-5 space-y-3 border-t border-white/10 pt-4">
          <label className="block text-sm text-slate-300">Current password<input name="currentPassword" type="password" required autoComplete="current-password" className={fieldClass} /></label>
          <label className="block text-sm text-slate-300">New password<input name="newPassword" type="password" required minLength={8} autoComplete="new-password" className={fieldClass} /></label>
          <label className="block text-sm text-slate-300">Confirm new password<input name="confirmPassword" type="password" required minLength={8} autoComplete="new-password" className={fieldClass} /></label>
          <button disabled={Boolean(working)} className="rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-slate-100 disabled:opacity-50">{working === "password" ? "Updating…" : "Change password"}</button>
        </form>
      </Panel>
      <Panel className="rounded-2xl p-5">
        <div className="mb-4 flex items-center gap-2"><SlidersHorizontal size={17} className="text-cyan" /><h2 className="font-bold text-ink">AI preferences</h2></div>
        <Preference label="Mentor tone" value={preferences.mentorTone} disabled={Boolean(working) || !preferencesWritable} onChange={(value) => void savePreference("mentorTone", value)} options={[["SUPPORTIVE", "Supportive"], ["DIRECT", "Direct"], ["DETAILED", "Detailed"]]} />
        <Preference label="Recommendation refresh preference" value={preferences.recommendationFrequency} disabled={Boolean(working) || !preferencesWritable} onChange={(value) => void savePreference("recommendationFrequency", value)} options={[["DAILY", "Daily"], ["WEEKLY", "Weekly"], ["MONTHLY", "Monthly"]]} />
        {settingsNotice && <p className="mb-3 text-sm text-amber-200" role="status">{settingsNotice}</p>}
        <p className="mt-2 text-xs text-slate-400">Saved as your preference. Automatic scheduled refresh is not currently available.</p>
      </Panel>
      <Panel className="rounded-2xl p-5">
        <div className="mb-4 flex items-center gap-2"><SlidersHorizontal size={17} className="text-cyan" /><h2 className="font-bold text-ink">Privacy & data</h2></div>
        <Preference label="Portfolio visibility preference" value={preferences.portfolioVisibility} disabled={Boolean(working) || !preferencesWritable} onChange={(value) => void savePreference("portfolioVisibility", value)} options={[["PRIVATE", "Private"], ["PUBLIC", "Public"]]} />
        <p className="mt-2 text-xs text-slate-400">This preference is saved to your profile. CareerForge does not currently provide a public portfolio page.</p>
        <button type="button" onClick={() => void exportData()} disabled={Boolean(working)} className="mt-5 rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-slate-100 disabled:opacity-50">{working === "export" ? "Preparing export…" : "Download my data"}</button>
      </Panel>
    </div>}
    {message && <p className="mt-4 text-sm text-emerald-300" role="status">{message}</p>}
    {error && <p className="mt-4 text-sm text-red-300" role="alert">{error}</p>}
    <Panel className="mt-6 rounded-2xl p-5"><div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-sm font-bold text-white">Install CareerForge AI</h3><p className="mt-1 text-sm text-slate-400">Add the app to your device for quicker access to your preparation workspace.</p></div><PwaInstallButton className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#4dd4df]/25 bg-[#4dd4df]/10 px-4 text-sm font-semibold text-[#79d8e3] transition-colors hover:bg-[#4dd4df]/15" /></div></Panel>
    <button type="button" onClick={logout} disabled={loggingOut} className="mt-6 inline-flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2 text-sm font-semibold text-muted shadow-sm hover:text-ink"><SettingsIcon size={16} />{loggingOut ? "Logging out…" : "Log out"}</button>
  </>;
}

function Preference({ label, value, options, disabled, onChange }: { label: string; value: string; options: [string, string][]; disabled: boolean; onChange: (value: string) => void }) {
  return <label className="mb-4 block text-sm text-slate-300">{label}<select value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} className={fieldClass}>{options.map(([option, text]) => <option key={option} value={option}>{text}</option>)}</select></label>;
}
