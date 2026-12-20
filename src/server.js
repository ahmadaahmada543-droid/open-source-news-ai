import crypto from "node:crypto";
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
import { cleanModelAnswer } from "./ollama.js";
import {
  authenticatePassword,
  clearSessionCookie,
  createApiKey,
  createSession,
  hasSession,
  isAuthenticated,
  listApiKeys,
  revokeApiKey,
  sessionCookie
} from "./auth.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, "../public");
const port = Number(process.env.PORT || 3000);

function sendJson(response, status, value, headers = {}) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    ...headers
  });
  response.end(JSON.stringify(value));
}

function urlParams(request) {
  return new URL(request.url, `http://${request.headers.host}`).searchParams;
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 1024 * 1024) throw new Error("Request body exceeds 1 MB");
  }
  return JSON.parse(body || "{}");
}

async function readChats() {
  const file = path.resolve(process.cwd(), "data/chats.json");
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

async function writeChats(chats) {
  const file = path.resolve(process.cwd(), "data/chats.json");
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(chats, null, 2), { mode: 0o600 });
  await fs.chmod(file, 0o600);
}

async function generateAnswer(question, history = []) {
  const normalized = question.trim().toLowerCase();
  if (/^(مرحبا|مرحبا بكم|اهلا|أهلا|السلام عليكم|hi|hello|hey)[!!.؟ ]*$/.test(normalized)) {
    const arabic = /[\u0600-\u06FF]/.test(question);
    return {
      answer: arabic
        ? "أهلاً بك! اسألني عن البرمجة، تصحيح الأخطاء، تصميم الأنظمة، الشبكات، أو الاستجابة للحوادث. يمكنك طلب كود بأي لغة برمجة."
        : "Hello! Ask me about programming, debugging, system design, networking, or incident response. I can help with code in many languages.",
      sources: [],
      model: "private-assistant"
    };
  }
  const programmingRequest = /\b(python|javascript|typescript|java|c#|c\+\+|c\b|rust|go|golang|php|ruby|swift|kotlin|html|css|sql|shell|bash|api|function|class|bug|debug|code|دالة|كود|برمج|بايثون|جافا|روست)\b/i.test(normalized);
  const sources = programmingRequest ? [] : searchCorpus(question, await loadCorpus(), 5);
  const answer = cleanModelAnswer(await askOllama(question, sources, undefined, history));
  return { answer, sources, model: process.env.OLLAMA_MODEL || "qwen-code" };
}

async function handleApi(request, response, pathname) {
  try {
    if (pathname === "/api/login" && request.method === "POST") {
      const { password } = await readJson(request);
      if (!authenticatePassword(password, request.socket.remoteAddress)) {
        return sendJson(response, 401, { error: "Invalid password" });
      }
      return sendJson(response, 200, { authenticated: true }, {
        "Set-Cookie": sessionCookie(request, createSession())
      });
    }
    if (pathname === "/api/session" && request.method === "GET") {
      return sendJson(response, 200, { authenticated: hasSession(request) });
    }
    if (pathname === "/api/logout" && request.method === "POST") {
      return sendJson(response, 200, { authenticated: false }, {
        "Set-Cookie": clearSessionCookie(request)
      });
    }
    if (!(await isAuthenticated(request))) {
      return sendJson(response, 401, { error: "Authentication required" });
    }
    if (pathname === "/v1/models" && request.method === "GET") {
      return sendJson(response, 200, {
        object: "list",
        data: [{ id: process.env.OLLAMA_MODEL || "qwen-code", object: "model", owned_by: "local" }]
      });
    }
    if (
      (pathname === "/api/keys" || pathname.startsWith("/api/keys/") ||
       pathname === "/api/chats" || pathname.startsWith("/api/chats/") ||
       pathname === "/api/ingest") && !hasSession(request)
    ) {
      return sendJson(response, 403, { error: "Owner session required" });
    }
    if (pathname === "/api/keys" && request.method === "GET") {
      return sendJson(response, 200, { keys: await listApiKeys() });
    }
    if (pathname === "/api/keys" && request.method === "POST") {
      const { name } = await readJson(request);
      return sendJson(response, 201, { key: await createApiKey(name) });
    }
    const revokeMatch = pathname.match(/^\/api\/keys\/([0-9a-f-]+)$/);
    if (revokeMatch && request.method === "DELETE") {
      const revoked = await revokeApiKey(revokeMatch[1]);
      return sendJson(response, revoked ? 200 : 404, { revoked });
    }
    if (pathname === "/api/chats" && request.method === "GET") {
      const chats = (await readChats())
        .map(({ id, title, updatedAt }) => ({ id, title, updatedAt }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return sendJson(response, 200, { chats });
    }
    if (pathname === "/api/chats" && request.method === "POST") {
      const chats = await readChats();
      const chat = {
        id: crypto.randomUUID(),
        title: "New chat",
        updatedAt: new Date().toISOString(),
        messages: []
      };
      chats.push(chat);
      await writeChats(chats);
      return sendJson(response, 201, { chat });
    }
    const chatRoute = pathname.match(/^\/api\/chats\/([0-9a-f-]+)(?:\/messages)?$/);
    if (chatRoute) {
      const chats = await readChats();
      const chat = chats.find((entry) => entry.id === chatRoute[1]);
      if (!chat) return sendJson(response, 404, { error: "Chat not found" });
      if (request.method === "GET" && pathname.endsWith("/messages")) {
        return sendJson(response, 200, { chat });
      }
      if (request.method === "POST" && pathname.endsWith("/messages")) {
        const { message } = await readJson(request);
        const question = String(message || "").trim();
        if (!question) return sendJson(response, 400, { error: "message is required" });
        const result = await generateAnswer(question, chat.messages);
        chat.messages.push(
          { role: "user", content: question, createdAt: new Date().toISOString() },
          { role: "assistant", content: result.answer, sources: result.sources, createdAt: new Date().toISOString() }
        );
        if (chat.messages.filter((entry) => entry.role === "user").length === 1) {
          chat.title = question.slice(0, 60);
        }
        chat.updatedAt = new Date().toISOString();
        await writeChats(chats);
        return sendJson(response, 200, { ...result, chatId: chat.id });
      }
    }
    if (pathname === "/v1/chat/completions") {
      if (request.method !== "POST") return sendJson(response, 405, { error: "Method not allowed" });
      const payload = await readJson(request);
      const messages = Array.isArray(payload.messages) ? payload.messages : [];
      const question = [...messages].reverse().find((message) => message.role === "user")?.content || "";
      if (!question) return sendJson(response, 400, { error: "messages must include a user prompt" });
      const lastUserIndex = messages.map((message) => message.role).lastIndexOf("user");
      const { answer } = await generateAnswer(question, messages.slice(0, lastUserIndex));
      if (payload.stream) {
        const id = `chatcmpl-${Date.now()}`;
        const model = process.env.OLLAMA_MODEL || "qwen-code";
        response.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache",
          "Connection": "keep-alive",
          "Access-Control-Allow-Origin": "*"
        });
        response.write(`data: ${JSON.stringify({ id, object: "chat.completion.chunk", model, choices: [{ index: 0, delta: { content: answer }, finish_reason: null }] })}\n\n`);
        response.write(`data: ${JSON.stringify({ id, object: "chat.completion.chunk", model, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\n`);
        response.end("data: [DONE]\n\n");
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
      try {
        return sendJson(response, 200, await generateAnswer(question));
      } catch {
        return sendJson(response, 502, { error: chatFallback(question) });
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
      const { query } = await readJson(request);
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
  const fileName = pathname === "/" ? "index.html"
    : pathname.startsWith("/") ? pathname.slice(1)
    : pathname;
  const filePath = path.resolve(publicDir, fileName);
  if (!filePath.startsWith(`${publicDir}${path.sep}`) && filePath !== path.join(publicDir, "index.html")) return false;
  try {
    const content = await fs.readFile(filePath);
    const type = fileName.endsWith(".js") ? "text/javascript"
      : fileName.endsWith(".css") ? "text/css"
      : "text/html; charset=utf-8";
    response.writeHead(200, {
      "Content-Type": type,
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
    });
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
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS"
    });
    return response.end();
  }
  if (pathname.startsWith("/api/") || pathname.startsWith("/v1/")) return handleApi(request, response, pathname);
  if (pathname === "/login") return serveStatic(response, "login.html");
  if (!(await isAuthenticated(request))) {
    response.writeHead(302, { Location: "/login", "Cache-Control": "no-store" });
    return response.end();
  }
  if (await serveStatic(response, pathname)) return;
  sendJson(response, 404, { error: "Not found" });
});

server.listen(port, () => {
  console.log(`Open-source news AI listening on http://localhost:${port}`);
});
