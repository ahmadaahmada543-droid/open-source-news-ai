export const SOURCE_LICENSES = {
  github: "Repository license; verify each repository",
  wikipedia: "CC BY-SA 4.0",
  stackexchange: "CC BY-SA 4.0",
  arxiv: "Varies by article",
  hackernews: "Public API; text may have individual licenses"
};

async function fetchJson(url) {
  const response = await fetch(url, { headers: { "User-Agent": "open-source-news-ai/0.2" } });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
  return response.json();
}

export async function collectWikipedia(query, limit = 5) {
  const language = /[\u0600-\u06FF]/.test(query) ? "ar" : "en";
  const params = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: query,
    gsrlimit: String(limit),
    prop: "extracts|info",
    exintro: "1",
    explaintext: "1",
    inprop: "url",
    format: "json",
    origin: "*"
  });
  const data = await fetchJson(`https://${language}.wikipedia.org/w/api.php?${params}`);
  return Object.values(data.query?.pages || {}).map((page) => ({
    id: `wiki:${page.pageid}`,
    title: page.title,
    text: page.extract || "",
    url: page.fullurl,
    source: "wikipedia",
    license: SOURCE_LICENSES.wikipedia
  }));
}

export async function collectStackExchange(query, limit = 5) {
  const params = new URLSearchParams({
    key: process.env.STACKEXCHANGE_API_KEY || "",
    site: "stackoverflow",
    intitle: query,
    order: "desc",
    sort: "votes",
    filter: "withbody",
    pagesize: String(limit)
  });
  const data = await fetchJson(`https://api.stackexchange.com/2.3/search/advanced?${params}`);
  return (data.items || []).map((item) => ({
    id: `so:${item.question_id}`,
    title: item.title,
    text: item.body || item.title,
    url: `https://stackoverflow.com/questions/${item.question_id}`,
    source: "stackexchange",
    license: SOURCE_LICENSES.stackexchange
  }));
}

export async function collectArxiv(query, limit = 5) {
  const params = new URLSearchParams({
    search_query: `all:${query}`,
    start: "0",
    max_results: String(limit),
    sortBy: "submittedDate",
    sortOrder: "descending"
  });
  const response = await fetch(`https://export.arxiv.org/api/query?${params}`, {
    headers: { "User-Agent": "open-source-news-ai/0.2" }
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} from arXiv`);
  const xml = await response.text();
  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((match) => match[1]);
  return entries.map((entry, index) => {
    const title = entry.match(/<title>([\s\S]*?)<\/title>/)?.[1].replace(/\s+/g, " ").trim() || `arXiv ${index}`;
    const summary = entry.match(/<summary>([\s\S]*?)<\/summary>/)?.[1].replace(/\s+/g, " ").trim() || "";
    const url = entry.match(/<id>([\s\S]*?)<\/id>/)?.[1].trim() || "";
    return {
      id: `arxiv:${url}`,
      title,
      text: summary,
      url,
      source: "arxiv",
      license: SOURCE_LICENSES.arxiv
    };
  });
}

export async function collectHackerNews(limit = 5) {
  const ids = await fetchJson("https://hacker-news.firebaseio.com/v0/topstories.json");
  const stories = await Promise.all(
    ids.slice(0, limit).map(async (id) => fetchJson(`https://hacker-news.firebaseio.com/v0/item/${id}.json`))
  );
  return stories.filter(Boolean).map((item) => ({
    id: `hn:${item.id}`,
    title: item.title || "",
    text: item.text || item.title || "",
    url: item.url || `https://news.ycombinator.com/item?id=${item.id}`,
    source: "hackernews",
    license: SOURCE_LICENSES.hackernews
  }));
}
