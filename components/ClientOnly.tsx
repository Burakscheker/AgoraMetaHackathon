"use client";

import dynamic from "next/dynamic";

// Both portals read localStorage on first render, so they render on the client only
// (no server/client mismatch when saved data is restored).

function Loading() {
  return (
    <div className="grid min-h-dvh place-items-center bg-gradient-to-b from-sky-100 via-rose-50 to-amber-50 text-5xl">
      <span className="animate-bounce" aria-label="Yükleniyor">
        🐰
      </span>
    </div>
  );
}

export const StudentPortal = dynamic(() => import("./student/StudentPortal"), { ssr: false, loading: Loading });
export const TeacherPortal = dynamic(() => import("./teacher/TeacherPortal"), { ssr: false, loading: Loading });
