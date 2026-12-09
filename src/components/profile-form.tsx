"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/button";
import { getSession } from "@/lib/auth";

type ProfileFormValues = {
  phone: string;
  location: string;
  college: string;
  degree: string;
  branch: string;
  year: string;
  cgpa: string;
  skills: string;
  targetRole: string;
  targetCareerId: string;
  interests: string;
  preferredDomain: string;
  preferredJobType: string;
  programmingLanguages: string;
  frameworks: string;
  databases: string;
  tools: string;
  certifications: string;
  projects: string;
  experience: string;
  github: string;
  linkedin: string;
  portfolio: string;
};

const emptyProfile: ProfileFormValues = {
  phone: "",
  location: "",
  college: "",
  degree: "",
  branch: "",
  year: "",
  cgpa: "",
  skills: "",
  targetRole: "",
  targetCareerId: "",
  interests: "",
  preferredDomain: "",
  preferredJobType: "",
  programmingLanguages: "",
  frameworks: "",
  databases: "",
  tools: "",
  certifications: "",
  projects: "",
  experience: "",
  github: "",
  linkedin: "",
  portfolio: "",
};

const fieldClass =
  "w-full rounded-xl border border-line bg-[#0b1524] px-4 py-3 text-sm text-ink transition-colors placeholder:text-slate-500 focus:border-cyan focus:outline-none focus:ring-2 focus:ring-cyan/20";

export default function ProfileForm({ redirectAfterSave = false }: { redirectAfterSave?: boolean }) {
  const router = useRouter();
  const [form, setForm] = useState(emptyProfile);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [roles, setRoles] = useState<{ id: string; title: string; domain: string }[]>([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [roleError, setRoleError] = useState("");
  const [identity, setIdentity] = useState<{ name: string; email: string } | null>(null);

  const loadRoles = useCallback(async () => {
    setRolesLoading(true);
    setRoleError("");
    try {
      const response = await fetch("/api/career/roles", { cache: "no-store" });
      const data = await response.json() as { roles?: { id: string; title: string; domain: string }[]; error?: string };
      if (!response.ok || !Array.isArray(data.roles)) throw new Error(data.error ?? "Career roles could not be loaded.");
      if (!data.roles.length) throw new Error("No career roles are available. Please try again later.");
      setRoles(data.roles);
    } catch (loadError) {
      setRoleError(loadError instanceof Error ? loadError.message : "Career roles could not be loaded.");
      setRoles([]);
    } finally {
      setRolesLoading(false);
    }
  }, []);

  useEffect(() => {
    getSession()
      .then((session) => setIdentity(session ? { name: session.name, email: session.email } : null))
      .catch(() => {
        setError("Account details are temporarily unavailable. You can retry by refreshing this page.");
      });
    fetch("/api/profile", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          router.replace("/login");
          return;
        }
        if (!response.ok) throw new Error("Unable to load your profile.");
        const data = (await response.json()) as { profile: ProfileFormValues };
        setForm({ ...emptyProfile, ...data.profile });
        setProfileLoaded(true);
      })
      .catch((loadError: Error) => setError(loadError.message))
      .finally(() => setLoading(false));
    void Promise.resolve().then(loadRoles);
  }, [loadRoles, router]);

  const selectedRoleId = form.targetCareerId || roles.find((role) => role.title.trim().toLocaleLowerCase("en-US") === form.targetRole.trim().toLocaleLowerCase("en-US"))?.id || "";

  const updateField = <K extends keyof ProfileFormValues>(key: K, value: ProfileFormValues[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setSaved(false);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!profileLoaded) {
      setError("Your saved profile has not loaded. Reload it before saving to protect existing information.");
      return;
    }
    setError("");
    setSaved(false);
    setSaving(true);

    try {
      const response = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Unable to save your profile.");
        return;
      }
      setSaved(true);
      if (redirectAfterSave) router.push("/dashboard");
      else router.refresh();
    } catch {
      setError("Unable to save your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-sm text-muted">Loading your profile...</p>;

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error ? <p role="alert" className="rounded-xl border border-rose-300/20 bg-rose-400/10 px-4 py-3 text-sm leading-6 text-rose-100">{error}</p> : null}
      {saved ? <p role="status" className="rounded-xl border border-emerald-300/20 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-100">Profile saved to your account.</p> : null}
      <h2 className="border-b border-line pb-2 text-sm font-semibold text-white">Personal information</h2>
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="FULL NAME" value={identity?.name ?? ""} onChange={() => undefined} placeholder="Your account name" disabled />
        <Field label="EMAIL" value={identity?.email ?? ""} onChange={() => undefined} placeholder="Your account email" disabled />
        <Field label="PHONE" value={form.phone} onChange={(value) => updateField("phone", value)} placeholder="+91 9876543210" />
        <Field label="LOCATION" value={form.location} onChange={(value) => updateField("location", value)} placeholder="City, Country" />
        <Field label="COLLEGE" value={form.college} onChange={(value) => updateField("college", value)} placeholder="Enter your college" />
        <Field label="DEGREE" value={form.degree} onChange={(value) => updateField("degree", value)} placeholder="Enter your degree" />
        <Field label="BRANCH / DEPARTMENT" value={form.branch} onChange={(value) => updateField("branch", value)} placeholder="Computer Science" />
        <Field label="GRADUATION YEAR" value={form.year} onChange={(value) => updateField("year", value)} placeholder="e.g. 2027" />
        <Field label="CGPA" value={form.cgpa} onChange={(value) => updateField("cgpa", value)} placeholder="0 to 10" />
      </div>
      <h2 className="border-b border-line pb-2 text-sm font-semibold text-white">Career information</h2>
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <label htmlFor="profile-target-role" className="mb-2 block text-sm font-medium text-slate-300">Target job role</label>
          <select id="profile-target-role" value={selectedRoleId} disabled={rolesLoading || !roles.length} onChange={(event) => {
            const role = roles.find((item) => item.id === event.target.value);
            setForm((current) => ({ ...current, targetCareerId: event.target.value, targetRole: role?.title ?? "" }));
            setSaved(false);
          }} className={fieldClass}>
            <option value="">{rolesLoading ? "Loading career roles..." : roles.length ? "Select a target role" : "Career roles unavailable"}</option>
            {roles.map((role) => <option key={role.id} value={role.id}>{role.title} · {role.domain}</option>)}
          </select>
          {roleError ? <div className="mt-2 flex items-center justify-between gap-3 text-sm text-rose-200"><span role="alert">{roleError}</span><button type="button" onClick={() => void loadRoles()} disabled={rolesLoading} className="shrink-0 underline underline-offset-2 disabled:opacity-60">Retry</button></div> : null}
        </div>
        <Field label="PREFERRED DOMAIN" value={form.preferredDomain} onChange={(value) => updateField("preferredDomain", value)} placeholder="Data, Software, Cloud..." />
        <Field label="PREFERRED JOB TYPE" value={form.preferredJobType} onChange={(value) => updateField("preferredJobType", value)} placeholder="Full-time, Internship..." />
      </div>
      <Field label="SKILLS" value={form.skills} onChange={(value) => updateField("skills", value)} placeholder="JavaScript, SQL, Python" />
      <h2 className="border-b border-line pb-2 text-sm font-semibold text-white">Technical skills</h2>
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="PROGRAMMING LANGUAGES" value={form.programmingLanguages} onChange={(value) => updateField("programmingLanguages", value)} placeholder="Python, JavaScript" />
        <Field label="FRAMEWORKS" value={form.frameworks} onChange={(value) => updateField("frameworks", value)} placeholder="React, Next.js" />
        <Field label="DATABASES" value={form.databases} onChange={(value) => updateField("databases", value)} placeholder="PostgreSQL, MongoDB" />
        <Field label="TOOLS & TECHNOLOGIES" value={form.tools} onChange={(value) => updateField("tools", value)} placeholder="Docker, Git, AWS" />
      </div>
      <h2 className="border-b border-line pb-2 text-sm font-semibold text-white">Professional information</h2>
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="CERTIFICATIONS" value={form.certifications} onChange={(value) => updateField("certifications", value)} placeholder="Certification names" />
        <Field label="INTERNSHIP / EXPERIENCE" value={form.experience} onChange={(value) => updateField("experience", value)} placeholder="Role, company, duration" />
        <Field label="GITHUB" value={form.github} onChange={(value) => updateField("github", value)} placeholder="https://github.com/..." />
        <Field label="LINKEDIN" value={form.linkedin} onChange={(value) => updateField("linkedin", value)} placeholder="https://linkedin.com/in/..." />
        <Field label="PORTFOLIO" value={form.portfolio} onChange={(value) => updateField("portfolio", value)} placeholder="https://..." />
      </div>
      <Field label="PROJECTS" value={form.projects} onChange={(value) => updateField("projects", value)} placeholder="Project names and short descriptions" />
      <div>
        <label htmlFor="profile-interests" className="mb-2 block text-sm font-medium text-slate-300">Career interests</label>
        <textarea id="profile-interests" value={form.interests} onChange={(event) => updateField("interests", event.target.value)} rows={4} className={`${fieldClass} resize-none`} placeholder="Describe your career interests" />
      </div>
      <Button type="submit" className="justify-center" icon={false} disabled={saving || !profileLoaded}>
        {saving ? "Saving..." : "Save profile"}
      </Button>
    </form>
  );
}

function Field({ label, value, onChange, placeholder, disabled = false }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; disabled?: boolean }) {
  const id = `profile-field-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-slate-300">{label.toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())}</label>
      <input id={id} value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} className={`${fieldClass} disabled:cursor-not-allowed disabled:opacity-60`} placeholder={placeholder} />
    </div>
  );
}
