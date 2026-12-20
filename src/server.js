import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getLatestRepositories, searchIssues, searchRepositories } from "./github.js";
import { createAnswer } from "./answer.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, "../public");
const port = Number(process.env.PORT || 3000);

function sendJson(response, status, value) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(value));
}

function urlParams(request) {
  return new URL(request.url, `http://${request.headers.host}`).searchParams;
}

async function handleApi(request, response, pathname) {
  try {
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
  if (pathname.startsWith("/api/")) return handleApi(request, response, pathname);
  if (await serveStatic(response, pathname)) return;
  sendJson(response, 404, { error: "Not found" });
});

server.listen(port, () => {
  console.log(`Open-source news AI listening on http://localhost:${port}`);
});
