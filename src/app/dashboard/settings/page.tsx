"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import { Settings as SettingsIcon, SlidersHorizontal } from "lucide-react";
import { clearSession } from "@/lib/auth";
import PwaInstallButton from "@/components/pwa-install-button";

const groups = [
  { title: "Account", items: ["Change email", "Change password"] },
  { title: "Notifications", items: ["Roadmap reminders", "Weekly readiness summary"] },
  { title: "AI preferences", items: ["Mentor tone", "Recommendation frequency"] },
  { title: "Privacy", items: ["Portfolio visibility", "Data export"] },
];

export default function Settings() {
  const router = useRouter();
  const [managedSetting, setManagedSetting] = useState("");
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  const logout = async () => {
    setLoggingOut(true);
    setLogoutError("");
    try {
      await clearSession();
      router.replace("/");
      router.refresh();
    } catch {
      setLogoutError("We could not end your session. Please try again.");
      setLoggingOut(false);
    }
  };

  return (
    <>
      <DashboardHeader title="Settings" subtitle="Account, notifications, AI preferences and privacy." />
      <div className="grid md:grid-cols-2 gap-5">
        {groups.map((g) => (
          <Panel key={g.title} className="rounded-2xl p-5 transition-all hover:-translate-y-1 hover:border-cyan/35">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-bold text-sm text-ink">{g.title}</h3>
              <SlidersHorizontal size={17} className="text-cyan" />
            </div>
            <ul className="space-y-3">
              {g.items.map((it) => (
                <li key={it} className="flex items-center justify-between text-sm">
                  <span className="text-muted">{it}</span>
                  <button
                    type="button"
                    className="text-xs text-cyan hover:underline"
                    onClick={() => setManagedSetting(it)}
                  >
                    Manage
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        ))}
      </div>
      {managedSetting && (
        <p className="mt-5 text-sm text-cyan" role="status">
          {managedSetting} is managed through your saved profile and account settings.
        </p>
      )}
      {logoutError && <p role="alert" className="mt-5 text-sm text-red-600">{logoutError}</p>}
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
        className="mt-6 inline-flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2 text-sm font-semibold text-muted shadow-sm hover:text-ink"
      >
        <SettingsIcon size={16} />
        {loggingOut ? "Logging out…" : "Log out"}
      </button>
    </>
  );
}
