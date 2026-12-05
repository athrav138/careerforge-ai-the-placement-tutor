"use client";

import { useCallback, useEffect, useState } from "react";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import Button from "@/components/ui/button";
import { Loader2, ArrowRight, ArrowLeft, CheckCircle, AlertCircle, RefreshCw } from "lucide-react";
import { useParams, useRouter } from "next/navigation";

type Answer = {
  id: string;
  questionText: string;
  answerText: string | null;
  evaluation?: any;
};

type Session = {
  id: string;
  status: string;
  numQuestions: number;
  answers: Answer[];
};

export default function ActiveInterview() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [currentAnswer, setCurrentAnswer] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadSession = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/interview/sessions/${id}/active`, { cache: "no-store", signal });
      const data = await response.json();
      if (!response.ok || !data.success || !data.session) {
        throw new Error(data.error || "Unable to load this interview session.");
      }
      if (data.session.status === "COMPLETED") {
        router.replace(`/dashboard/interview/${id}/result`);
        return;
      }
      const answers = data.session.answers as Answer[];
      if (!Array.isArray(answers) || answers.length === 0) {
        throw new Error("This interview session has no questions. Return to Interview Preparation and start another session.");
      }
      setSession(data.session);
      const firstUnanswered = answers.findIndex((answer) => !answer.answerText);
      const nextIndex = Math.max(0, firstUnanswered);
      setCurrentIdx(nextIndex);
      setCurrentAnswer(answers[nextIndex]?.answerText || "");
    } catch (loadError) {
      if (!signal?.aborted) setError(loadError instanceof Error ? loadError.message : "Unable to load this interview session.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [id, router]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadSession(controller.signal));
    return () => controller.abort();
  }, [loadSession]);

  const saveCurrentAnswer = async () => {
    if (!session || !currentAnswer.trim()) return true;
    const answerId = session.answers[currentIdx].id;
    
    setSaving(true);
    try {
      const res = await fetch(`/api/interview/sessions/${id}/answers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answerId, answerText: currentAnswer })
      });
      const data = await res.json();
      if (res.ok) {
        const updated = [...session.answers];
        updated[currentIdx].answerText = currentAnswer;
        setSession({ ...session, answers: updated });
        setError("");
        return true;
      }
      setError(data.error || "Unable to save your answer. Please try again.");
      return false;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save your answer. Please try again.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleNext = async () => {
    const success = await saveCurrentAnswer();
    if (success && currentIdx < (session?.numQuestions || 0) - 1) {
      setCurrentIdx(currentIdx + 1);
      setCurrentAnswer(session!.answers[currentIdx + 1].answerText || "");
    }
  };

  const handlePrev = async () => {
    const success = await saveCurrentAnswer();
    if (success && currentIdx > 0) {
      setCurrentIdx(currentIdx - 1);
      setCurrentAnswer(session!.answers[currentIdx - 1].answerText || "");
    }
  };

  const handleSubmit = async () => {
    const success = await saveCurrentAnswer();
    if (success) {
      setSaving(true);
      try {
        const res = await fetch(`/api/interview/sessions/${id}/submit`, { method: "POST" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Unable to submit this interview.");
        router.replace(`/dashboard/interview/${id}/result`);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unable to submit this interview.");
        setSaving(false);
      } finally {
        setSaving(false);
      }
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="animate-spin text-cyan" size={32} />
      </div>
    );
  }

  if (error && !session) {
    return (
      <>
        <DashboardHeader title="Active Interview" subtitle="Your interview session could not be loaded." />
        <Panel className="mx-auto max-w-3xl rounded-2xl p-5">
          <div role="alert" className="flex items-start gap-3 text-sm text-rose-700"><AlertCircle size={18} className="mt-0.5 shrink-0" /><p>{error}</p></div>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button type="button" variant="secondary" onClick={() => void loadSession()}><RefreshCw size={15} className="mr-2" /> Retry</Button>
            <Button type="button" variant="secondary" onClick={() => router.push("/dashboard/interview")}><ArrowLeft size={15} className="mr-2" /> Interview preparation</Button>
          </div>
        </Panel>
      </>
    );
  }

  if (!session) return null;

  const currentQ = session.answers[currentIdx];
  const isLast = currentIdx === session.numQuestions - 1;

  return (
    <>
      <DashboardHeader 
        title="Active Interview" 
        subtitle="Take your time and answer as comprehensively as you would in a real interview." 
      />

      <Panel className="max-w-3xl mx-auto p-5 md:p-6 rounded-2xl">
        {error && <div className="mb-5 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700" role="alert"><AlertCircle size={16} className="mt-0.5 shrink-0" /><span>{error}</span></div>}
        <div className="flex items-center justify-between mb-6">
          <div className="text-sm font-bold text-cyan tracking-widest font-mono">
            QUESTION {currentIdx + 1} OF {session.numQuestions}
          </div>
          <div className="text-xs text-muted">
            {session.answers.filter(a => a.answerText).length} answered
          </div>
        </div>

        <div className="mb-8">
          <h2 className="text-xl md:text-2xl font-bold text-ink leading-relaxed">
            {currentQ.questionText}
          </h2>
        </div>

        <div className="mb-8">
          <label className="block text-sm font-semibold text-muted mb-2" htmlFor="interview-answer">Your Answer</label>
          <textarea
            id="interview-answer"
            className="w-full h-48 p-4 rounded-xl border border-line bg-slate-50 focus:bg-white transition-colors resize-none"
            placeholder="Type your answer here..."
            value={currentAnswer}
            onChange={(e) => setCurrentAnswer(e.target.value)}
            disabled={saving}
          />
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-line">
          <Button 
            variant="secondary" 
            onClick={handlePrev} 
            disabled={currentIdx === 0 || saving}
          >
            <ArrowLeft size={16} className="mr-2" /> Previous
          </Button>
          {isLast ? (
            <Button onClick={handleSubmit} disabled={saving || !currentAnswer.trim()}>
              {saving ? <Loader2 className="animate-spin mr-2" size={16} /> : <CheckCircle size={16} className="mr-2" />}
              Submit Interview
            </Button>
          ) : (
            <Button onClick={handleNext} disabled={saving || !currentAnswer.trim()}>
              {saving ? <Loader2 className="animate-spin mr-2" size={16} /> : null}
              Next <ArrowRight size={16} className="ml-2" />
            </Button>
          )}
        </div>
      </Panel>
    </>
  );
}
