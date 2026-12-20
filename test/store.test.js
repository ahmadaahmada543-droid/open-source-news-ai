import test from "node:test";
import assert from "node:assert/strict";
import { searchCorpus } from "../src/store.js";

test("searchCorpus ranks matching records", () => {
  const corpus = [
    { id: "1", title: "Arabic chatbot", text: "Natural language assistant" },
    { id: "2", title: "Database guide", text: "SQL and indexes" }
  ];
  const result = searchCorpus("chatbot natural language", corpus);
  assert.equal(result[0].id, "1");
});

test("searchCorpus ignores unrelated records", () => {
  const result = searchCorpus("quantum database", [
    { id: "1", title: "Cooking guide", text: "Recipes" }
  ]);
  assert.equal(result.length, 0);
});
