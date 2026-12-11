"use client";

import SiteNav from "@/components/site-nav";
import SiteFooter from "@/components/site-footer";
import Panel from "@/components/ui/panel";
import SectionLabel from "@/components/ui/section-label";

export default function Contact() {
  return (
    <>
      <SiteNav />
      <main>
      <section className="max-w-5xl mx-auto px-6 pt-16 pb-24">
        <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
          <div>
            <SectionLabel>CONTACT</SectionLabel>
            <h1 className="text-4xl md:text-5xl font-black tracking-tight mb-4 text-ink">
              Get in touch.
            </h1>
            <p className="text-muted leading-relaxed">
              Direct support messaging is not configured yet. For now, continue using the in-app dashboard and settings.
            </p>
          </div>
          <Panel className="rounded-2xl p-6">
            <div className="rounded-xl border border-white/10 bg-[#0b1524] px-4 py-5">
              <p className="text-sm leading-6 text-slate-300">
                Direct support messaging is not currently configured. You can continue using the in-app dashboard and settings.
              </p>
            </div>
          </Panel>
        </div>
      </section>
      </main>
      <SiteFooter />
    </>
  );
}
