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

export const GREETING_REPLY = 'İyiyim, teşekkürler! Bugün ne yediğini yazarsan kaydedebilirim.';

const GREETING = /^(merhaba|selam|selamlar|slm|hey|günaydın|iyi (akşamlar|geceler|günler)|nasılsın|naber|nbr|ne haber|teşekkür|teşekkürler|sağ ?ol|eyvallah|görüşürüz)/;

/** Without the server (or when it fails): greetings get a fixed reply, anything else is read as a meal. */
export function classifyLocally(text: string): Classified {
  const greeting = GREETING.test(text.trim().toLocaleLowerCase('tr'));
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
