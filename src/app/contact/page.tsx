"use client";

import { useState } from "react";
import SiteNav from "@/components/site-nav";
import SiteFooter from "@/components/site-footer";
import Panel from "@/components/ui/panel";
import SectionLabel from "@/components/ui/section-label";
import Button from "@/components/ui/button";
import { Mail, MessageSquare, User } from "lucide-react";

const fieldClass =
  "w-full rounded-xl border border-line bg-[#0b1524] px-4 py-3 text-sm text-ink transition-colors placeholder:text-slate-500 focus:border-cyan focus:outline-none focus:ring-2 focus:ring-cyan/20";

export default function Contact() {
  const [sent, setSent] = useState(false);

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
              Questions, feedback, or partnership inquiries are welcome. Send a message and keep the conversation moving.
            </p>
          </div>
          <Panel className="rounded-2xl p-6">
            <form
              className="space-y-5"
              onSubmit={(event) => {
                event.preventDefault();
                setSent(true);
              }}
            >
              {sent ? (
                <p role="status" className="rounded-xl border border-warning/20 bg-warning/10 px-4 py-3 text-sm leading-6 text-amber-100">
                  This preview form does not send or save messages yet.
                </p>
              ) : null}
              <div>
                <label htmlFor="contact-name" className="mb-2 block text-sm font-medium text-slate-300">Name</label>
                <div className="relative">
                  <User aria-hidden="true" className="absolute left-3 top-3.5 text-muted" size={16} />
                  <input id="contact-name" name="name" autoComplete="name" required type="text" className={`${fieldClass} pl-10`} placeholder="Enter your name" />
                </div>
              </div>
              <div>
                <label htmlFor="contact-email" className="mb-2 block text-sm font-medium text-slate-300">Email address</label>
                <div className="relative">
                  <Mail aria-hidden="true" className="absolute left-3 top-3.5 text-muted" size={16} />
                  <input id="contact-email" name="email" autoComplete="email" required type="email" className={`${fieldClass} pl-10`} placeholder="you@example.com" />
                </div>
              </div>
              <div>
                <label htmlFor="contact-message" className="mb-2 block text-sm font-medium text-slate-300">Message</label>
                <div className="relative">
                  <MessageSquare aria-hidden="true" className="absolute left-3 top-3.5 text-muted" size={16} />
                  <textarea id="contact-message" name="message" required rows={5} className={`${fieldClass} resize-none pl-10`} placeholder="Write your message" />
                </div>
              </div>
              <Button type="submit" className="w-full justify-center">
                Prepare message
              </Button>
            </form>
          </Panel>
        </div>
      </section>
      </main>
      <SiteFooter />
    </>
  );
}
