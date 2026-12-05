import type { ReactNode } from "react";

export const metadata = {
  title: "Sağlık skoru servisi",
  description: "Mobil uygulamanın skor ve model uç noktaları.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
