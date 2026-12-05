import type { Metadata } from "next";
import { Nunito } from "next/font/google";
import "./globals.css";

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin", "latin-ext"],
  weight: ["600", "700", "800"],
});

export const metadata: Metadata = {
  title: "Rabit · Çocuğu dinleyen tavşan",
  description:
    "Çocuklar tavşan Rabit ile sesli konuşur; öğretmen cevapları onaylar, Meta Muse Glimmer onaylı cevaplardan açık uçlu bulgular ve sıradaki soruyu çıkarır.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className={`${nunito.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
