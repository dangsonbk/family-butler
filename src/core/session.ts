import type { Context, Next } from "hono";
import { getCookie } from "hono/cookie";
import type { Env, SessionPayload } from "../types.ts";

export const SESSION_COOKIE_NAME = "fb_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const PBKDF2_ITERATIONS = 100_000;

function toBase64Url(bytes: Uint8Array): string {
  let str = "";
  for (const b of bytes) str += String.fromCharCode(b);
  return btoa(str).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replaceAll("-", "+").replaceAll("_", "/") + "===".slice((str.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function hmacSign(data: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return toBase64Url(new Uint8Array(sig));
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Returns env.AUTH_SECRET if configured, or lazily generates & persists a random
 * 256-bit secret in D1 `settings` so local dev and fresh deploys work out of the box.
 */
export async function getAuthSecret(env: Env): Promise<string | null> {
  if (env.AUTH_SECRET) return env.AUTH_SECRET;
  if (!env.DB) return null;

  const existing = await env.DB.prepare("SELECT value FROM settings WHERE key = 'auth_secret'")
    .first<{ value: string }>();
  if (existing?.value) return existing.value;

  const generated = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('auth_secret', ?)")
    .bind(generated)
    .run();
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'auth_secret'")
    .first<{ value: string }>();
  return row?.value || generated;
}

export async function createSessionToken(
  user: Omit<SessionPayload, "exp">,
  secret: string,
  ttlSeconds = SESSION_TTL_SECONDS,
): Promise<string> {
  const payload: SessionPayload = {
    ...user,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await hmacSign(encoded, secret);
  return `${encoded}.${sig}`;
}

export async function verifySessionToken(
  token: string | undefined,
  secret: string | undefined | null,
): Promise<SessionPayload | null> {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = await hmacSign(encoded, secret);
  if (!timingSafeEqual(sig, expected)) return null;

  try {
    const json = new TextDecoder().decode(fromBase64Url(encoded));
    const payload = JSON.parse(json) as SessionPayload;
    if (!payload.uid || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function hashPassword(password: string, salt?: string): Promise<string> {
  const saltBytes = salt ? fromBase64Url(salt) : crypto.getRandomValues(new Uint8Array(16));
  const saltStr = toBase64Url(saltBytes);
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    256,
  );
  return `pbkdf2$${saltStr}$${toBase64Url(new Uint8Array(derived))}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "pbkdf2") return false;
  const candidate = await hashPassword(password, parts[1]);
  return timingSafeEqual(candidate, storedHash);
}

export async function getSessionFromContext(c: Context<any>): Promise<SessionPayload | null> {
  const token = getCookie(c, SESSION_COOKIE_NAME);
  if (!token) return null;
  const secret = await getAuthSecret(c.env);
  return verifySessionToken(token, secret);
}

export async function requireSession(
  c: Context<{ Bindings: Env; Variables: { user: SessionPayload } }>,
  next: Next,
) {
  const session = await getSessionFromContext(c);
  if (!session) {
    return c.json({ error: "Unauthorized: please log in" }, 401);
  }
  c.set("user", session);
  await next();
}

export async function requireParent(
  c: Context<{ Bindings: Env; Variables: { user: SessionPayload } }>,
  next: Next,
) {
  const user = c.get("user");
  if (!user || user.role !== "parent") {
    return c.json({ error: "Forbidden: parent role required" }, 403);
  }
  await next();
}
