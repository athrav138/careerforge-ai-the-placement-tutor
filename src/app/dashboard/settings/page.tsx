"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import { Settings as SettingsIcon, SlidersHorizontal, User, ShieldCheck, Download } from "lucide-react";
import { authClient, clearSession, getSession, type UserSession } from "@/lib/auth";
import PwaInstallButton from "@/components/pwa-install-button";

type Preferences = { mentorTone: string; recommendationFrequency: string; portfolioVisibility: string };
type PreferencesResponse = {
  success?: boolean;
  preferences?: Preferences;
  writable?: boolean;
  schedulingAvailable?: boolean;
  notice?: string;
  error?: string;
};

const fieldClass =
  "mt-1 w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400";
const primaryButton =
  "rounded-lg bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 transition-opacity hover:opacity-90 disabled:opacity-50";
const secondaryButton =
  "rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-slate-100 transition-colors hover:bg-white/5 disabled:opacity-50";

function authErrorMessage(error: unknown, fallback: string) {
  if (error && typeof error === "object") {
    const e = error as { message?: string; status?: number; statusText?: string };
    if (e.status === 429) return "Too many attempts. Please wait a moment and try again.";
    if (e.message) return e.message;
  }
  return fallback;
}

export default function Settings() {
  const router = useRouter();
  const [session, setSession] = useState<UserSession | null>(null);
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [preferencesWritable, setPreferencesWritable] = useState(false);
  const [schedulingAvailable, setSchedulingAvailable] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [working, setWorking] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      getSession(),
      fetch("/api/settings/preferences", { credentials: "include", cache: "no-store" }),
    ])
      .then(async ([user, response]) => {
        const data = (await response.json().catch(() => ({}))) as PreferencesResponse;
        if (!response.ok) throw new Error(data.error ?? "Could not load your saved settings.");
        if (!active) return;
        setSession(user);
        setPreferences(data.preferences ?? null);
        setPreferencesWritable(data.writable === true && Boolean(data.preferences));
        setSchedulingAvailable(data.schedulingAvailable === true);
        setSettingsNotice(data.notice ?? "");
      })
      .catch((cause: unknown) => {
        if (active) setLoadError(cause instanceof Error ? cause.message : "Could not load your settings.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const submitEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMessage("");
    setWorking("email");
    const form = event.currentTarget;
    const newEmail = String(new FormData(form).get("newEmail") ?? "").trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(newEmail)) {
      setError("Enter a valid email address.");
      setWorking("");
      return;
    }
    if (session?.email && newEmail === session.email.toLowerCase()) {
      setError("Enter an email address different from your current one.");
      setWorking("");
      return;
    }
    try {
      const { error: authError } = await authClient.changeEmail({
        newEmail,
        callbackURL: "/dashboard/settings",
      });
      if (authError) throw authError;
      form.reset();
      setMessage(
        "Email change requested. A verification link was sent to the new address — your account email updates only after you confirm it there.",
      );
    } catch (cause) {
      setError(authErrorMessage(cause, "Email change could not be requested. It may already be in use or the provider rejected it."));
    } finally {
      setWorking("");
    }
  };

  const submitPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMessage("");
    setWorking("password");
    const form = event.currentTarget;
    const currentPassword = String(new FormData(form).get("currentPassword") ?? "");
    const newPassword = String(new FormData(form).get("newPassword") ?? "");
    const confirmation = String(new FormData(form).get("confirmPassword") ?? "");
    if (!currentPassword) {
      setError("Enter your current password.");
      setWorking("");
      return;
    }
    if (newPassword.length < 8) {
      setError("New password must contain at least 8 characters.");
      setWorking("");
      return;
    }
    if (newPassword !== confirmation) {
      setError("New password and confirmation do not match.");
      setWorking("");
      return;
    }
    try {
      const { error: authError } = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });
      if (authError) throw authError;
      form.reset();
      setMessage("Password changed. Other active sessions were signed out.");
    } catch (cause) {
      setError(authErrorMessage(cause, "Password could not be changed. Check your current password and try again."));
    } finally {
      setWorking("");
    }
  };

  const savePreference = async (key: keyof Preferences, value: string) => {
    if (!preferences) return;
    const previous = preferences[key];
    setError("");
    setMessage("");
    setWorking(key);
    try {
      const response = await fetch("/api/settings/preferences", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: value }),
      });
      const data = (await response.json().catch(() => ({}))) as PreferencesResponse;
      if (!response.ok || !data.preferences) {
        throw new Error(
          response.status === 503
            ? "Preferences cannot be saved until the database schema update is applied."
            : (data.error ?? "Preference could not be saved."),
        );
      }
      setPreferences(data.preferences);
      setMessage("Preference saved.");
    } catch (cause) {
      setPreferences((current) => (current ? { ...current, [key]: previous } : current));
      setError(cause instanceof Error ? cause.message : "Preference could not be saved.");
    } finally {
      setWorking("");
    }
  };

  const exportData = async () => {
    setError("");
    setMessage("");
    setWorking("export");
    try {
      const response = await fetch("/api/settings/export", { credentials: "include", cache: "no-store" });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "Your data export could not be prepared.");
      }
      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const match = /filename="?([^";]+)"?/.exec(disposition);
      const filename = match?.[1] ?? "CareerForge_Personal_Data_Export.pdf";
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setMessage("Your CareerForge data export has been downloaded as a PDF.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your data export could not be prepared.");
    } finally {
      setWorking("");
    }
  };

  const logout = async () => {
    setLoggingOut(true);
    setError("");
    try {
      await clearSession();
      router.replace("/");
      router.refresh();
    } catch {
      setError("We could not end your session. Please try again.");
      setLoggingOut(false);
    }
  };

  const memberSince = session?.createdAt ? new Date(session.createdAt) : null;

  return (
    <>
      <DashboardHeader title="Settings" subtitle="Manage your account, mentoring preferences and privacy." />
      {loading ? (
        <Panel className="rounded-2xl p-5 text-sm text-slate-300">
          <span role="status">Loading saved settings…</span>
        </Panel>
      ) : loadError ? (
        <Panel className="rounded-2xl p-5">
          <p className="text-sm text-red-300" role="alert">{loadError}</p>
        </Panel>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel className="rounded-2xl p-5">
            <div className="mb-4 flex items-center gap-2">
              <User size={17} className="text-cyan" />
              <h2 className="font-bold text-ink">Account</h2>
            </div>
            <dl className="mb-4 space-y-1.5 rounded-xl bg-slate-950/50 p-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-400">Email</dt>
                <dd className="truncate text-slate-200">{session?.email ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-400">Email status</dt>
                <dd className="text-slate-200">
                  {session?.emailVerified == null ? "Unknown" : session.emailVerified ? "Verified" : "Unverified"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-400">Member since</dt>
                <dd className="text-slate-200">
                  {memberSince && !Number.isNaN(memberSince.getTime())
                    ? memberSince.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
                    : "—"}
                </dd>
              </div>
            </dl>
            <p className="mb-4 text-xs text-slate-400">
              Email and password are managed by Neon Auth. A pending email change completes only after the
              verification link sent to the new address is confirmed.
            </p>
            <form onSubmit={submitEmail} className="space-y-3 border-t border-white/10 pt-4">
              <label className="block text-sm text-slate-300">
                New email
                <input
                  name="newEmail"
                  type="email"
                  required
                  autoComplete="email"
                  className={fieldClass}
                  disabled={Boolean(working)}
                />
              </label>
              <button type="submit" disabled={Boolean(working)} className={primaryButton}>
                {working === "email" ? "Requesting…" : "Request email change"}
              </button>
            </form>
            <form onSubmit={submitPassword} className="mt-5 space-y-3 border-t border-white/10 pt-4">
              <label className="block text-sm text-slate-300">
                Current password
                <input
                  name="currentPassword"
                  type="password"
                  required
                  autoComplete="current-password"
                  className={fieldClass}
                  disabled={Boolean(working)}
                />
              </label>
              <label className="block text-sm text-slate-300">
                New password
                <input
                  name="newPassword"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className={fieldClass}
                  disabled={Boolean(working)}
                />
              </label>
              <label className="block text-sm text-slate-300">
                Confirm new password
                <input
                  name="confirmPassword"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className={fieldClass}
                  disabled={Boolean(working)}
                />
              </label>
              <button type="submit" disabled={Boolean(working)} className={secondaryButton}>
                {working === "password" ? "Updating…" : "Change password"}
              </button>
            </form>
          </Panel>

          <Panel className="rounded-2xl p-5">
            <div className="mb-4 flex items-center gap-2">
              <SlidersHorizontal size={17} className="text-cyan" />
              <h2 className="font-bold text-ink">AI preferences</h2>
            </div>
            {preferences ? (
              <>
                <Preference
                  label="Mentor tone"
                  description="Controls how the AI mentor explains and gives feedback."
                  value={preferences.mentorTone}
                  disabled={Boolean(working) || !preferencesWritable}
                  saving={working === "mentorTone"}
                  onChange={(value) => void savePreference("mentorTone", value)}
                  options={[
                    ["SUPPORTIVE", "Supportive — encouraging explanations and guided learning"],
                    ["DIRECT", "Direct — concise, practical answers with clear actions"],
                    ["DETAILED", "Detailed — in-depth reasoning, examples and steps"],
                  ]}
                />
                <Preference
                  label="Recommendation refresh preference"
                  description="How often you would like career recommendations refreshed."
                  value={preferences.recommendationFrequency}
                  disabled={Boolean(working) || !preferencesWritable}
                  saving={working === "recommendationFrequency"}
                  onChange={(value) => void savePreference("recommendationFrequency", value)}
                  options={[
                    ["DAILY", "Daily"],
                    ["WEEKLY", "Weekly"],
                    ["MONTHLY", "Monthly"],
                  ]}
                />
                {settingsNotice && (
                  <p className="mb-3 text-sm text-amber-200" role="status">
                    {settingsNotice}
                  </p>
                )}
                <p className="mt-2 text-xs text-slate-400">
                  {schedulingAvailable
                    ? "Your refresh preference is applied by the scheduled recommendation service."
                    : "Saved as your preference. Automatic scheduled refresh is not currently available — your selection is stored and will apply once scheduling is enabled."}
                </p>
              </>
            ) : (
              <p className="text-sm text-slate-400">Preferences could not be loaded.</p>
            )}
          </Panel>

          <Panel className="rounded-2xl p-5">
            <div className="mb-4 flex items-center gap-2">
              <ShieldCheck size={17} className="text-cyan" />
              <h2 className="font-bold text-ink">Privacy & data</h2>
            </div>
            {preferences ? (
              <>
                <Preference
                  label="Portfolio visibility preference"
                  description="Controls your saved visibility preference only."
                  value={preferences.portfolioVisibility}
                  disabled={Boolean(working) || !preferencesWritable}
                  saving={working === "portfolioVisibility"}
                  onChange={(value) => void savePreference("portfolioVisibility", value)}
                  options={[
                    ["PRIVATE", "Private"],
                    ["PUBLIC", "Public"],
                  ]}
                />
                <p className="mt-2 text-xs text-slate-400">
                  Portfolio visibility controls your saved preference. Public portfolio publishing is not
                  currently available, and no student data is exposed publicly.
                </p>
              </>
            ) : (
              <p className="text-sm text-slate-400">Preferences could not be loaded.</p>
            )}
            <button
              type="button"
              onClick={() => void exportData()}
              disabled={Boolean(working)}
              className={`${secondaryButton} mt-5 inline-flex items-center gap-2`}
            >
              <Download size={15} aria-hidden="true" />
              {working === "export" ? "Preparing export…" : "Download my data"}
            </button>
            <p className="mt-2 text-xs text-slate-400">
              Generates a PDF report of the data stored in your account. It never includes passwords,
              tokens, or other users&apos; data.
            </p>
          </Panel>
        </div>
      )}
      {message && (
        <p className="mt-4 text-sm text-emerald-300" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="mt-4 text-sm text-red-300" role="alert">
          {error}
        </p>
      )}
      <Panel className="mt-6 rounded-2xl p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">Install CareerForge AI</h3>
            <p className="mt-1 text-sm text-slate-400">
              Add the app to your device for quicker access to your preparation workspace.
            </p>
          </div>
          <PwaInstallButton className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#4dd4df]/25 bg-[#4dd4df]/10 px-4 text-sm font-semibold text-[#79d8e3] transition-colors hover:bg-[#4dd4df]/15" />
        </div>
      </Panel>
      <button
        type="button"
        onClick={logout}
        disabled={loggingOut}
        className="mt-6 inline-flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2 text-sm font-semibold text-muted shadow-sm hover:text-ink disabled:opacity-50"
      >
        <SettingsIcon size={16} />
        {loggingOut ? "Logging out…" : "Log out"}
      </button>
    </>
  );
}

function Preference({
  label,
  description,
  value,
  options,
  disabled,
  saving,
  onChange,
}: {
  label: string;
  description?: string;
  value: string;
  options: [string, string][];
  disabled: boolean;
  saving?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="mb-4 block text-sm text-slate-300">
      <span className="flex items-center justify-between gap-2">
        {label}
        {saving && <span className="text-xs text-cyan">Saving…</span>}
      </span>
      {description && <span className="mt-0.5 block text-xs text-slate-500">{description}</span>}
      <select
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className={fieldClass}
        aria-label={label}
      >
        {options.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
