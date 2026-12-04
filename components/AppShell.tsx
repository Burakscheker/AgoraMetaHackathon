"use client";

import { useApp } from "@/lib/store";
import { ChildView } from "./child/ChildView";
import { SupervisorView } from "./supervisor/SupervisorView";

/** Shows one of the two screens and the button that switches between them. */
export default function AppShell() {
  const view = useApp((s) => s.view);
  const toggleView = useApp((s) => s.toggleView);
  const onChild = view === "child";

  return (
    <>
      {onChild ? <ChildView /> : <SupervisorView />}
      <button
        type="button"
        onClick={toggleView}
        className={
          onChild
            ? "fixed top-4 right-4 z-20 inline-flex items-center gap-2 rounded-full bg-white/70 px-3.5 py-2 font-sans text-sm font-medium text-slate-600 shadow-sm ring-1 ring-black/5 backdrop-blur transition hover:bg-white"
            : "fixed top-3 right-4 z-20 inline-flex items-center gap-2 rounded-full bg-rose-400 px-4 py-2 font-sans text-sm font-semibold text-white shadow-md transition hover:bg-rose-500"
        }
      >
        {onChild ? (
          <>
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
            Supervisor paneli
          </>
        ) : (
          <>
            <span aria-hidden>🐰</span>
            Çocuk ekranına dön
          </>
        )}
      </button>
    </>
  );
}
