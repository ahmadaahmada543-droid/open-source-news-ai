import test from "node:test";
import assert from "node:assert/strict";
import { chatFallback } from "../src/chat.js";
import { cleanModelAnswer } from "../src/ollama.js";

test("answers Arabic greetings", () => {
  assert.match(chatFallback("مرحبا"), /أهلاً/);
});

test("answers English greetings", () => {
  assert.match(chatFallback("hello"), /Hello/);
});

test("does not claim a live gold quote", () => {
  assert.match(chatFallback("كم سعر الذهب؟"), /مصدراً سوقياً حيّاً/);
});

test("removes repeated model sentences", () => {
  const result = cleanModelAnswer("عذراً، أحتاج مساعدتك. عذراً، أحتاج مساعدتك.");
  assert.equal(result, "عذراً، أحتاج مساعدتك.");
});

test("preserves code fences and code line breaks", () => {
  const result = cleanModelAnswer("```python\ndef hello():\n    print('hi')\n```");
  assert.equal(result, "```python\ndef hello():\n    print('hi')\n```");
});
