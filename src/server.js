import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getLatestRepositories, searchIssues, searchRepositories } from "./github.js";
import { createAnswer } from "./answer.js";
import { askOllama } from "./ollama.js";
import { loadCorpus, searchCorpus } from "./store.js";
import { collectArxiv, collectHackerNews, collectStackExchange, collectWikipedia } from "./sources.js";
import { appendCorpus } from "./store.js";
import { chatFallback } from "./chat.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, "../public");
const port = Number(process.env.PORT || 3000);

function sendJson(response, status, value) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
  });
  response.end(JSON.stringify(value));
}

function urlParams(request) {
  return new URL(request.url, `http://${request.headers.host}`).searchParams;
}

function authorized(request) {
  const expected = process.env.OPEN_SOURCE_AI_API_KEY;
  if (!expected) return true;
  const header = request.headers.authorization || "";
  return header === `Bearer ${expected}`;
}

async function handleApi(request, response, pathname) {
  try {
    if (pathname === "/v1/chat/completions") {
      if (request.method !== "POST") return sendJson(response, 405, { error: "Method not allowed" });
      if (!authorized(request)) return sendJson(response, 401, { error: "Invalid API key" });
      let body = "";
      for await (const chunk of request) body += chunk;
      const payload = JSON.parse(body || "{}");
      const messages = Array.isArray(payload.messages) ? payload.messages : [];
      const question = [...messages].reverse().find((message) => message.role === "user")?.content || "";
      if (!question) return sendJson(response, 400, { error: "messages must include a user prompt" });
      const sources = searchCorpus(question, await loadCorpus(), 5);
      let answer;
      try {
        answer = await askOllama(question, sources);
      } catch {
        answer = chatFallback(question);
      }
      if (payload.stream) {
        response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
        response.end(answer);
        return;
      }
      return sendJson(response, 200, {
        id: `chatcmpl-${Date.now()}`,
        object: "chat.completion",
        model: process.env.OLLAMA_MODEL || "qwen-code",
        choices: [{ index: 0, message: { role: "assistant", content: answer }, finish_reason: "stop" }]
      });
    }
    if (pathname === "/api/chat") {
      const params = urlParams(request);
      const question = (params.get("q") || "").trim();
      if (!question) return sendJson(response, 400, { error: "q is required" });
      const sources = searchCorpus(question, await loadCorpus(), 5);
      try {
        const answer = await askOllama(question, sources);
        return sendJson(response, 200, { answer, sources, model: process.env.OLLAMA_MODEL || "qwen2.5-coder:3b" });
      } catch {
        return sendJson(response, 200, {
          answer: chatFallback(question),
          sources,
          model: "built-in-chat"
        });
      }
    }
    if (pathname === "/api/news") {
      const params = urlParams(request);
      const items = await getLatestRepositories(params.get("language") || "");
      return sendJson(response, 200, { items });
    }
    if (pathname === "/api/search") {
      const params = urlParams(request);
      const query = (params.get("q") || "").trim();
      if (!query) return sendJson(response, 400, { error: "q is required" });
      const [repositories, issues] = await Promise.all([
        searchRepositories(query, params.get("repo_language") || ""),
        searchIssues(query)
      ]);
      return sendJson(response, 200, { items: [...repositories, ...issues] });
    }
    if (pathname === "/api/answer") {
      const params = urlParams(request);
      const question = (params.get("q") || "").trim();
      if (!question) return sendJson(response, 400, { error: "q is required" });
      const [repositories, issues] = await Promise.all([
        searchRepositories(question),
        searchIssues(question)
      ]);
      return sendJson(response, 200, createAnswer(question, [...repositories, ...issues]));
    }
    if (pathname === "/api/rag") {
      const params = urlParams(request);
      const question = (params.get("q") || "").trim();
      if (!question) return sendJson(response, 400, { error: "q is required" });
      const sources = searchCorpus(question, await loadCorpus(), 5);
      if (!sources.length) return sendJson(response, 200, { answer: "No indexed sources found. Run npm run ingest -- <topic>.", sources });
      try {
        const answer = await askOllama(question, sources);
        return sendJson(response, 200, { answer, sources, model: process.env.OLLAMA_MODEL || "qwen2.5:7b" });
      } catch (error) {
        const fallback = createAnswer(question, sources);
        return sendJson(response, 200, {
          answer: `${fallback.answer} Ollama is not running locally; install it and run ollama pull qwen2.5:7b to enable a generative answer.`,
          sources,
          model: "extractive-fallback"
        });
      }
    }
    if (request.method === "POST" && pathname === "/api/ingest") {
      let body = "";
      for await (const chunk of request) body += chunk;
      const { query } = JSON.parse(body || "{}");
      if (!query) return sendJson(response, 400, { error: "query is required" });
      const results = await Promise.allSettled([
        collectWikipedia(query),
        collectStackExchange(query),
        collectArxiv(query),
        collectHackerNews(),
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
      let added = 0;
      for (const records of [wiki, stack, arxiv, hn, githubRecords]) {
        added += await appendCorpus(records);
      }
      return sendJson(response, 200, { query, added });
    }
    return sendJson(response, 404, { error: "API endpoint not found" });
  } catch (error) {
    return sendJson(response, 502, { error: error.message });
  }
}

async function serveStatic(response, pathname) {
  const fileName = pathname === "/" ? "index.html" : pathname.slice(1);
  const filePath = path.resolve(publicDir, fileName);
  if (!filePath.startsWith(publicDir)) return false;
  try {
    const content = await fs.readFile(filePath);
    const type = fileName.endsWith(".js") ? "text/javascript"
      : fileName.endsWith(".css") ? "text/css"
      : "text/html; charset=utf-8";
    response.writeHead(200, { "Content-Type": type });
    response.end(content);
    return true;
  } catch {
    return false;
  }
}

const server = http.createServer(async (request, response) => {
  const pathname = new URL(request.url, "http://localhost").pathname;
  if (request.method === "OPTIONS") {
    response.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
    });
    return response.end();
  }
  if (pathname.startsWith("/api/") || pathname.startsWith("/v1/")) return handleApi(request, response, pathname);
  if (await serveStatic(response, pathname)) return;
  sendJson(response, 404, { error: "Not found" });
});

server.listen(port, () => {
  console.log(`Open-source news AI listening on http://localhost:${port}`);
});
