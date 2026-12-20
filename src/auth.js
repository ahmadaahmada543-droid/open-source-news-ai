import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const SESSION_COOKIE = "open_source_ai_session";
const SESSION_DURATION = 7 * 24 * 60 * 60 * 1000;
const authFile = path.resolve(process.cwd(), "data/api-keys.json");
const loginAttempts = new Map();
const password = process.env.ADMIN_PASSWORD;
const passwordSalt = crypto.randomBytes(16);
const passwordHash = password ? crypto.scryptSync(password, passwordSalt, 64) : null;

if (!password || password.length < 12) {
  throw new Error("Set ADMIN_PASSWORD to a strong password of at least 12 characters.");
}

function equal(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function cookieValue(request, name) {
  const cookie = request.headers.cookie || "";
  const pair = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return pair ? decodeURIComponent(pair.slice(name.length + 1)) : "";
}

function signature(payload) {
  return crypto.createHmac("sha256", passwordHash).update(payload).digest("base64url");
}

export function createSession() {
  const payload = `${Date.now() + SESSION_DURATION}.${crypto.randomBytes(24).toString("base64url")}`;
  return `${payload}.${signature(payload)}`;
}

export function sessionCookie(request, session) {
  const secure = request.headers["x-forwarded-proto"] === "https" || request.socket.encrypted;
  return `${SESSION_COOKIE}=${encodeURIComponent(session)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_DURATION / 1000}${secure ? "; Secure" : ""}`;
}

export function clearSessionCookie(request) {
  const secure = request.headers["x-forwarded-proto"] === "https" || request.socket.encrypted;
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure ? "; Secure" : ""}`;
}

export function hasSession(request) {
  const token = cookieValue(request, SESSION_COOKIE);
  const [expires, nonce, suppliedSignature, extra] = token.split(".");
  if (!expires || !nonce || !suppliedSignature || extra || Number(expires) < Date.now()) return false;
  const payload = `${expires}.${nonce}`;
  return equal(signature(payload), suppliedSignature);
}

export function authenticatePassword(candidate, address = "unknown") {
  const now = Date.now();
  const previous = loginAttempts.get(address) || { count: 0, reset: now + 15 * 60 * 1000 };
  if (previous.reset < now) {
    previous.count = 0;
    previous.reset = now + 15 * 60 * 1000;
  }
  if (previous.count >= 8) return false;
  previous.count++;
  loginAttempts.set(address, previous);

  const candidateHash = crypto.scryptSync(String(candidate || ""), passwordSalt, 64);
  const valid = equal(passwordHash, candidateHash);
  if (valid) loginAttempts.delete(address);
  return valid;
}

async function readKeys() {
  try {
    return JSON.parse(await fs.readFile(authFile, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

export async function createApiKey(name = "API key") {
  const token = `osai_${crypto.randomBytes(32).toString("base64url")}`;
  const records = await readKeys();
  records.push({
    id: crypto.randomUUID(),
    name: String(name).slice(0, 80),
    hash: crypto.createHash("sha256").update(token).digest("hex"),
    createdAt: new Date().toISOString()
  });
  await fs.mkdir(path.dirname(authFile), { recursive: true });
  await fs.writeFile(authFile, JSON.stringify(records, null, 2), { mode: 0o600 });
  await fs.chmod(authFile, 0o600);
  return token;
}

export async function listApiKeys() {
  return (await readKeys()).map(({ id, name, createdAt }) => ({ id, name, createdAt }));
}

export async function revokeApiKey(id) {
  const records = await readKeys();
  const next = records.filter((record) => record.id !== id);
  if (next.length === records.length) return false;
  await fs.writeFile(authFile, JSON.stringify(next, null, 2), { mode: 0o600 });
  await fs.chmod(authFile, 0o600);
  return true;
}

export async function isApiKeyValid(token) {
  if (!token?.startsWith("osai_")) return false;
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  return (await readKeys()).some((record) => equal(record.hash, hash));
}

export async function isAuthenticated(request) {
  if (hasSession(request)) return true;
  const authorization = request.headers.authorization || "";
  return isApiKeyValid(authorization.startsWith("Bearer ") ? authorization.slice(7) : "");
}
