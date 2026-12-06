import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { ChatModelSchema, MAX_REPLY_CHARS, normalizeChat, type ChatModelOutput } from "../lib/chat/reply.ts";

const out = (change: Partial<ChatModelOutput>): ChatModelOutput => ({ intent: "chat", mentionsManual: false, reply: null, ...change });

describe("chat replies", () => {
  test("small talk keeps its short reply, tidied", () => {
    assert.deepEqual(normalizeChat(out({ reply: "  I'm good,   thanks!\nHow are you? " })), {
      intent: "chat",
      mentionsManual: false,
      reply: "I'm good, thanks! How are you?",
    });
  });

  test("a reply that is not small talk makes the message off topic", () => {
    const offTopic = { intent: "off_topic", mentionsManual: false, reply: null };
    assert.deepEqual(normalizeChat(out({ reply: "```python\nlst[::-1]\n```" })), offTopic, "code fence");
    assert.deepEqual(normalizeChat(out({ reply: "Here you go: def rev(l): return l[::-1]" })), offTopic, "code");
    assert.deepEqual(normalizeChat(out({ reply: "For the cake:\n1. Whisk the eggs\n2. Add the flour" })), offTopic, "a numbered recipe");
    assert.deepEqual(normalizeChat(out({ reply: "a".repeat(MAX_REPLY_CHARS + 1) })), offTopic, "too long");
    assert.deepEqual(normalizeChat(out({ reply: "   " })), offTopic, "empty");
  });

  test("other intents never carry a reply", () => {
    for (const intent of ["food", "manual", "exercise", "score", "medical", "off_topic"] as const) {
      assert.equal(normalizeChat(out({ intent, reply: "Recipe: flour, sugar, eggs…" })).reply, null, intent);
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
