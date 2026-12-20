import test from "node:test";
import assert from "node:assert/strict";
import { createAnswer } from "../src/answer.js";

test("returns an Arabic answer and ranked sources", () => {
  const result = createAnswer("كيف أبني نموذج ذكاء اصطناعي؟", [{
    title: "ai-framework",
    description: "Tools for building AI models",
    url: "https://github.com/example/ai-framework"
  }]);

  assert.equal(result.language, "ar");
  assert.match(result.answer, /مصادر مفتوحة/);
  assert.equal(result.sources.length, 1);
});

test("returns an English answer", () => {
  const result = createAnswer("How to build a chatbot?", [{
    title: "chatbot-framework",
    description: "An open-source chatbot framework",
    url: "https://github.com/example/chatbot-framework"
  }]);

  assert.equal(result.language, "en");
  assert.match(result.answer, /public sources/);
});

test("handles no sources", () => {
  const result = createAnswer("Unknown topic", []);
  assert.equal(result.sources.length, 0);
});
