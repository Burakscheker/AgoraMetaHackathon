import { apiPost, SERVER_URL } from '@/services/api';

/** What a chat message is, as server/app/api/chat-reply decides (server/lib/chat/reply.ts). */
export type ChatIntent = 'food' | 'manual' | 'exercise' | 'score' | 'chat' | 'medical' | 'unclear' | 'off_topic';

export interface Classified {
  intent: ChatIntent;
  /** A meal note that also gives sleep, water, steps, tobacco or alcohol. */
  mentionsManual: boolean;
  /** The model's short answer; only for small talk. */
  reply: string | null;
}

export const GREETING_REPLY = 'I’m good, thanks! Tell me what you ate today and I can log it.';

const GREETING_EN =
  /^(hi+|hello|hey|heya|hiya|yo|sup|howdy|good (morning|afternoon|evening|night)|how are (you|u)|how('s| is) it going|what'?s up|thanks|thank you|thx|ty|cheers|bye|goodbye|see (you|ya))(?=$|[\s,.!?])/;
const GREETING_TR = /^(merhaba|selam|selamlar|slm|günaydın|iyi (akşamlar|geceler|günler)|nasılsın|naber|nbr|ne haber|teşekkür|teşekkürler|sağ ?ol|eyvallah|görüşürüz)/;

/** Without the server (or when it fails): greetings get a fixed reply, anything else is read as a meal. */
export function classifyLocally(text: string): Classified {
  const t = text.trim().toLowerCase().replace(/[’`]/g, "'");
  const greeting = GREETING_EN.test(t) || GREETING_TR.test(t);
  return greeting ? { intent: 'chat', mentionsManual: false, reply: GREETING_REPLY } : { intent: 'food', mentionsManual: false, reply: null };
}

export async function classifyMessage(text: string): Promise<Classified> {
  if (!SERVER_URL) return classifyLocally(text);
  try {
    return await apiPost<Classified>('/chat-reply', { text });
  } catch {
    return classifyLocally(text);
  }
}
