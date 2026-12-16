import type { Metadata } from "next";
import Link from "next/link";
import SiteFooter from "@/components/site-footer";
import SiteNav from "@/components/site-nav";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "Privacy policy draft for CareerForge AI, covering account, profile, resume, AI, LinkedIn, GitHub, analytics, storage, and privacy requests.",
};

const contents = [
  ["introduction", "Introduction and scope"],
  ["information-collected", "Information we collect"],
  ["accounts", "Accounts and authentication"],
  ["student-profile", "Student profile information"],
  ["resumes", "Resume uploads and analysis"],
  ["ai-processing", "AI processing"],
  ["linkedin", "LinkedIn information"],
  ["github", "GitHub information"],
  ["analytics", "Career recommendations and analytics"],
  ["cookies", "Cookies and session technologies"],
  ["storage", "Data storage and infrastructure"],
  ["sharing", "Data sharing"],
  ["security", "Data security"],
  ["retention", "Data retention"],
  ["rights", "Your choices and privacy requests"],
  ["disconnecting", "Disconnecting integrations"],
  ["children", "Children and younger users"],
  ["international", "International processing"],
  ["changes", "Changes to this policy"],
  ["contact", "Contact and privacy requests"],
] as const;

const sectionClass =
  "scroll-mt-28 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 print:break-inside-avoid print:border-0 print:p-0 print:shadow-none";
const headingClass = "mb-4 text-xl font-bold tracking-tight text-slate-950 sm:text-2xl";
const paragraphClass = "mt-3 leading-7 text-slate-700";
const listClass = "mt-3 list-disc space-y-2 pl-6 leading-7 text-slate-700";

export default function PrivacyPolicyPage() {
  return (
    <>
      <SiteNav />
      <main id="top" className="min-h-screen bg-slate-50 text-slate-900 print:bg-white">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-16 print:max-w-none print:px-0 print:py-0">
          <header className="mb-8 rounded-3xl bg-[#08111f] px-6 py-9 text-white sm:px-10 sm:py-12 print:mb-6 print:rounded-none print:bg-white print:px-0 print:py-0 print:text-black">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#79d8e3] print:text-slate-600">
              CareerForge AI · Privacy
            </p>
            <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-5xl">
              Privacy Policy
            </h1>
            <p className="mt-4 max-w-3xl leading-7 text-slate-300 print:text-slate-700">
              This draft explains how CareerForge AI handles information when you use its career-preparation features.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-300 print:text-slate-700">
              <span>Last updated: December 13, 2026</span>
              <Link href="/" className="font-semibold text-[#79d8e3] underline underline-offset-4 hover:text-white print:text-slate-900">
                Back to home
              </Link>
            </div>
          </header>

          <aside className="mb-8 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950 print:break-inside-avoid">
            <p className="font-bold">Draft for review — not approved for publication</p>
            <p className="mt-2 text-sm leading-6">
              The operator should obtain legal review and confirm provider regions, retention and backup practices, the minimum-age policy, and the legal entity or operator details before publishing this page or submitting it to LinkedIn.
            </p>
          </aside>

          <div className="grid gap-6 lg:grid-cols-[250px_minmax(0,1fr)] lg:items-start">
            <nav
              aria-label="Privacy policy sections"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-6 print:hidden"
            >
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">On this page</h2>
              <ol className="mt-4 space-y-2.5">
                {contents.map(([id, label], index) => (
                  <li key={id}>
                    <a
                      href={`#${id}`}
                      className="text-sm leading-5 text-slate-600 underline decoration-slate-300 underline-offset-2 hover:text-slate-950"
                    >
                      {index + 1}. {label}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>

            <article className="space-y-5 print:space-y-6">
              <section id="introduction" className={sectionClass}>
                <h2 className={headingClass}>1. Introduction and scope</h2>
                <p className={paragraphClass}>
                  CareerForge AI provides career-preparation tools for students and job seekers, including profile guidance, resume analysis, practice activities, recommendations, and progress summaries. This policy describes information handled by the current website and application when you browse, create an account, or use those features.
                </p>
                <p className={paragraphClass}>
                  The current application and its providers may change. This policy is a draft based on the repository implementation reviewed on the date above. It is not a promise that every feature, deletion, or retention process is automated.
                </p>
              </section>

              <section id="information-collected" className={sectionClass}>
                <h2 className={headingClass}>2. Information we collect</h2>
                <p className={paragraphClass}>Depending on the features you use, information can include:</p>
                <ul className={listClass}>
                  <li>Account identifiers such as your name, email address, and authentication identity.</li>
                  <li>Profile and career information you enter, including education, skills, interests, career goals, location, projects, experience, and links.</li>
                  <li>Resumes and related file details, extracted text, and analysis results.</li>
                  <li>Practice questions and responses, interview answers, mentor messages, preferences, and learning activity.</li>
                  <li>LinkedIn information you choose to submit and GitHub information you authorize the application to retrieve.</li>
                  <li>Technical information needed to operate the service, such as session state and service logs.</li>
                </ul>
                <p className={paragraphClass}>
                  Some information is needed for a feature to work; other profile fields and integrations are optional. Do not submit information you do not want processed for the feature you selected.
                </p>
              </section>

              <section id="accounts" className={sectionClass}>
                <h2 className={headingClass}>3. Accounts and authentication</h2>
                <p className={paragraphClass}>
                  The application uses Neon Auth for sign-in and session handling. When you register or sign in, the authentication service processes the account details needed to verify you and maintain your session. CareerForge AI links that identity to an application account and student profile in its database.
                </p>
                <p className={paragraphClass}>
                  Authentication and session data is used to protect account pages and associate saved records with the correct user. Review Neon&apos;s applicable privacy and service terms for its processing of authentication data.
                </p>
              </section>

              <section id="student-profile" className={sectionClass}>
                <h2 className={headingClass}>4. Student profile information</h2>
                <p className={paragraphClass}>
                  If you fill in your profile, the application can store details such as college, degree, branch, graduation year, CGPA, career goals, preferred domains or job types, programming languages, tools, certifications, projects, experience, professional summary, and portfolio or social links. These details help personalize career guidance, practice, recommendations, and progress views.
                </p>
                <p className={paragraphClass}>
                  You control what optional profile information you provide. You can update many profile fields through the application. The application may retain previous activity or derived records separately from a changed profile field.
                </p>
              </section>

              <section id="resumes" className={sectionClass}>
                <h2 className={headingClass}>5. Resume uploads and analysis</h2>
                <p className={paragraphClass}>
                  When you upload a supported PDF or DOCX resume, the application processes the file to extract readable text and create resume-related analysis. It stores resume metadata, extracted text, and analysis records in its database and stores the uploaded file in configured object storage. The application uses an S3-compatible storage client; the specific storage operator and retention settings should be confirmed before publication.
                </p>
                <p className={paragraphClass}>
                  You can delete an individual resume in the resume area. The application removes the database record and attempts to remove the associated stored file. If you need confirmation or assistance with a file deletion, contact us. Resume text may also be used by other features you explicitly invoke; see the AI section below.
                </p>
              </section>

              <section id="ai-processing" className={sectionClass}>
                <h2 className={headingClass}>6. AI processing</h2>
                <p className={paragraphClass}>
                  Some features send the information needed for your request to Google&apos;s Gemini API. Depending on the feature, that may include an interview question and your answer, mentor conversation messages, career or profile context, or portfolio details. The application uses the resulting response to provide feedback, suggestions, or summaries. Resume extraction and some matching or scoring steps are performed by application code; the application does not send every resume to Gemini automatically merely because it was uploaded.
                </p>
                <p className={paragraphClass}>
                  AI-generated assessments and career recommendations can be incomplete or inaccurate. Review them before relying on them. Google processes requests under its applicable terms and settings; CareerForge AI does not make a blanket claim here about provider retention or model-training use. Review Google&apos;s terms and privacy information before submitting sensitive details to an AI feature.
                </p>
              </section>

              <section id="linkedin" className={sectionClass}>
                <h2 className={headingClass}>7. LinkedIn information</h2>
                <p className={paragraphClass}>
                  CareerForge handles LinkedIn information in two separate ways. If LinkedIn OAuth is configured for a deployment and you choose to connect your account, the application requests the OpenID Connect scopes <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm">openid</code>, <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm">profile</code>, and <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm">email</code>. It exchanges the authorization code and retrieves permitted identity information from LinkedIn&apos;s user-info endpoint. The reviewed callback stores selected profile fields, including a name and profile image when provided, plus connection and import status information. The reviewed implementation does not show LinkedIn email or OAuth access or ID tokens being stored by CareerForge. The information LinkedIn returns depends on its service and the authorization you grant.
                </p>
                <p className={paragraphClass}>
                  Separately, you may submit LinkedIn profile details, skills, experience, or education yourself for manual import. CareerForge processes and stores information you submit and available source or review metadata. Manual import is distinct from OAuth; this policy does not claim that OAuth retrieves those profile sections, member posts, connections, or unrestricted LinkedIn information.
                </p>
              </section>

              <section id="github" className={sectionClass}>
                <h2 className={headingClass}>8. GitHub information</h2>
                <p className={paragraphClass}>
                  If you connect GitHub, CareerForge uses GitHub App user authorization and requests <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm">offline_access</code> to receive expiring credentials that can be refreshed. This parameter does not grant repository permissions; GitHub Apps can read public resources on an authorized user&apos;s behalf. CareerForge discovers and synchronizes public repositories only, and excludes repositories that are private or inaccessible. The integration stores public profile and repository information and derives supporting skill evidence from repository metadata, README content, and supported manifests. That evidence is not an independent verification of professional experience. GitHub credentials are encrypted before storage. Disconnecting removes the local GitHub connection and related synchronized data and attempts to revoke the token with GitHub; revocation is best-effort. Review GitHub&apos;s authorization screen before approving access.
                </p>
                <p className={paragraphClass}>
                  The application stores repository metadata and derived skill evidence. Its database schema describes the GitHub access token as encrypted, and the repository includes token-encryption configuration. Disconnecting GitHub asks GitHub to revoke the token on a best-effort basis and removes the local connection and related derived records.
                </p>
              </section>

              <section id="analytics" className={sectionClass}>
                <h2 className={headingClass}>9. Career recommendations and analytics</h2>
                <p className={paragraphClass}>
                  Career guidance and progress views may use information from your profile, resumes, skills, aptitude practice, interview practice, projects, learning activities, and connected GitHub or user-submitted LinkedIn information. The application uses these inputs to generate recommendations, skill-gap views, readiness measures, and learning plans. These are guidance tools, not guarantees of employment, admission, or assessment outcomes.
                </p>
              </section>

              <section id="cookies" className={sectionClass}>
                <h2 className={headingClass}>10. Cookies and session technologies</h2>
                <p className={paragraphClass}>
                  Authentication uses session technologies, including cookies, to keep you signed in and protect account access. The GitHub OAuth flow also uses a short-lived, signed state cookie to protect the authorization redirect. This draft does not describe a complete cookie inventory; confirm any hosting, analytics, or other cookies before publication.
                </p>
              </section>

              <section id="storage" className={sectionClass}>
                <h2 className={headingClass}>11. Data storage and infrastructure</h2>
                <p className={paragraphClass}>
                  The current application uses Neon for PostgreSQL data and Neon Auth for authentication, Vercel for the published website, and configured S3-compatible object storage for resume files. Google Gemini and GitHub process information when you use their related features. Providers may process or store information in locations outside your country. The operator should verify the production storage provider, regions, backup behavior, and current provider terms before making this draft final.
                </p>
              </section>

              <section id="sharing" className={sectionClass}>
                <h2 className={headingClass}>12. Data sharing</h2>
                <p className={paragraphClass}>
                  Information is sent to service providers when needed to run the feature you request: Neon for authentication and database operations; the configured object-storage service for uploaded files; Google for Gemini requests; GitHub for an authorized connection; and Vercel for website hosting. The application may also disclose information when required by law or to address security, misuse, or service integrity issues. The operator should confirm the full vendor list and any additional analytics or monitoring services before publication.
                </p>
              </section>

              <section id="security" className={sectionClass}>
                <h2 className={headingClass}>13. Data security</h2>
                <p className={paragraphClass}>
                  The application uses authentication and account-scoped access checks for user data. GitHub tokens are encrypted by application code before storage. No online service can guarantee absolute security. The operator should review hosting access, secrets management, backups, incident response, and the storage provider&apos;s controls before publishing specific security commitments.
                </p>
              </section>

              <section id="retention" className={sectionClass}>
                <h2 className={headingClass}>14. Data retention</h2>
                <p className={paragraphClass}>
                  The repository does not define one automatic retention period for all account, profile, practice, recommendation, or analytics records. Records may remain while they are associated with your account or needed to operate the service. Individual resume records and connected integration data have deletion or disconnect controls described in this policy. Provider backups, logs, and legally required records may follow separate schedules. The operator must define and implement a retention schedule before treating this policy as final.
                </p>
              </section>

              <section id="rights" className={sectionClass}>
                <h2 className={headingClass}>15. Your choices and privacy requests</h2>
                <p className={paragraphClass}>
                  You can review or update many profile details in the application, delete individual resumes, and disconnect supported integrations. For a copy of information associated with your account, correction of inaccurate information, deletion of eligible information, or help with a request that has no self-service control, email the address below from your account email and describe the request. We may need to verify account ownership before acting.
                </p>
                <p className={paragraphClass}>
                  A complete self-service account deletion flow was not found in the current application. We will review deletion requests and explain any information that must be retained or cannot be removed. Rights and response requirements depend on your location and applicable law; this draft needs legal review for India and other places where the service is offered.
                </p>
              </section>

              <section id="disconnecting" className={sectionClass}>
                <h2 className={headingClass}>16. Disconnecting integrations</h2>
                <p className={paragraphClass}>
                  Use the GitHub or LinkedIn disconnect control in the application to remove its saved connection or profile data from CareerForge. For LinkedIn, disconnecting removes the local LinkedIn profile and related records, but the current application does not revoke the authorization with LinkedIn. To revoke that authorization, use LinkedIn&apos;s account settings to manage connected applications. GitHub token revocation is attempted but may depend on GitHub being available. Disconnecting does not delete information held by GitHub, LinkedIn, Google, or other providers; manage that information with the provider as well. For information that remains in CareerForge AI, contact us.
                </p>
              </section>

              <section id="children" className={sectionClass}>
                <h2 className={headingClass}>17. Children and younger users</h2>
                <p className={paragraphClass}>
                  CareerForge AI is designed for students and job seekers. The current application does not document a separate age-verification or parental-consent flow. The operator must set and publish the service&apos;s minimum-age and guardian-consent rules after legal review. If you believe a child has provided personal information, contact us so the request can be reviewed.
                </p>
              </section>

              <section id="international" className={sectionClass}>
                <h2 className={headingClass}>18. International processing</h2>
                <p className={paragraphClass}>
                  CareerForge AI is intended for users in India and may be accessed from other countries. Its providers may process information in countries other than the one where you live. The operator should identify applicable transfer safeguards, confirm provider locations, and add any required notices before publication. Your local privacy laws may provide additional rights.
                </p>
              </section>

              <section id="changes" className={sectionClass}>
                <h2 className={headingClass}>19. Changes to this policy</h2>
                <p className={paragraphClass}>
                  This page will show the date of its latest revision. If material changes are made, the operator should provide an appropriate notice through the website or application. Continued use after a revised policy takes effect will be handled as required by applicable law.
                </p>
              </section>

              <section id="contact" className={sectionClass}>
                <h2 className={headingClass}>20. Contact and privacy requests</h2>
                <p className={paragraphClass}>
                  For privacy questions, access or correction requests, deletion requests, or help disconnecting an integration, contact:
                </p>
                <p className="mt-4">
                  <a
                    href="mailto:suryawanshiathrav072@gmail.com"
                    className="font-semibold text-sky-800 underline decoration-sky-300 underline-offset-4 hover:text-sky-950"
                  >
                    suryawanshiathrav072@gmail.com
                  </a>
                </p>
                <p className={paragraphClass}>
                  The operator&apos;s legal name and postal address have not been confirmed for this draft. Add the appropriate details if required by applicable law before publication.
                </p>
              </section>

              <div className="flex flex-wrap gap-4 px-2 py-3 text-sm print:hidden">
                <Link href="/" className="font-semibold text-slate-700 underline underline-offset-4 hover:text-slate-950">
                  Back to home
                </Link>
                <Link href="/contact" className="font-semibold text-slate-700 underline underline-offset-4 hover:text-slate-950">
                  Contact page
                </Link>
                <a href="#top" className="font-semibold text-slate-700 underline underline-offset-4 hover:text-slate-950">
                  Back to top
                </a>
              </div>
            </article>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
