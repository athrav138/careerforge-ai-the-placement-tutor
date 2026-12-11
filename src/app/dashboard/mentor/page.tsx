"use client";

import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import Link from "next/link";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import { Bot, ChevronRight, CirclePlus, LoaderCircle, MessageSquareText, Send, Sparkles, Trash2 } from "lucide-react";

type Action = { type: string; id: string; label: string; href: string };
type Message = { id: string; role: "USER" | "ASSISTANT"; content: string; actions?: Action[] | null; createdAt: string };
type Conversation = { id: string; title: string | null; createdAt: string; updatedAt: string; lastMessage?: { content: string; createdAt: string } | null; messages?: Message[] };

const fallbackSuggested = ["What should I focus on today?", "Analyze my biggest skill gaps", "How can I improve my resume?", "Create a 7-day placement plan"];

async function readResponse(response: Response) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error ?? "Unable to complete that request.");
  return payload;
}

function createOptimisticMessage(content: string): Message {
  return { id: `pending-${Date.now()}`, role: "USER", content, createdAt: new Date().toISOString() };
}

export default function Mentor() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [suggestedQuestions, setSuggestedQuestions] = useState<string[]>(fallbackSuggested);
  const scrollRef = useRef<HTMLDivElement>(null);

  const openConversation = async (id: string, showLoading = true) => {
    if (showLoading) setLoading(true);
    setError("");
    try {
      const data = await readResponse(await fetch(`/api/mentor/conversations/${id}`, { cache: "no-store" }));
      setActiveConversation(data.conversation);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to load conversation.");
    } finally { if (showLoading) setLoading(false); }
  };

  useEffect(() => {
    let cancelled = false;
    const initialize = async () => {
      try {
        const data = await readResponse(await fetch("/api/mentor/conversations", { cache: "no-store" }));
        if (cancelled) return;
        setConversations(data.conversations);
        if (data.conversations.length) {
          const first = await readResponse(await fetch(`/api/mentor/conversations/${data.conversations[0].id}`, { cache: "no-store" }));
          if (!cancelled) setActiveConversation(first.conversation);
        }
        const suggestions = await fetch("/api/mentor/suggestions", { cache: "no-store" })
          .then((response) => (response.ok ? response.json() : null))
          .catch(() => null);
        if (!cancelled && Array.isArray(suggestions?.questions) && suggestions.questions.length) {
          setSuggestedQuestions(suggestions.questions.filter((item: unknown) => typeof item === "string").slice(0, 4));
        }
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : "Unable to load conversations.");
      } finally { if (!cancelled) setLoading(false); }
    };
    void initialize();
    return () => { cancelled = true; };
  }, []);
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }); }, [activeConversation?.messages?.length, sending]);

  const createConversation = async () => {
    setError("");
    try {
      const data = await readResponse(await fetch("/api/mentor/conversations", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }));
      const conversation = { ...data.conversation, messages: [] } as Conversation;
      setConversations((current) => [conversation, ...current]);
      setActiveConversation(conversation);
      return conversation;
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to start a conversation.");
      return null;
    }
  };

  const sendMessage = async (event?: FormEvent, preset?: string) => {
    event?.preventDefault();
    const content = (preset ?? input).trim();
    if (!content || sending) return;
    const conversation = activeConversation ?? await createConversation();
    if (!conversation) return;
    setSending(true); setError(""); setInput("");
    const optimistic = createOptimisticMessage(content);
    setActiveConversation((current) => current ? { ...current, messages: [...(current.messages ?? []), optimistic] } : current);
    try {
      const data = await readResponse(await fetch(`/api/mentor/conversations/${conversation.id}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content }) }));
      setActiveConversation((current) => current ? { ...current, title: current.title ?? content.slice(0, 72), messages: [...(current.messages ?? []).filter((message) => message.id !== optimistic.id), data.userMessage, { ...data.assistantMessage, actions: data.actions }] } : current);
      setConversations((current) => current.map((item) => item.id === conversation.id ? { ...item, title: item.title ?? content.slice(0, 72), updatedAt: new Date().toISOString(), lastMessage: { content: data.assistantMessage.content, createdAt: data.assistantMessage.createdAt } } : item).sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()));
    } catch (requestError) {
      setActiveConversation((current) => current ? { ...current, messages: (current.messages ?? []).filter((message) => message.id !== optimistic.id) } : current);
      setInput(content);
      setError(requestError instanceof Error ? requestError.message : "Unable to send message.");
    } finally { setSending(false); }
  };

  const removeConversation = async () => {
    if (!activeConversation || !window.confirm("Delete this mentor conversation?")) return;
    try {
      await readResponse(await fetch(`/api/mentor/conversations/${activeConversation.id}`, { method: "DELETE" }));
      const next = conversations.filter((conversation) => conversation.id !== activeConversation.id);
      setConversations(next); setActiveConversation(null);
      if (next[0]) await openConversation(next[0].id, false);
    } catch (requestError) { setError(requestError instanceof Error ? requestError.message : "Unable to delete conversation."); }
  };

  const messages = activeConversation?.messages ?? [];
  return <>
    <DashboardHeader title="AI placement mentor" subtitle="Personalized guidance grounded in your CareerForge progress." />
    <Panel className="overflow-hidden rounded-2xl p-0 shadow-2xl">
      <div className="grid min-h-[min(760px,calc(100vh-13rem))] lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="flex min-h-0 flex-col border-b border-white/10 bg-[#0d1828] p-4 lg:border-b-0 lg:border-r">
          <div className="mb-4 flex items-center gap-3 rounded-xl border border-cyan/15 bg-cyan/[0.04] p-3"><MentorMark /><div className="min-w-0"><p className="text-[10px] font-bold tracking-[0.16em] text-cyan">CAREERFORGE AI</p><p className="mt-0.5 truncate text-sm font-semibold text-white">Placement mentor</p></div></div>
          <button type="button" onClick={() => void createConversation()} className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan px-3 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan/90"><CirclePlus size={16} /> New conversation</button>
          <div className="mt-6 flex items-center justify-between text-[11px] font-bold tracking-[0.14em] text-slate-400"><span>YOUR CONVERSATIONS</span><span>{conversations.length}</span></div>
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1 lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden">
            {conversations.map((conversation) => <button key={conversation.id} type="button" onClick={() => void openConversation(conversation.id)} className={`min-w-52 shrink-0 rounded-xl border px-3 py-3 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan lg:min-w-0 lg:w-full ${activeConversation?.id === conversation.id ? "border-cyan/30 bg-cyan/[0.08] text-white" : "border-transparent bg-white/[0.02] text-slate-300 hover:border-white/10 hover:bg-white/[0.05]"}`} aria-current={activeConversation?.id === conversation.id ? "true" : undefined}><span className="block truncate font-semibold">{conversation.title || "New conversation"}</span><span className="mt-1 block truncate text-xs text-slate-400">{conversation.lastMessage?.content || "No messages yet"}</span></button>)}
            {!loading && !conversations.length && <p className="py-4 text-xs leading-relaxed text-slate-400">Start a conversation to get guidance based on your preparation data.</p>}
          </div>
          <p className="mt-4 hidden border-t border-white/10 pt-4 text-xs leading-5 text-slate-500 lg:block">Guidance is based on the progress recorded in your CareerForge account.</p>
        </aside>
        <section className="flex min-h-[600px] min-w-0 flex-col bg-[#08111f]/50">
          <div className="flex items-center justify-between gap-4 border-b border-white/10 bg-[#101c2d]/80 px-4 py-3.5 sm:px-5"><div className="flex min-w-0 items-center gap-3"><MentorMark large /><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-bold text-white">CareerForge AI Mentor</h2><span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/20 bg-emerald-300/[0.08] px-2 py-0.5 text-[10px] font-semibold text-emerald-100"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />Ready</span></div><p className="mt-0.5 hidden text-xs text-slate-400 sm:block">Career, skills, roadmap, projects, interviews, and readiness</p></div></div>{activeConversation && <button type="button" onClick={() => void removeConversation()} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-300/10 hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan" aria-label="Delete conversation" title="Delete conversation"><Trash2 size={16} /></button>}</div>
          {error && <div className="mx-4 mt-4 flex items-start gap-2 rounded-xl border border-rose-300/25 bg-rose-300/10 px-3.5 py-3 text-sm text-rose-100 sm:mx-5" role="alert"><span className="mt-0.5 text-rose-200">!</span><p>{error}</p></div>}
          <div ref={scrollRef} aria-live="polite" className="flex-1 space-y-5 overflow-y-auto bg-[radial-gradient(ellipse_at_top,rgba(77,212,223,0.045),transparent_55%)] p-4 sm:p-6">
            {loading ? <div className="flex h-full min-h-64 items-center justify-center gap-2 text-sm text-slate-300"><LoaderCircle className="animate-spin text-cyan" size={18} /> Loading mentor conversations</div> : messages.length ? messages.map((message) => <div key={message.id} className={`flex items-end gap-2.5 ${message.role === "USER" ? "justify-end" : "justify-start"}`}>{message.role === "ASSISTANT" && <MentorMark compact />}<div className={`max-w-[88%] rounded-2xl border px-4 py-3 text-sm leading-6 shadow-sm sm:max-w-[78%] ${message.role === "USER" ? "rounded-br-md border-cyan/30 bg-gradient-to-br from-cyan to-sky-300 text-slate-950" : "rounded-bl-md border-white/10 bg-[#142238] text-slate-100"}`}>{message.role === "ASSISTANT" && <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.13em] text-cyan">CareerForge Mentor</p>}<MessageContent content={message.content} />{message.role === "ASSISTANT" && Array.isArray(message.actions) && message.actions.length > 0 && <div className="mt-3 flex flex-col gap-2 border-t border-white/10 pt-3">{message.actions.map((action) => <Link key={action.id} href={action.href} className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-100 hover:text-white hover:underline"><ChevronRight size={14} /> {action.label}</Link>)}</div>}</div></div>) : <div className="flex min-h-72 flex-col items-center justify-center px-4 text-center"><div className="rounded-[1.75rem] border border-cyan/20 bg-gradient-to-br from-cyan/10 to-blue-500/10 p-1 shadow-[0_0_55px_rgba(77,212,223,0.08)]"><div className="flex h-16 w-16 items-center justify-center rounded-[1.5rem] bg-[#101c2d] text-cyan"><Bot size={32} strokeWidth={1.7} /></div></div><p className="mt-5 text-[10px] font-bold tracking-[0.2em] text-cyan">YOUR PLACEMENT COPILOT</p><h3 className="mt-2 text-lg font-bold text-white">What would you like help with?</h3><p className="mt-2 max-w-md text-sm leading-6 text-slate-300">Ask about your next preparation step. The mentor uses recorded CareerForge progress and tells you when information is missing.</p></div>}
            {sending && <div className="flex items-center gap-2 pl-11 text-sm text-slate-300"><LoaderCircle className="animate-spin text-cyan" size={16} /> Preparing guidance from your progress</div>}
          </div>
          <div className="border-t border-white/10 bg-[#101c2d]/90 p-3.5 sm:p-4"><div className="mb-3 flex gap-2 overflow-x-auto pb-1">{suggestedQuestions.map((item) => <button key={item} type="button" disabled={sending} onClick={() => void sendMessage(undefined, item)} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-cyan/30 hover:bg-cyan/[0.06] hover:text-cyan-100 disabled:opacity-50"><Sparkles size={13} className="text-cyan" />{item}</button>)}</div><form onSubmit={(event) => void sendMessage(event)} className="flex items-end gap-2 rounded-2xl border border-white/10 bg-[#08111f] p-2 focus-within:border-cyan/35 focus-within:ring-2 focus-within:ring-cyan/10"><textarea value={input} onChange={(event) => setInput(event.target.value)} maxLength={2000} rows={2} className="max-h-32 min-h-[44px] flex-1 resize-y border-0 bg-transparent px-2 py-2 text-sm leading-5 text-white outline-none placeholder:text-slate-500 focus:ring-0" placeholder="Message your placement mentor…" aria-label="Message your placement mentor" /><div className="flex shrink-0 items-center gap-2 pb-1"><span className="hidden text-[10px] tabular-nums text-slate-500 sm:inline">{input.length}/2000</span><button type="submit" disabled={!input.trim() || sending} className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan to-sky-300 text-slate-950 shadow-md shadow-cyan/10 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan" aria-label="Send message" title="Send message"><Send size={16} /></button></div></form><p className="mt-2 text-center text-[10px] text-slate-500">Personalized guidance based on your saved preparation data</p></div>
        </section>
      </div>
    </Panel>
  </>;
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  return text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g).map((part, index) => {
    const key = `${keyPrefix}-${index}`;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return <code key={key} className="rounded-md border border-white/10 bg-black/30 px-1.5 py-0.5 font-mono text-[0.85em] text-cyan-100">{part.slice(1, -1)}</code>;
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={key} className="font-semibold text-white">{part.slice(2, -2)}</strong>;
    }
    return <span key={key}>{part}</span>;
  });
}

function MessageContent({ content }: { content: string }) {
  const blocks: ReactNode[] = [];
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  let index = 0;
  let key = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (line.trim().startsWith("```")) {
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].trim().startsWith("```")) {
        codeLines.push(lines[index]);
        index += 1;
      }
      index += 1;
      blocks.push(
        <pre key={key++} className="my-2 overflow-x-auto rounded-xl border border-white/10 bg-black/40 p-3 font-mono text-xs leading-5 text-slate-100"><code>{codeLines.join("\n")}</code></pre>,
      );
      continue;
    }
    if (/^\s*([-*•]|\d+[.)])\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*([-*•]|\d+[.)])\s+/, ""));
        index += 1;
      }
      blocks.push(
        <ul key={key++} className="my-2 list-disc space-y-1 pl-5">
          {items.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item, `li-${key}-${itemIndex}`)}</li>)}
        </ul>,
      );
      continue;
    }
    if (!line.trim()) {
      index += 1;
      continue;
    }
    const paragraph: string[] = [];
    while (index < lines.length && lines[index].trim() && !lines[index].trim().startsWith("```") && !/^\s*([-*•]|\d+[.)])\s+/.test(lines[index])) {
      paragraph.push(lines[index]);
      index += 1;
    }
    blocks.push(<p key={key++} className="whitespace-pre-wrap break-words">{renderInline(paragraph.join("\n"), `p-${key}`)}</p>);
  }
  return <div className="space-y-1">{blocks.length ? blocks : <p className="whitespace-pre-wrap break-words">{content}</p>}</div>;
}

function MentorMark({ large = false, compact = false }: { large?: boolean; compact?: boolean }) {
  const size = compact ? "h-8 w-8 rounded-xl" : large ? "h-11 w-11 rounded-2xl" : "h-10 w-10 rounded-xl";
  const iconSize = compact ? 16 : large ? 22 : 19;
  return <span className={`relative flex shrink-0 items-center justify-center border border-cyan/25 bg-gradient-to-br from-cyan/15 to-blue-500/15 text-cyan ${size}`} aria-hidden="true"><Bot size={iconSize} strokeWidth={1.8} />{!compact && <Sparkles size={10} className="absolute -right-1 -top-1 rounded-full bg-[#101c2d] p-0.5 text-cyan" />}</span>;
}
