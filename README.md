# 🐰 Rabit: Çocuğu dinleyen tavşan

**Case: A2, Health & Wellbeing** · Meta & YTU Startup House Student Hackathon 2026

Çocuklar duygularını yetişkinlere her zaman anlatamaz; öğretmenler ve aileler sorunları çoğu zaman geç fark eder. **Rabit**, çocuğa sesli sorular soran sevimli bir tavşandır. Çocuk konuşarak cevap verir, öğretmen cevabın yazıya doğru geçtiğini onaylar, Meta'nın **Muse Glimmer** modeli onaylı cevaplardan ve öğretmen gözlemlerinden **kesinlik iddia etmeyen** olası örüntüler çıkarır ve bir sonraki keşif ya da takip sorusunu seçer.

## Özellikler

**Öğrenci portalı** (`/ogrenci`)
- Cihazda "Kimsin?" seçimi, ardından Rabit'le soru-cevap turu (tur başına 3 soru, havuçlarla ilerleme)
- Rabit soruyu sesli sorar; **konuşması bitince mikrofon kendiliğinden açılır**, çocuk susunca kayıt kendiliğinden biter. Bas-konuş yok
- Mikrofon yoksa ya da izin verilmediyse yazarak cevap verilebilir
- Çocuk onay sürecini görmez; Rabit her cevaba yargılamadan teşekkür eder
- Oyun/hikâye katmanı için ayrılmış `ActivitySlot` (tasarımı sürüyor)

**Öğretmen portalı** (`/ogretmen`)
- **Onay kuyruğu:** her cevap, sorulan soruyla birlikte gelir. Onayla / Şüpheli / Reddet (klavye: `O` / `Ş` / `R`). Reddedilen cevap geçmişe ve analize girmez; şüpheliler yeniden inceleme listesinde bekler
- **Bulgular:** özet, sonraki adım, olası örüntüler (her biri dayandığı onaylı cevaplara bağlı, tıklayınca geçmişte açılır), tema dağılımı, cevaplardaki duygu seyri, yetişkinin merak edebileceği açık uçlu sorular
- **Gözlemler:** öğretmenin sınıfta gördükleri; bir sonraki değerlendirmeye girer
- **Geçmiş:** Rabit'in sorduğu her soru (keşif / takip, neden sorulduğu) ve gelen cevaplar
- **Sınıf geneli:** öğrencileri dikkat seviyesine göre sıralayan tablo ve tüm sınıfın onay kuyruğu
- **"Çocuklar hakkında sor"** kutusu: tool calling ile veri çeken ve aksiyon alan asistan için arayüz (backend `POST /api/ask`)

İki portal farklı cihazlarda açılır; demo sürümünde aynı tarayıcının iki sekmesi birbirini canlı günceller.

## Çalıştırma

Gereksinim: Node.js 20+ ve bir API anahtarı: [OpenRouter](https://openrouter.ai/keys) (Muse Glimmer) ya da MVP için ücretsiz bir [Groq](https://console.groq.com/keys) anahtarı.

```bash
npm install
cp .env.example .env.local     # sonra OPENROUTER_API_KEY değerine anahtarı yazın
npm run dev
```

Uygulama http://localhost:3000 adresinde açılır. Öğrenci portalını bir sekmede (`/ogrenci`), öğretmen portalını başka bir sekmede (`/ogretmen`) açın. Örnek sınıf ilk açılışta yüklenir; anahtar olmadan da öğretmen portalı ve yazılı cevaplar çalışır. **Demo verisini sıfırla** örnek sınıfı geri getirir.

| Değişken | Açıklama |
|---|---|
| `OPENROUTER_API_KEY` | Zorunlu. `sk-or-` ile başlıyorsa OpenRouter, `gsk_` ile başlıyorsa Groq kullanılır. Yalnızca sunucuda kullanılır, tarayıcıya gönderilmez. |
| `LLM_PROVIDER` | İsteğe bağlı: `openrouter` ya da `groq` (anahtardan otomatik seçimi ezer). |
| `LLM_MODEL` | İsteğe bağlı model kimliği. |

### Ses

Tavşanın sesi varsayılan olarak ücretsiz **edge-tts** ile üretilir (Python 3 gerekir):

```bash
pip install -r scripts/requirements.txt
```

Mikrofon için bir Groq anahtarı yeter: yukarıdaki anahtar zaten `gsk_` ile başlıyorsa ek ayar gerekmez. Mikrofon tarayıcıda yalnızca `localhost` ya da HTTPS üzerinden açılır.

| Değişken | Açıklama |
|---|---|
| `GROQ_API_KEY` | Ses tanıma (Whisper). Ana anahtar Groq anahtarıysa gerekmez. |
| `STT_MODEL` | Varsayılan `whisper-large-v3-turbo`. |
| `TTS_PROVIDER` | `edge` ya da `elevenlabs`. Boş bırakılırsa `ELEVENLABS_API_KEY` varsa ElevenLabs, yoksa edge-tts. |
| `EDGE_TTS_VOICE` / `EDGE_TTS_PITCH` / `EDGE_TTS_RATE` | Varsayılan `tr-TR-EmelNeural`, `+30Hz`, `+8%` (tavşan sesi). |
| `PYTHON_BIN` | edge-tts'i çalıştıran Python komutu, varsayılan `python3`. |
| `ELEVENLABS_API_KEY` / `ELEVENLABS_VOICE_ID` / `ELEVENLABS_MODEL` | ElevenLabs sesi. Model varsayılanı `eleven_multilingual_v2`. |

**ElevenLabs'e geçiş:** `.env.local`'e `ELEVENLABS_API_KEY` ve `ELEVENLABS_VOICE_ID` yazmak yeterli, kod değişmez. Sağlayıcılar `lib/voice/tts.ts` içinde aynı arayüzü uygular; yeni bir ses servisi eklemek için oraya bir sağlayıcı eklenir.

## Mimari

```
 Öğrenci portalı                         Öğretmen portalı
 soru → TTS → mikrofon → STT             onay kuyruğu · gözlem · bulgular
        │ submitAnswer (pending)              ▲ reviewAnswer / addObservation
        ▼                                     │
 ┌──────────── RabitRepo (lib/rabit/repo.ts) ────────────┐
 │ bugün: mockRepo (localStorage, sekmeler arası senkron) │
 │ sonra: Supabase (Postgres + Realtime)                  │
 └───────────────────────┬───────────────────────────────┘
                         ▼ onaylı cevaplar + geçmiş + gözlemler
               Muse Glimmer pipeline
               → değerlendirme kaydı (örüntü, dayanak, sonraki adım)
               → sıradaki keşif / takip sorusu
```

- **Next.js 16 (App Router) + TypeScript + Tailwind CSS 4**, **Zod**, **Recharts**, **Zustand** (yalnızca cihaz tercihleri)
- Arayüz veriye yalnızca `RabitRepo` arayüzü üzerinden erişir. Supabase uygulaması aynı arayüzü uygulayıp `repo.ts`'teki tek satırı değiştirir; bileşenler değişmez.

| Klasör / dosya | Görev |
|---|---|
| `lib/rabit/types.ts` | Veri sözleşmesi: öğrenci, soru, cevap, gözlem, değerlendirme |
| `lib/rabit/repo.ts` | `RabitRepo` arayüzü ve etkin uygulama |
| `lib/rabit/mockRepo.ts`, `seed.ts` | Tarayıcıda çalışan demo veritabanı ve örnek sınıf |
| `lib/rabit/useRepoData.ts` | Veriyi yükleyen ve değişince yenileyen hook |
| `components/student/*` | Öğrenci portalı: öğrenci seçimi, soru-cevap turu |
| `components/teacher/*` | Öğretmen portalı: onay kuyruğu, bulgular, gözlemler, geçmiş, sor kutusu |
| `components/child/*` | Tavşan, konuşma balonu, mikrofon düğmesi, cevap kutusu |
| `app/api/transcribe`, `app/api/speak`, `app/api/voice` | Konuşmayı yazıya çevirme (Groq Whisper), seslendirme (edge-tts / ElevenLabs) |
| `app/api/chat`, `app/api/analyze`, `lib/prompts.ts`, `lib/schema.ts` | İlk sürümün tavşan ve analist uçları; Glimmer pipeline'ı için temel |
| `lib/llm.ts` | OpenAI uyumlu model istemcisi: sağlayıcı seçimi, model yedekleme, zaman aşımı, JSON ayıklama |
| `lib/voice/*`, `scripts/edge_tts_stdout.py` | Ses sağlayıcıları, mikrofon kaydı (sessizlikte otomatik durma), oynatma |

### Veri sözleşmesi (Supabase için önerilen tablolar)

Alan adları `lib/rabit/types.ts` ile aynıdır; zamanlar `timestamptz`.

```sql
create table students     (id text primary key, name text not null, age int not null, class_id text not null, avatar text);
create table questions    (id text primary key, student_id text references students, text text not null,
                           kind text check (kind in ('explore','followup')), reason text, created_at timestamptz default now());
create table answers      (id text primary key, question_id text references questions, student_id text references students,
                           transcript text not null,
                           status text check (status in ('pending','approved','rejected','suspicious')) default 'pending',
                           signal jsonb, created_at timestamptz default now(), reviewed_at timestamptz);
create table observations (id text primary key, student_id text references students, text text not null, created_at timestamptz default now());
create table assessments  (student_id text primary key references students, summary text, patterns jsonb, themes jsonb,
                           next_step text, open_questions jsonb, model text, updated_at timestamptz);
```

- `nextQuestion`: öğrencinin cevaplanmamış en eski sorusu; yoksa pipeline yeni bir soru üretir.
- `subscribe`: Supabase Realtime ile `answers`, `observations`, `assessments` tablolarındaki değişiklikleri dinler.
- Analiz yalnızca `status = 'approved'` cevapları okur.

## Model Usage

Ürünün hedef modeli **Meta Muse Glimmer** (`meta/muse-glimmer-30b`); OpenRouter'ın OpenAI uyumlu Chat Completions API'si üzerinden çağrılır.

| Kurulum | Sağlayıcı | Model |
|---|---|---|
| Hedef / üretim | OpenRouter | `meta/muse-glimmer-30b` |
| Hackathon MVP (ücretsiz anahtar) | Groq | `openai/gpt-oss-120b` (bulunamazsa `qwen/qwen3.8-27b`, `openai/gpt-oss-20b`) |

Sağlayıcı, anahtarın önekinden otomatik seçilir. İki kurulum da aynı promptları, aynı JSON şemasını ve aynı doğrulamayı kullanır, bu yüzden model değiştirmek kod değişikliği gerektirmez. Bir model hesapta yoksa istemci sıradakine geçer ve çalışanı hatırlar. Akıl yürütme modellerinde `reasoning_effort: low` ile yanıt süresi kısa tutulur.

### Rabit'in iki model çağrısı (`lib/rabit/prompts.ts`, `lib/rabit/schema.ts`)

**1. Soru planı (tur arası).** Yalnızca onaylı cevapları, öğretmen gözlemlerini ve son değerlendirmeyi okur; bir sonraki turun sorularını öğretmene yönelik "neden soruldu" notuyla birlikte üretir.
- Tur akışı: ısınma, ana soru(lar), olumlu kapanış. Takip soruları yarıyı geçmez.
- Takip sorusu konuya döner, endişeye değil: "Bugün de kimse oynamadı mı?" değil, "Bugün teneffüste neler yaptın?".
- Çocuk mülakatı ilkeleri: açık uçlu, tek fikir, yönlendirmesiz, "neden" yok. Uzunluk yaşa göre sınırlı. Öğretmen notları çocuğa asla yansıtılmaz.
- Değerlendirmede acil bir sinyal varsa konu sorularla araştırılmaz, yetişkine bırakılır.
- **Structured output** (`QuestionPlanSchema`): soru, keşif/takip, yaşam alanı, gerekçe, dayandığı cevap id'leri.
- `checkQuestionPlan` modelin bazen kaçırdığı kuralları kodla denetler: kelime sınırı, çift soru, evet/hayır, "neden", emoji, tekrar. İhlaller modele geri verilir ve bir kez onarım istenir.

**2. Anlık karşılık (her cevaptan sonra).** Çocuğun cevabını soru sormadan, kendi duygu kelimesiyle yansıtır. Whisper'ın uydurduğu anlamsız metinlere genel bir teşekkürle karşılık verir.
- `needsAdult` alanı zarar, istismar ya da tehlike sinyalini işaretler.
- Bu durumda modelin cümlesi kullanılmaz; önceden yazılmış `SAFETY_REPLY` söylenir: cesaretini takdir eder, sır saklamak zorunda olmadığını söyler ve bir yetişkine yönlendirir.
- Cevap öğretmen kuyruğunun en üstüne kırmızı uyarıyla düşer; öğrenci sınıf tablosunda "Acil" olarak görünür.

Groq `gpt-oss-120b` ile 3 öğrenci için plan, 6 senaryo için anlık karşılık test edildi. Senaryolar: olumlu, üzgün, Whisper uydurması, arkadaş kavgası, küslük, şiddet beyanı.

İlk sürümde model iki ayrı rolde kullanılıyordu:

### 1. Tavşan karakteri (`/api/chat`)
- Sistem promptu tavşanın kişiliğini, Türkçe konuşmasını ve **çocuğun yaşına göre** cümle uzunluğunu belirler (4–6 / 7–9 / 10–12 yaş).
- Duygu odaklı iletişim ilkeleri: duyguyu yansıtma ve onaylama, yanıt başına en fazla bir açık uçlu soru, yargılamama.
- **Güvenlik sınırları:** kişisel bilgi istememe, teşhis koymama, sır tutma sözü vermeme; zarar/istismar/tehlike sinyalinde çocuğu güvendiği bir büyüğe yönlendirme.
- **Geri besleme döngüsü:** analiz modelinin son okuduğu duygu ve dikkat seviyesi, tavşanın bir sonraki yanıtının sistem promptuna gizli bir not olarak eklenir. Örneğin çocuk endişeliyse tavşan daha sakinleştirici konuşur.

### 2. Analist (`/api/analyze`)
- **Structured output:** `response_format: json_schema` (strict) ile, Zod şemasından üretilen JSON Schema'ya uyan bir çıktı istenir. Çıktıda mesaj başına duygu, valence ve yoğunluk; genel duygu; iyi oluş skoru; temalar; kanıt alıntılı dikkat sinyalleri; özet ve yetişkine öneriler bulunur.
- Çıktı sunucuda **Zod ile doğrulanır**. Şemaya uymazsa hatalar modele geri verilerek **bir kez onarım** istenir. Sağlayıcı `json_schema`'yı desteklemezse `json_object` moduna düşülür.
- Sayılar sınırlara çekilir, mesaj indeksleri gerçek mesajlarla eşleştirilir ve listeler kısaltılır (`normalizeAnalysis`).
- Analist promptu aşırı yorumlamayı engelleyen, net tanımlı dikkat seviyeleri (İzle / Dikkat / Acil) içerir ve kanıtın çocuğun kendi cümlesinden alıntılanmasını şart koşar.

Düşük sıcaklık (0.2) analizde tutarlılık, daha yüksek sıcaklık (0.8) tavşanda doğallık sağlar.

### 3. Ses (`/api/transcribe`, `/api/speak`)

Dil modelinin yanında iki ses modeli kullanılır:

| Görev | Sağlayıcı | Model |
|---|---|---|
| Konuşmayı yazıya çevirme | Groq | `whisper-large-v3-turbo` (`language: tr`) |
| Tavşanın sesi (hackathon) | edge-tts | `tr-TR-EmelNeural`, perde +30 Hz, hız +%8 |
| Tavşanın sesi (planlanan) | ElevenLabs | `eleven_multilingual_v2`, ayrı bir tavşan sesi |

- **Whisper'ın uydurmalarına karşı:** Whisper sessiz ya da gürültülü kayıtlarda, eğitim verisindeki altyazılardan kalma cümleler üretebiliyor ("Altyazı M.K.", "İzlediğiniz için teşekkürler"). Bu yüzden 0,4 saniyeden az konuşma içeren kayıtlar hiç gönderilmiyor. Whisper'ın kendi sessizlik ölçüsüne (`no_speech_prob`, `avg_logprob`) göre boş segmentler atılıyor ve bilinen uydurma cümleler süzülüyor.
- **Kayıt:** tarayıcıda ortam gürültüsü ilk 0,3 saniyede ölçülüyor. Çocuk sustuktan 1,3 saniye sonra kayıt kendiliğinden bitiyor, böylece küçük çocuğun ikinci kez dokunması gerekmiyor.
- **Seslendirme:** emoji ve markdown seslendirmeden önce temizleniyor. Aynı cümleler (açılış selamı gibi) sunucuda önbellekten veriliyor, böylece ücretli sağlayıcıda kredi harcanmıyor. Sunucu sesi alınamazsa tarayıcının Türkçe sesine düşülüyor.

## Gizlilik ve sorumluluk

- Rabit **tanı aracı değildir**; öğretmenin gözlemine destek olur. Bulgular olasılık diliyle yazılır ve her biri dayandığı cevaba bağlıdır.
- Konuşmadan yazıya çevirinin hatası analize sızmasın diye her cevap öğretmen onayından geçer.
- API anahtarı yalnızca sunucuda tutulur. Demo sürümünde veri yalnızca tarayıcının localStorage'ında saklanır.
- Mesajlar analiz için OpenRouter üzerinden model sağlayıcısına gönderilir; üretim sürümünde ebeveyn onayı ve veri işleme sözleşmesi gerekir.
- Ses kayıtları yalnızca yazıya çevrilmek için Groq'a gönderilir, saklanmaz. Tavşanın yanıt metni seslendirme sağlayıcısına gider.

## Lisans

[MIT](LICENSE)
