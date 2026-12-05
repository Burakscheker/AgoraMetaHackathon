/** Status page, so a browser pointed at the server shows that it is up. */
export default function Home() {
  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 640, margin: "48px auto", padding: "0 16px", lineHeight: 1.6 }}>
      <h1 style={{ fontSize: 22 }}>Sağlık skoru servisi</h1>
      <p>Bu sunucu mobil uygulamanın skor motorunu ve model çağrılarını barındırır. Her istek Firebase oturum anahtarı ister.</p>
      <ul>
        <li>
          <code>POST /api/meal-estimate</code>: öğün fotoğrafı → besinler ve değerleri
        </li>
        <li>
          <code>POST /api/log-parse</code>: günlük metin → sigara, uyku, adım, su, alkol
        </li>
        <li>
          <code>GET /api/health</code>: durum
        </li>
      </ul>
    </main>
  );
}
