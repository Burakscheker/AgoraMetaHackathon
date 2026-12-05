# 🐰 Pamuk: Çocuğun duygusal arkadaşı

**Case: A2, Health & Wellbeing** · Meta & YTU Startup House Student Hackathon 2026

Çocuklar duygularını yetişkinlere her zaman anlatamaz; ebeveynler ve okul psikolojik danışmanları ise sorunları çoğu zaman geç fark eder. **Pamuk**, çocuğun yazışarak gününü anlattığı sevimli bir peluş tavşandır. Arka planda Meta'nın **Muse Glimmer** modeli hem tavşanı konuşturur hem de çocuğun yanıtlarını analiz eder. Sonuçlar yetişkine ayrı bir **Supervisor Paneli**nde sunulur.

## Özellikler

**Çocuk ekranı**
- Göz kırpan, kulak sallayan, düşünürken sallanan, konuşurken zıplayan SVG peluş tavşan
- Yaşa göre uyarlanan, kısa ve sıcak Türkçe yanıtlar (harf harf yazılarak)
- Küçük çocuklar için hazır duygu düğmeleri (😊 😢 😠 😴 😟)
- Tavşanın yüz ifadesi, son analizde okunan duyguya göre değişir
- **Sesli konuşma:** yazamayan çocuk mikrofona dokunup konuşur, susunca kayıt kendiliğinden biter. Tavşan yanıtlarını sesli okur; ses aç/kapat ve "tekrar dinle" düğmeleri var

**Supervisor Paneli**
- Genel duygu durumu, iyi oluş skoru (0–100), mesaj sayısı, dikkat seviyesi
- Mesaj mesaj duygu seyri grafiği
- Tekrar eden temalar
- Dikkat gerektiren sinyaller: seviye (İzle / Dikkat / Acil), gerekçe ve çocuğun kendi cümlesinden alıntı
- Oturum özeti ve "bugün çocukla nasıl konuşabilirsiniz?" önerileri
- Her mesajın yanında duygu etiketiyle konuşma dökümü
- Çocuk adı/yaşı ayarı, demo verisi, oturumu sıfırlama

İki ekran arasında sağ üstteki tuşla geçilir.

## Çalıştırma

Gereksinim: Node.js 20+ ve bir API anahtarı: [OpenRouter](https://openrouter.ai/keys) (Muse Glimmer) ya da MVP için ücretsiz bir [Groq](https://console.groq.com/keys) anahtarı.

```bash
npm install
cp .env.example .env.local     # sonra OPENROUTER_API_KEY değerine anahtarı yazın
npm run dev
```

Uygulama http://localhost:3000 adresinde açılır. Anahtar olmadan da **Supervisor Paneli → Demo verisi yükle** ile hazır bir örnek oturum incelenebilir.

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
┌────────────── Tarayıcı (Next.js client) ──────────────┐
│  Çocuk ekranı  ⇄  [tuş]  ⇄  Supervisor Paneli          │
│        │      Zustand store + localStorage      ▲      │
└────────┼────────────────────────────────────────┼──────┘
         │ POST /api/chat                          │ analiz (JSON)
         │ POST /api/analyze  (paralel)            │
┌────────▼──────── Next.js Route Handlers ────────┴──────┐
│  Zod ile istek doğrulama → prompt oluşturma            │
│  lib/llm.ts → OpenRouter (Muse Glimmer) / Groq (MVP)    │
└────────────────────────────────────────────────────────┘
```

- **Next.js 16 (App Router) + TypeScript + Tailwind CSS 4**
- **Zustand** (localStorage'da kalıcı oturum), **Zod** (istek ve model çıktısı doğrulama), **Recharts** (grafik)
- Her çocuk mesajından sonra iki istek **paralel** gider: tavşanın yanıtı ve güncel analiz. Analiz gecikse bile sohbet akar; yalnızca en yeni analiz isteğinin sonucu yazılır.

| Klasör / dosya | Görev |
|---|---|
| `app/api/chat/route.ts` | Tavşan yanıtı |
| `app/api/analyze/route.ts` | Yapılandırılmış duygu analizi |
| `lib/llm.ts` | OpenAI uyumlu model istemcisi: sağlayıcı seçimi, model yedekleme, zaman aşımı, JSON ayıklama |
| `lib/prompts.ts` | Tavşan personası ve analist promptları |
| `lib/schema.ts` | Analiz şeması (Zod → JSON Schema), normalize etme |
| `lib/store.ts` | Uygulama durumu ve istek akışı |
| `app/api/transcribe/route.ts` | Çocuğun sesli mesajını yazıya çevirir (Groq Whisper) |
| `app/api/speak/route.ts` | Tavşanın yanıtını MP3'e çevirir (edge-tts / ElevenLabs) |
| `app/api/voice/route.ts` | Hangi ses özelliklerinin açık olduğunu söyler |
| `lib/voice/*` | Ses sağlayıcıları, mikrofon kaydı (sessizlikte otomatik durma), oynatma |
| `scripts/edge_tts_stdout.py` | edge-tts yardımcı betiği (MP3'ü stdout'a yazar) |
| `components/child/*` | Çocuk ekranı, tavşan, konuşma balonu, mikrofon düğmesi |
| `components/supervisor/*` | Panel kartları ve grafik |

## Model Usage

Ürünün hedef modeli **Meta Muse Glimmer** (`meta/muse-glimmer-30b`); OpenRouter'ın OpenAI uyumlu Chat Completions API'si üzerinden çağrılır.

| Kurulum | Sağlayıcı | Model |
|---|---|---|
| Hedef / üretim | OpenRouter | `meta/muse-glimmer-30b` |
| Hackathon MVP (ücretsiz anahtar) | Groq | `openai/gpt-oss-120b` (bulunamazsa `qwen/qwen3.8-27b`, `openai/gpt-oss-20b`) |

Sağlayıcı, anahtarın önekinden otomatik seçilir. İki kurulum da aynı promptları, aynı JSON şemasını ve aynı doğrulamayı kullanır, bu yüzden model değiştirmek kod değişikliği gerektirmez. Bir model hesapta yoksa istemci sıradakine geçer ve çalışanı hatırlar. Akıl yürütme modellerinde `reasoning_effort: low` ile yanıt süresi kısa tutulur.

Model iki ayrı rolde kullanılır:

### 1. Tavşan karakteri (`/api/chat`)
- Sistem promptu Pamuk'un kişiliğini, Türkçe konuşmasını ve **çocuğun yaşına göre** cümle uzunluğunu belirler (4–6 / 7–9 / 10–12 yaş).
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

- Pamuk **tanı aracı değildir**; yetişkinin gözlemine destek olur.
- API anahtarı yalnızca sunucuda tutulur. Oturum verisi bu sürümde yalnızca tarayıcının localStorage'ında saklanır.
- Mesajlar analiz için OpenRouter üzerinden model sağlayıcısına gönderilir; üretim sürümünde ebeveyn onayı ve veri işleme sözleşmesi gerekir.
- Ses kayıtları yalnızca yazıya çevrilmek için Groq'a gönderilir, saklanmaz. Tavşanın yanıt metni seslendirme sağlayıcısına gider.

## Lisans

[MIT](LICENSE)
