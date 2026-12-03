"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, Download, MonitorDown, RefreshCw, X } from "lucide-react";
import Image from "next/image";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

export default function PwaInstallProvider({ children }: { children: ReactNode }) {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(() =>
    typeof window === "undefined"
      ? false
      : window.matchMedia("(display-mode: standalone)").matches ||
        window.matchMedia("(display-mode: fullscreen)").matches ||
        (window.navigator as NavigatorWithStandalone).standalone === true
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [offline, setOffline] = useState(false);
  const [installing, setInstalling] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstallPrompt(null);
      setInstalled(true);
      setModalOpen(false);
    };
    const onOpenInstall = () => {
      previousFocusRef.current = document.activeElement as HTMLElement;
      setModalOpen(true);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    window.addEventListener("careerforge-open-install", onOpenInstall);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
      window.removeEventListener("careerforge-open-install", onOpenInstall);
    };
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    let registration: ServiceWorkerRegistration;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((value) => {
        registration = value;
        registration.addEventListener("updatefound", () => {
          const worker = registration.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (
              worker.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              setUpdateAvailable(true);
            }
          });
        });
      })
      .catch((error) => {
        console.warn("CareerForge PWA service worker registration failed.", error);
      });
  }, []);

  useEffect(() => {
    const updateOnlineState = () => setOffline(!navigator.onLine);
    updateOnlineState();
    window.addEventListener("online", updateOnlineState);
    window.addEventListener("offline", updateOnlineState);
    return () => {
      window.removeEventListener("online", updateOnlineState);
      window.removeEventListener("offline", updateOnlineState);
    };
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setModalOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [modalOpen]);

  const handleInstall = async () => {
    if (!installPrompt) return;
    setInstalling(true);
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstallPrompt(null);
        setInstalled(true);
        setModalOpen(false);
      } else {
        setModalOpen(false);
        try {
          localStorage.setItem("careerforge-install-dismissed", String(Date.now()));
        } catch {}
      }
    } finally {
      setInstalling(false);
    }
  };

  const nav = typeof navigator === "undefined" ? null : navigator;
  const ua = nav?.userAgent ?? "";
  const isIPadOS = nav?.platform === "MacIntel" && (nav.maxTouchPoints ?? 0) > 1;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || isIPadOS;
  const isAndroid = /Android/.test(ua);
  const isMac = /Macintosh/.test(ua) && !isIPadOS;
  const isWindows = /Windows/.test(ua);

  let instructions = "";
  if (isIOS) {
    instructions =
      "Open this page in Safari, tap Share, then choose “Add to Home Screen” and confirm.";
  } else if (isAndroid) {
    instructions =
      "Use the browser menu and choose “Install app” or “Add to Home screen”, if no install button is shown.";
  } else if (isWindows) {
    instructions =
      "In Chrome or Edge, open the browser menu or address-bar install option, then choose Install.";
  } else if (isMac) {
    instructions =
      "In a supported browser, use the browser menu or address-bar install option to add CareerForge AI.";
  } else {
    instructions =
      "Use your browser’s install or Add to Home Screen option. Availability depends on the browser.";
  }

  const reloadForUpdate = () => {
    navigator.serviceWorker.getRegistration().then((registration) => {
      registration?.waiting?.postMessage({ type: "SKIP_WAITING" });
    });
  };

  return (
    <>
      {children}
      {offline && (
        <div
          role="status"
          className="fixed bottom-4 left-4 z-[70] max-w-sm rounded-xl border border-amber-400/30 bg-[#101c2d] px-4 py-3 text-sm text-amber-100 shadow-2xl"
        >
          You’re offline. Reconnect to access personalized and account data.
        </div>
      )}
      {updateAvailable && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-[70] flex max-w-sm items-center gap-3 rounded-xl border border-[#4dd4df]/30 bg-[#101c2d] p-3 shadow-2xl"
        >
          <RefreshCw size={18} className="shrink-0 text-[#4dd4df]" aria-hidden="true" />
          <div className="min-w-0 text-sm">
            <p className="font-semibold text-white">A new version is ready</p>
            <p className="mt-0.5 text-xs text-slate-400">Refresh when you’re ready.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), {
                once: true,
              });
              reloadForUpdate();
            }}
            className="rounded-lg bg-[#2563eb] px-3 py-2 text-xs font-bold text-white"
          >
            Refresh
          </button>
        </div>
      )}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setModalOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-title"
            aria-describedby="pwa-install-description"
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/10 bg-[#101c2d] p-4 shadow-2xl sm:rounded-3xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <Image
                  src="/pwa/icon-192x192.png"
                  alt=""
                  width="48"
                  height="48"
                  className="rounded-xl border border-white/10"
                />
                <div>
                  <h2 id="pwa-install-title" className="text-lg font-bold text-white">
                    Install CareerForge AI
                  </h2>
                  <p className="text-xs text-slate-400">The Placement Tutor</p>
                </div>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setModalOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-slate-300 hover:bg-white/5 hover:text-white"
                aria-label="Close install dialog"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <p id="pwa-install-description" className="mt-5 text-sm leading-6 text-slate-300">
              Get faster access to your personalized career preparation platform. Use CareerForge AI like an app.
            </p>
            <ul className="mt-5 grid gap-2 text-sm text-slate-300 sm:grid-cols-2">
              {[
                "Quick home-screen or desktop access",
                "Dedicated application window",
                "Easy access to learning roadmaps",
                "Convenient placement preparation",
              ].map((benefit) => (
                <li key={benefit} className="flex items-start gap-2 rounded-xl bg-white/[0.04] p-3">
                  <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#4dd4df]" aria-hidden="true" />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
            {installed ? (
              <div className="mt-6 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.08] px-4 py-3 text-sm font-semibold text-emerald-200">
                CareerForge AI is already installed or running as an app.
              </div>
            ) : installPrompt ? (
              <button
                type="button"
                onClick={handleInstall}
                disabled={installing}
                className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#2563eb] px-4 text-sm font-bold text-white hover:bg-[#315fd8] disabled:cursor-wait disabled:opacity-70"
              >
                <Download size={17} aria-hidden="true" />
                {installing ? "Opening browser prompt…" : "Install CareerForge AI"}
              </button>
            ) : (
              <div className="mt-6 rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <div className="flex items-start gap-2">
                  <MonitorDown size={18} className="mt-0.5 shrink-0 text-[#79d8e3]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-white">Install from your browser</p>
                    <p className="mt-1 text-sm leading-6 text-slate-400">{instructions}</p>
                  </div>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="mt-3 min-h-11 w-full rounded-xl border border-white/10 px-4 text-sm font-semibold text-slate-300 hover:bg-white/[0.05] hover:text-white"
            >
              Close
            </button>
          </section>
        </div>
      )}
    </>
  );
}
