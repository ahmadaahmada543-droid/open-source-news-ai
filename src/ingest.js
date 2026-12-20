import { searchRepositories } from "./github.js";
import { collectArxiv, collectHackerNews, collectStackExchange, collectWikipedia } from "./sources.js";
import { appendCorpus } from "./store.js";

const query = process.argv.slice(2).join(" ").trim();
if (!query) {
  console.error("Usage: npm run ingest -- <topic>");
  process.exit(1);
}

const results = await Promise.allSettled([
  collectWikipedia(query, 5),
  collectStackExchange(query, 5),
  collectArxiv(query, 5),
  collectHackerNews(5),
  searchRepositories(query)
]);
const [wiki, stack, arxiv, hn, github] = results.map((result) =>
  result.status === "fulfilled" ? result.value : []
);

const githubRecords = github.map((item) => ({
  id: `github:${item.title}`,
  title: item.title,
  text: item.description || "",
  url: item.url,
  source: "github",
  license: "Repository license; verify each repository"
}));

let total = 0;
for (const records of [wiki, stack, arxiv, hn, githubRecords]) {
  total += await appendCorpus(records);
}
console.log(JSON.stringify({ query, added: total }));
