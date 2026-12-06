import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { ChatModelSchema, MAX_REPLY_CHARS, normalizeChat, type ChatModelOutput } from "../lib/chat/reply.ts";

const out = (change: Partial<ChatModelOutput>): ChatModelOutput => ({ intent: "chat", mentionsManual: false, reply: null, ...change });

describe("chat replies", () => {
  test("small talk keeps its short reply, tidied", () => {
    assert.deepEqual(normalizeChat(out({ reply: "  İyiyim,   teşekkürler!\nSen nasılsın? " })), {
      intent: "chat",
      mentionsManual: false,
      reply: "İyiyim, teşekkürler! Sen nasılsın?",
    });
  });

  test("a reply that is not small talk makes the message off topic", () => {
    const offTopic = { intent: "off_topic", mentionsManual: false, reply: null };
    assert.deepEqual(normalizeChat(out({ reply: "```python\nlst[::-1]\n```" })), offTopic, "code fence");
    assert.deepEqual(normalizeChat(out({ reply: "Şöyle yaparsın: def ters(l): return l[::-1]" })), offTopic, "code");
    assert.deepEqual(normalizeChat(out({ reply: "Kek için:\n1. Yumurtaları çırp\n2. Unu ekle" })), offTopic, "a numbered recipe");
    assert.deepEqual(normalizeChat(out({ reply: "a".repeat(MAX_REPLY_CHARS + 1) })), offTopic, "too long");
    assert.deepEqual(normalizeChat(out({ reply: "   " })), offTopic, "empty");
  });

  test("other intents never carry a reply", () => {
    for (const intent of ["food", "manual", "exercise", "score", "medical", "off_topic"] as const) {
      assert.equal(normalizeChat(out({ intent, reply: "Tarif: un, şeker, yumurta…" })).reply, null, intent);
    }
  });

  test("mentionsManual only goes with a meal", () => {
    assert.equal(normalizeChat(out({ intent: "food", mentionsManual: true })).mentionsManual, true);
    assert.equal(normalizeChat(out({ intent: "manual", mentionsManual: true })).mentionsManual, false);
  });

  test("the schema refuses an intent it does not know", () => {
    assert.ok(ChatModelSchema.safeParse(out({ intent: "food" })).success);
    assert.ok(!ChatModelSchema.safeParse({ intent: "recipe", mentionsManual: false, reply: null }).success);
  });
});
