import type { Metadata } from "next";
import { Nunito } from "next/font/google";
import "./globals.css";

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin", "latin-ext"],
  weight: ["600", "700", "800"],
});

export const metadata: Metadata = {
  title: "Pamuk · Çocuğun duygusal arkadaşı",
  description:
    "Çocuklar peluş tavşan Pamuk ile yazışır; Meta Muse Glimmer konuşmayı analiz eder ve ebeveyne/danışmana duygusal iyi oluş içgörüleri sunar.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className={`${nunito.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
