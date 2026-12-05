import Link from "next/link";
import { Bunny } from "@/components/child/Bunny";

export default function Home() {
  return (
    <main className="font-rounded grid min-h-dvh place-items-center bg-gradient-to-b from-sky-100 via-rose-50 to-amber-50 px-5 py-10">
      <div className="w-full max-w-3xl text-center">
        <Bunny face="happy" className="mx-auto h-40 w-auto" />
        <h1 className="mt-4 text-4xl font-extrabold text-slate-700">Rabit</h1>
        <p className="mt-2 text-lg font-semibold text-slate-500">Çocuğu dinleyen tavşan, öğretmene yol gösteren gözlem defteri</p>

        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          <PortalCard
            href="/ogrenci"
            emoji="🎒"
            title="Öğrenciyim"
            text="Rabit sorar, sen sesli cevap verirsin."
            className="bg-rose-400 text-white hover:bg-rose-500"
          />
          <PortalCard
            href="/ogretmen"
            emoji="🧑‍🏫"
            title="Öğretmenim"
            text="Cevapları onayla, gözlem ekle, bulguları gör."
            className="bg-white text-slate-700 ring-1 ring-black/5 hover:bg-slate-50"
          />
        </div>
      </div>
    </main>
  );
}

function PortalCard({
  href,
  emoji,
  title,
  text,
  className,
}: {
  href: string;
  emoji: string;
  title: string;
  text: string;
  className: string;
}) {
  return (
    <Link
      href={href}
      className={`flex flex-col items-center gap-2 rounded-[2rem] px-6 py-8 shadow-[0_10px_30px_-12px_rgba(190,120,140,0.45)] transition hover:-translate-y-0.5 ${className}`}
    >
      <span className="text-5xl" aria-hidden>
        {emoji}
      </span>
      <span className="text-2xl font-extrabold">{title}</span>
      <span className="text-base font-semibold opacity-85">{text}</span>
    </Link>
  );
}
