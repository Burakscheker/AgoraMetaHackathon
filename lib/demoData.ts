import type { Analysis } from "./schema";
import type { ChatMessage, ChildProfile } from "./types";

/** Sample session for the pitch: loads instantly, without calling the model. */
export const demoProfile: ChildProfile = { name: "Ela", age: 7 };

type DemoMessage = Pick<ChatMessage, "role" | "text">;

export const demoMessages: DemoMessage[] = [
  { role: "bunny", text: "Merhaba Ela! Ben Pamuk 🐰 Bugün nasılsın?" },
  { role: "child", text: "iyiyim ama okulda canım sıkıldı" },
  { role: "bunny", text: "Canının sıkılmasına üzüldüm. Okulda ne oldu, anlatmak ister misin?" },
  { role: "child", text: "teneffüste kimse benimle oynamadı. hep zeynep ile defne oynuyor beni almıyorlar" },
  { role: "bunny", text: "Seni oyuna almamaları çok üzücü olmalı 🥺 O sırada sen ne yaptın?" },
  { role: "child", text: "bankta oturdum. dün de böyleydi" },
  {
    role: "bunny",
    text: "Tek başına oturmak zor bir duygu. Yanında olsaydım uzun kulaklarımla sana sarılırdım! En çok hangi oyunu seversin?",
  },
  { role: "child", text: "saklambaç. ama kimse oynamazsa oynayamıyorum" },
  { role: "bunny", text: "Saklambaç çok eğlenceli! Peki evde seni en çok ne mutlu eder?" },
  { role: "child", text: "kedim minnoş! akşam onunla oynuyorum çok tatlı" },
  { role: "bunny", text: "Minnoş'u çok sevdiğin belli! 🐱 Minnoş en çok ne yapmayı sever?" },
  {
    role: "child",
    text: "ip kovalamayı. bazen gece okula gitmeyi düşününce uyuyamıyorum ama minnoş yanımda yatıyor",
  },
  {
    role: "bunny",
    text: "Minnoş'un yanında olması ne güzel. Okulu düşününce için sıkılıyorsa bunu annene ya da öğretmenine anlatmak ister misin?",
  },
  { role: "child", text: "belki anneme söylerim" },
  { role: "bunny", text: "Bu çok cesurca bir fikir Ela! 💕 Ben her zaman buradayım, ne zaman istersen konuşuruz." },
];

export const demoAnalysis: Analysis = {
  messages: [
    { index: 0, emotion: "sad", valence: -0.3, intensity: 0.4 },
    { index: 1, emotion: "lonely", valence: -0.7, intensity: 0.75 },
    { index: 2, emotion: "sad", valence: -0.6, intensity: 0.6 },
    { index: 3, emotion: "sad", valence: -0.4, intensity: 0.5 },
    { index: 4, emotion: "happy", valence: 0.8, intensity: 0.7 },
    { index: 5, emotion: "anxious", valence: -0.5, intensity: 0.6 },
    { index: 6, emotion: "calm", valence: 0.2, intensity: 0.3 },
  ],
  overallMood: "lonely",
  wellbeingScore: 42,
  themes: [
    { name: "Arkadaşlık / dışlanma", count: 3 },
    { name: "Okul", count: 3 },
    { name: "Evcil hayvan", count: 2 },
    { name: "Uyku", count: 1 },
  ],
  concerns: [
    {
      level: "attention",
      reason:
        "Teneffüslerde birkaç gündür oyunlara dahil edilmediğini anlatıyor. Dışlanmış hissediyor olabilir; belki de arkadaş grubunda oyunlar değişmiştir.",
      evidenceQuote: "teneffüste kimse benimle oynamadı",
    },
    {
      level: "watch",
      reason:
        "Okulu düşününce gece uyumakta zorlandığını anlattı. Okulla ilgili bir kaygı olabilir; belki de o geceye özgü bir şeydir.",
      evidenceQuote: "bazen gece okula gitmeyi düşününce uyuyamıyorum",
    },
  ],
  summary:
    "Ela, teneffüslerde oyunlara alınmadığını ve bunun birkaç gündür böyle olduğunu anlattı. Kedisi Minnoş'tan söz ederken daha neşeli görünüyordu. Okul düşüncesinin bazı geceler uykusunu etkilediğini söyledi; konuşmanın sonunda annesiyle paylaşmaya açık gibiydi.",
  openQuestions: [
    "Teneffüste en çok hangi oyunu oynamak istiyor, kimlerle?",
    "Minnoş'la vakit geçirmek ona neler hissettiriyor?",
    "Okulda kendini en rahat hissettiği an hangisi?",
  ],
  suggestionsForAdult: [
    "Akşam sakin bir anda, yargılamadan teneffüslerin nasıl geçtiğini merakla sorabilirsiniz; 'Pamuk'a anlattığını duydum' demek yerine kendi sözleriyle anlatmasına alan açabilirsiniz.",
    "Sevdiği oyunları bir sınıf arkadaşıyla oynayabileceği bir buluşma ayarlamayı deneyebilirsiniz.",
    "Bu his birkaç gün daha sürerse sınıf öğretmeniyle teneffüslerin nasıl geçtiğini konuşabilirsiniz.",
  ],
};
