export function Decor() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="cloud absolute top-[8%] left-[6%] h-16 w-40 rounded-full bg-white/70 blur-[2px]" />
      <div className="cloud absolute top-[18%] right-[8%] h-12 w-32 rounded-full bg-white/60 blur-[2px] [animation-delay:-6s]" />
      <div className="cloud absolute top-[38%] left-[-2%] h-10 w-28 rounded-full bg-white/50 blur-[2px] [animation-delay:-11s]" />
      <div className="absolute -bottom-[30vh] left-1/2 h-[55vh] w-[160vw] -translate-x-1/2 rounded-[50%] bg-emerald-100/80" />
      <div className="absolute top-[30%] right-[14%] text-2xl text-amber-300">✦</div>
      <div className="absolute top-[52%] left-[12%] text-xl text-rose-300">♥</div>
      <div className="absolute top-[12%] left-[45%] text-lg text-sky-300">✦</div>
    </div>
  );
}

/**
 * Where the game or story goes once the team settles on it. Today it only frames Rabit;
 * a scene, a mini game or a picture book can replace `children` without touching the voice loop.
 */
export function ActivitySlot({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-0 w-full flex-1 items-center justify-center">{children}</div>;
}
