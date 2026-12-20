import test from "node:test";
import assert from "node:assert/strict";
import { chatFallback } from "../src/chat.js";

test("answers Arabic greetings", () => {
  assert.match(chatFallback("مرحبا"), /أهلاً/);
});

test("answers English greetings", () => {
  assert.match(chatFallback("hello"), /Hello/);
});

test("does not claim a live gold quote", () => {
  assert.match(chatFallback("كم سعر الذهب؟"), /مصدراً سوقياً حيّاً/);
});
