import type { Metadata } from "next";
import type { Viewport } from "next";
import "./globals.css";
import PwaInstallProvider from "@/components/pwa-install-provider";

export const metadata: Metadata = {
  title: {
    default: "CareerForge AI — The Placement Tutor",
    template: "%s | CareerForge AI",
  },
  description:
    "CareerForge AI is an AI-powered placement preparation platform for students: career recommendations, skill-gap analysis, resume review, aptitude practice, mock interviews, and placement readiness analytics.",
  applicationName: "CareerForge AI",
  icons: {
    icon: [
      { url: "/pwa/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/pwa/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/pwa/icon-180x180.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    title: "CareerForge AI",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#08111f",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className="font-sans bg-[#08111f] text-slate-100 antialiased selection:bg-[#4dd4df]/30">
        <PwaInstallProvider>{children}</PwaInstallProvider>
      </body>
    </html>
  );
}
