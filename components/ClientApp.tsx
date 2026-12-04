"use client";

import dynamic from "next/dynamic";

// The session lives in localStorage, so render the app on the client only
// (avoids a server/client mismatch when the saved session is restored).
const AppShell = dynamic(() => import("./AppShell"), {
  ssr: false,
  loading: () => (
    <div className="grid min-h-dvh place-items-center bg-gradient-to-b from-sky-100 via-rose-50 to-amber-50 text-5xl">
      <span className="animate-bounce" aria-label="Yükleniyor">
        🐰
      </span>
    </div>
  ),
});

export default function ClientApp() {
  return <AppShell />;
}
