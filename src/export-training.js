import fs from "node:fs/promises";
import { loadCorpus } from "./store.js";

const records = await loadCorpus();
const data = records
  .filter((record) => record.text && record.text.trim())
  .map((record) => ({
    instruction: `Answer about ${record.title} using verifiable open-source information.`,
    input: "",
    output: `${record.text}\n\nSource: ${record.url}\nLicense: ${record.license || "Verify before use"}`
  }));

await fs.mkdir("data", { recursive: true });
await fs.writeFile("data/training.jsonl", `${data.map((record) => JSON.stringify(record)).join("\n")}\n`);
console.log(JSON.stringify({ exported: data.length, path: "data/training.jsonl" }));
