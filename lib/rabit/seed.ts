import type { Answer, Assessment, Observation, Question, Student } from "./types";

export interface RabitDb {
  students: Student[];
  questions: Question[];
  answers: Answer[];
  observations: Observation[];
  assessments: Assessment[];
}

/** Exploration questions the mock asks once a student's planned questions run out. */
export const EXPLORE_BANK = [
  "Bugün seni en çok ne güldürdü?",
  "Teneffüste en sevdiğin oyun hangisi?",
  "Okulda kendini en rahat hissettiğin yer neresi?",
  "Bir sihirli gücün olsaydı ne yapardın?",
  "Dün akşam evde neler yaptın?",
  "Sınıfta kiminle oturmayı seversin?",
  "Seni üzen bir şey olduğunda ne yaparsın?",
  "Hafta sonu ne yapmak istersin?",
];

const CLASS_ID = "2-B";

/** Sample class for the pitch. Built relative to `now` so the dates always look fresh. */
export function seedDb(now = Date.now()): RabitDb {
  const at = (daysAgo: number, minutes = 0) => new Date(now - daysAgo * 86_400_000 + minutes * 60_000).toISOString();

  const students: Student[] = [
    { id: "s-ela", name: "Ela", age: 7, classId: CLASS_ID, avatar: "🦊" },
    { id: "s-can", name: "Can", age: 8, classId: CLASS_ID, avatar: "🐻" },
    { id: "s-defne", name: "Defne", age: 7, classId: CLASS_ID, avatar: "🐼" },
    { id: "s-mert", name: "Mert", age: 9, classId: CLASS_ID, avatar: "🐯" },
  ];

  const q = (id: string, studentId: string, text: string, kind: Question["kind"], day: number, reason?: string): Question => ({
    id,
    studentId,
    text,
    kind,
    reason,
    createdAt: at(day),
  });

  const questions: Question[] = [
    // Ela: three days of answers; the follow-ups revisit what she said about recess.
    q("q-ela-1", "s-ela", "Merhaba Ela! Bugün okulda neler yaptın?", "explore", 3),
    q("q-ela-2", "s-ela", "Teneffüste en çok ne yapmayı seversin?", "explore", 3),
    q("q-ela-3", "s-ela", "Evde seni en çok ne mutlu eder?", "explore", 2),
    q("q-ela-4", "s-ela", "Geçen sefer teneffüsten bahsetmiştin. Bugün teneffüs nasıl geçti?", "followup", 1,
      "Önceki cevapta teneffüste oyunlara alınmadığını anlatmıştı; durumun sürüp sürmediğini nazikçe yokluyor."),
    q("q-ela-5", "s-ela", "Akşamları yatmadan önce neler düşünürsün?", "explore", 1,
      "Uyku temasını yönlendirmeden açmak için."),
    q("q-ela-6", "s-ela", "Bugün seni gülümseten bir şey oldu mu?", "explore", 0),
    q("q-ela-7", "s-ela", "Sınıfta kiminle oturmayı seversin?", "followup", 0,
      "Arkadaşlık temasında kimlerle yakın olduğunu anlamak için."),
    q("q-ela-8", "s-ela", "Minnoş bugün ne yaptı?", "followup", 0,
      "Evcil hayvanından söz ederken daha neşeli görünüyordu; olumlu bir konuyla kapanış."),
    // Can: one session, all approved, nothing worrying.
    q("q-can-1", "s-can", "Merhaba Can! Bugün okulda neler yaptın?", "explore", 2),
    q("q-can-2", "s-can", "Teneffüste en çok ne yapmayı seversin?", "explore", 2),
    q("q-can-3", "s-can", "Bir sihirli gücün olsaydı ne yapardın?", "explore", 0),
    // Mert: one pending answer today.
    q("q-mert-1", "s-mert", "Merhaba Mert! Bugün okulda neler yaptın?", "explore", 0),
  ];

  const a = (
    id: string,
    questionId: string,
    studentId: string,
    transcript: string,
    status: Answer["status"],
    day: number,
    signal?: Answer["signal"],
  ): Answer => ({
    id,
    questionId,
    studentId,
    transcript,
    status,
    createdAt: at(day, 2),
    reviewedAt: status === "pending" ? undefined : at(day, 40),
    signal,
  });

  const answers: Answer[] = [
    a("a-ela-1", "q-ela-1", "s-ela", "resim yaptık ama canım sıkıldı biraz", "approved", 3, { emotion: "sad", valence: -0.3 }),
    a("a-ela-2", "q-ela-2", "s-ela", "teneffüste kimse benimle oynamadı. hep zeynep ile defne oynuyor beni almıyorlar", "approved", 3, {
      emotion: "lonely",
      valence: -0.7,
    }),
    a("a-ela-3", "q-ela-3", "s-ela", "kedim minnoş! akşam onunla oynuyorum çok tatlı", "approved", 2, { emotion: "happy", valence: 0.8 }),
    a("a-ela-4", "q-ela-4", "s-ela", "bankta oturdum yine. dün de böyleydi", "approved", 1, { emotion: "sad", valence: -0.6 }),
    a("a-ela-5", "q-ela-5", "s-ela", "bazen okula gitmeyi düşününce uyuyamıyorum ama minnoş yanımda yatıyor", "approved", 1, {
      emotion: "anxious",
      valence: -0.5,
    }),
    // Speech-to-text heard the room, not the child: the teacher threw it out.
    a("a-ela-6", "q-ela-6", "s-ela", "İzlediğiniz için teşekkürler", "rejected", 0),
    a("a-ela-7", "q-ela-7", "s-ela", "defne ile ama o da bazen zeynep le oturuyo", "suspicious", 0),
    a("a-ela-8", "q-ela-8", "s-ela", "minnoş bugün ipimi kaptı kaçtı çok güldüm", "pending", 0),
    a("a-can-1", "q-can-1", "s-can", "matematikte toplama yaptık ben hepsini bildim", "approved", 2, { emotion: "happy", valence: 0.6 }),
    a("a-can-2", "q-can-2", "s-can", "futbol oynuyoruz emirle kaleci oluyorum", "approved", 2, { emotion: "excited", valence: 0.7 }),
    a("a-can-3", "q-can-3", "s-can", "uçardım ve dedemin köyüne giderdim", "pending", 0),
    a("a-mert-1", "q-mert-1", "s-mert", "beden dersinde düştüm dizim kanadı ama ağlamadım", "pending", 0),
  ];

  const observations: Observation[] = [
    {
      id: "o-ela-1",
      studentId: "s-ela",
      text: "Son iki teneffüste kitaplık köşesinde tek başına oturdu. Derste katılımı normal.",
      createdAt: at(1, 120),
    },
    {
      id: "o-can-1",
      studentId: "s-can",
      text: "Takım oyunlarında liderlik ediyor, arkadaşlarıyla uyumlu.",
      createdAt: at(2, 200),
    },
  ];

  const assessments: Assessment[] = [
    {
      studentId: "s-ela",
      summary:
        "Ela, birkaç gündür teneffüslerde oyunlara alınmadığını anlatıyor; öğretmen gözlemi de son teneffüslerde tek başına oturduğunu not etmiş. Kedisi Minnoş'tan söz ederken belirgin biçimde daha neşeli görünüyor. Okul düşüncesinin bazı geceler uykusunu etkilediğini söyledi.",
      patterns: [
        {
          level: "attention",
          text: "Teneffüslerde oyunlara dahil edilmediğini iki farklı günde anlattı. Dışlanmış hissediyor olabilir; belki de arkadaş grubunda oyunlar değişmiştir.",
          evidence: ["a-ela-2", "a-ela-4"],
        },
        {
          level: "watch",
          text: "Okulu düşününce bazı geceler uyumakta zorlandığını söyledi. Okulla ilgili bir kaygı olabilir; o haftaya özgü de olabilir.",
          evidence: ["a-ela-5"],
        },
      ],
      themes: [
        { name: "Arkadaşlık / dışlanma", count: 3 },
        { name: "Okul", count: 3 },
        { name: "Evcil hayvan", count: 2 },
        { name: "Uyku", count: 1 },
      ],
      nextStep:
        "Bir sonraki oturumda Rabit, Ela'nın teneffüste kimlerle oynamak istediğini yönlendirmeden soracak. Teneffüste ona bir oyunda rol vermeyi deneyebilirsiniz.",
      openQuestions: [
        "Teneffüste en çok hangi oyunu oynamak istiyor, kimlerle?",
        "Okulda kendini en rahat hissettiği an hangisi?",
        "Minnoş'la vakit geçirmek ona neler hissettiriyor?",
      ],
      model: "meta/muse-glimmer-30b",
      updatedAt: at(1, 130),
    },
    {
      studentId: "s-can",
      summary:
        "Can, derslerden ve teneffüste arkadaşlarıyla oynadığı futboldan keyifle söz ediyor. Öğretmen gözlemi de takım oyunlarında uyumlu olduğunu not etmiş.",
      patterns: [],
      themes: [
        { name: "Spor / oyun", count: 1 },
        { name: "Ders başarısı", count: 1 },
      ],
      nextStep: "Rabit yeni konular keşfetmeye devam edecek; şu an takip gerektiren bir konu görünmüyor.",
      openQuestions: ["Futbol dışında hangi oyunlardan hoşlanıyor?"],
      model: "meta/muse-glimmer-30b",
      updatedAt: at(2, 210),
    },
  ];

  return { students, questions, answers, observations, assessments };
}
