import fs from "node:fs/promises";
import path from "node:path";

export const DATA_DIR = path.resolve(process.cwd(), "data");
export const CORPUS_PATH = path.join(DATA_DIR, "corpus.jsonl");

export async function loadCorpus() {
  try {
    const content = await fs.readFile(CORPUS_PATH, "utf8");
    return content.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

export async function appendCorpus(records) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const existing = await loadCorpus();
  const seen = new Set(existing.map((record) => record.id));
  const unique = records.filter((record) => record.id && !seen.has(record.id));
  if (unique.length) {
    await fs.appendFile(CORPUS_PATH, `${unique.map((record) => JSON.stringify(record)).join("\n")}\n`);
  }
  return unique.length;
}

function normalize(value) {
  return value.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ");
}

export function searchCorpus(query, corpus, limit = 5) {
  const terms = new Set(normalize(query).split(/\s+/).filter((term) => term.length > 2));
  return corpus
    .map((record) => {
      const haystack = normalize(`${record.title} ${record.text}`);
      let hits = 0;
      for (const term of terms) if (haystack.includes(term)) hits++;
      return { record, score: terms.size ? hits / terms.size : 0 };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ record, score }) => ({ ...record, relevance: Number(score.toFixed(2)) }));
}
