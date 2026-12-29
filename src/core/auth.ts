import type { Context, Next } from "hono";
import type { Env } from "../types.ts";

/**
 * Authenticates embedded devices (ESP32, E-Ink, Home Assistant, MacroDroid)
 * using X-API-Key or Bearer token against env.EMBEDDED_API_KEY or D1 device_tokens.
 */
export async function requireEmbeddedAuth(c: Context<{ Bindings: Env }>, next: Next) {
  const headerKey =
    c.req.header("X-API-Key") ||
    c.req.header("Authorization")?.replace(/^Bearer\s+/i, "").trim();

  if (!headerKey) {
    return c.json({ error: "Missing X-API-Key or Bearer token" }, 401);
  }

  if (c.env.EMBEDDED_API_KEY && headerKey === c.env.EMBEDDED_API_KEY) {
    await next();
    return;
  }

  const tokenRow = await c.env.DB.prepare(
    "SELECT id, device_name, scopes FROM device_tokens WHERE token_value = ?",
  )
    .bind(headerKey)
    .first<{ id: number; device_name: string; scopes: string }>();

  if (!tokenRow) {
    return c.json({ error: "Invalid device API token" }, 403);
  }

  await c.env.DB.prepare("UPDATE device_tokens SET last_seen_at = datetime('now') WHERE id = ?")
    .bind(tokenRow.id)
    .run();

  await next();
}
