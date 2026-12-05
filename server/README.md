# Sağlık skoru sunucusu

Mobil uygulamanın skor motorunu ve model çağrılarını çalıştıran Next.js sunucusu. Yalnızca API sunar, arayüzü yoktur.

## Uç noktalar

| Uç nokta | Ne yapar |
|---|---|
| `POST /api/meal-estimate` | Öğün fotoğrafından yiyecekleri, porsiyonları ve besin değerlerini çıkarır. Model yalnızca yiyeceği ve porsiyonu tanır. Değerler `lib/foods/data.ts` tablosundan gelir. |
| `POST /api/meal-text` | Yazılan öğünden ("öğlen mercimek çorbası ve 2 dilim ekmek") aynı yiyecek tablosuyla yiyecekleri, porsiyonları ve besin değerlerini çıkarır. Yanıtı `meal-estimate` ile aynıdır. |
| `POST /api/log-parse` | Serbest metin günlük notundan uyku, adım, egzersiz, su, sigara, nargile ve alkol bilgisini çıkarır. Eksik ya da mantıksız değerler için soru döndürür. |
| `GET /api/health` | Durum kontrolü. Oturum istemez. |

- **Oturum:** Diğer iki uç nokta `Authorization: Bearer <Firebase ID token>` ister. Geliştirme ortamında `AUTH_DEV_UID` tanımlıysa `Bearer dev` de kabul edilir. Bu kolaylık üretimde kapalıdır.
- **Sınır:** Model çağrıları kullanıcı başına dakikada 20 ile sınırlıdır.
- **Hata biçimi:** `{ "error": "<Türkçe mesaj>", "code": "<KOD>" }`

```jsonc
// POST /api/meal-estimate
{ "image": "<base64 JPEG ya da data URI>", "mimeType": "image/jpeg" }
// Yanıt: uygulamadaki MealEstimate tipiyle uyumludur, `totals` alanı eklenmiştir
{ "items": [{ "name": "Elma, 1 adet", "kcal": 94, "protein": 0.5, "carbs": 25.2, "fat": 0.4,
              "foodId": "elma", "amount": 1, "unit": "adet", "grams": 180, "freeSugar": 0,
              "satFat": 0, "fiber": 4.3, "salt": 0, "fruitVegPortions": 2.3, "confidence": "high" }],
  "totalKcal": 94, "confidence": "high", "model": "qwen/qwen3.8-27b", "totals": { "kcal": 94 /* … */ } }

// POST /api/log-parse
{ "text": "Dün gece 00:30'da yattım, 8'de kalktım. 6500 adım, 1,5 litre su, 4 sigara.", "tracksTobacco": true }
// Yanıt (bedtime, uygulamadaki NightDoc gibi önceki gece yarısından itibaren saat: 24.5 = 00:30)
{ "entry": { "sleep": { "hours": 7.5, "bedtime": 24.5 }, "steps": 6500, "waterMl": 1500, "cigarettes": 4 },
  "questions": ["Bugün alkol aldın mı?"], "model": "openai/gpt-oss-120b" }
```

## Çalıştırma

```bash
cd server
npm install
cp .env.example .env.local   # değerleri doldur
npm run dev -- --port 3001
```

Uygulamanın bu sunucuya bağlanması için `mobile/.env` dosyasına `EXPO_PUBLIC_AI_URL=http://<bilgisayarın-yerel-IP>:3001/api` yazılır. Uygulamanın Firebase oturum anahtarını göndermesi bir sonraki adımdır. O adım tamamlanana kadar sunucu uygulamanın isteklerine 401 döner.

## Ortam değişkenleri

| Değişken | Açıklama |
|---|---|
| `OPENROUTER_API_KEY` | Model anahtarı. `gsk_` ile başlıyorsa Groq, aksi halde OpenRouter kullanılır. `LLM_API_KEY` de olur. |
| `LLM_PROVIDER`, `LLM_MODEL`, `LLM_VISION_MODEL` | İsteğe bağlı. Sağlayıcıyı ya da modeli sabitler. |
| `FIREBASE_PROJECT_ID` | Oturum anahtarlarını doğrulamak için yeterlidir. |
| `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Servis hesabı. Firestore'a yazacak sonraki adımlar için gerekir. |
| `FIREBASE_AUTH_EMULATOR_HOST` | Auth emülatörünün oturum anahtarlarını kabul eder. |
| `SCORING_CONFIG_JSON` | Gerçek skor ağırlıkları. Boşsa repodaki örnek ayarlar kullanılır. |
| `ALLOWED_ORIGINS` | Web sürümü için CORS izni verilen adresler, virgülle ayrılır. |
| `AUTH_DEV_UID` | Yalnızca geliştirme ortamında `Bearer dev` isteklerini bu kullanıcıya bağlar. |

## Testler

```bash
npm test            # skor motoru, yemek tablosu, maskeleme, fotoğraf temizliği, günlük metin
npm run typecheck
npm run lint
npm run build
```

Testler Node 24'ün test aracıyla TypeScript dosyalarını doğrudan çalıştırır. Bu yüzden testlerin içe aktardığı dosyalarda göreli yol ve `.ts` uzantısı kullanılır.

## Gizlilik

- **Fotoğraf:**
  - Modele gitmeden önce konum, cihaz ve tarih bilgisi silinir: EXIF, XMP, IPTC, yorumlar ve gömülü küçük resimler.
  - Görüntü verisi yeniden kodlanmaz.
  - Fotoğraf saklanmaz.
- **Metin:** E-posta, T.C. kimlik numarası (kontrol hanesiyle doğrulanır), telefon ve IBAN modele gitmeden maskelenir.
- **Saklama:** Sunucu hiçbir şey saklamaz. Kullanıcı sonucu onayladıktan sonra kaydı uygulama yapar.
- **Talimat koruması:** Fotoğraftaki ya da nottaki yazılar modele talimat olarak verilmez.
- **Skor ağırlıkları:**
  - Gerçek değerler `SCORING_CONFIG_JSON` ortam değişkeninde durur. Repoda yalnızca örnek ayarlar vardır.
  - Puan dökümü uygulamaya da modele de gönderilmez.
  - `lib/scoring` istemci koduna aktarılamaz (`server-only`).

## Skor motoru (`lib/scoring/`)

- **Başlangıç skoru (en fazla 1000):**
  - Vücut: 300. Deurenberg formülüyle tahmini yağ oranı hesaplanır ve yaşa ve cinsiyete göre sağlıklı aralıkla karşılaştırılır.
  - Tütün: 250.
  - Yaşam tarzı anketi: 450.
  - İsteğe bağlı tahlil bonusu: 0 ile +50 arası, hiçbir zaman eksi değil.
- **Gün skoru (1000):** Beslenme 250, hareket 250, tütün 200, uyku 200, su 50, alkol 50. Girilmeyen kalem nötr sayılır.
- **Güncelleme:** `skor = 0,93 × dünkü skor + 0,07 × gün skoru`.
- **Öneri değerler:** Ekipçe henüz kararlaştırılmayan değerler `config.ts` içinde "Proposal" notuyla işaretlidir.

## Bilinen sınırlar

- **Groq ücretsiz katmanı:** `qwen/qwen3.8-27b` için dakikada 7000 girdi token'ı hakkı var. Bir öğün fotoğrafı yaklaşık 4000 token harcadığı için dakikada yaklaşık bir fotoğraf işlenebilir. Sınır aşılınca uygulama `MODEL_BUSY` koduyla 429 alır. Üretim hedefi OpenRouter.
- **Yemek tablosu:** Değerler yaklaşıktır. Yayından önce TürKomp ile karşılaştırılmalıdır.
- **İstek sınırı:** Sayaç bellekte tutulur, tek sunucu için geçerlidir.
- **Vücut skoru:** Boy ve kiloyla yapılan tahmin kaslı kişilerde yağ oranını yüksek gösterir.

## Henüz yapılmayanlar

Gün kapanışı, Firestore kuralları, mobil ekranlar, uygulamanın oturum anahtarı göndermesi, koç ve tahlil yükleme.
