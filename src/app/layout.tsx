import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "CareerForge AI — The Placement Tutor",
    template: "%s | CareerForge AI",
  },
  description:
    "CareerForge AI is an AI-powered placement preparation platform for students: career recommendations, skill-gap analysis, resume review, aptitude practice, mock interviews, and placement readiness analytics.",
  applicationName: "CareerForge AI",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className="font-sans bg-[#08111f] text-slate-100 antialiased selection:bg-[#4dd4df]/30">
        {children}
      </body>
    </html>
  );
}
