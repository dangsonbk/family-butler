import assert from "node:assert/strict";
import test from "node:test";
import {
  createSessionToken,
  hashPassword,
  SESSION_COOKIE_NAME,
  verifyPassword,
  verifySessionToken,
} from "../src/core/session.ts";
import worker from "../src/index.ts";
import { REGISTERED_MODULES } from "../src/modules/index.ts";
import { getLunarReminder, solarToLunar } from "../src/modules/lunar-calendar/index.ts";

test("solarToLunar converts Vietnam Tet 2026-02-17 to 1/1/2026", () => {
  const lunar = solarToLunar(17, 2, 2026, 7);
  assert.equal(lunar.day, 1);
  assert.equal(lunar.month, 1);
  assert.equal(lunar.year, 2026);
});

test("getLunarReminder returns label and alert on 15th lunar day", () => {
  // 2026-03-03 is 15/1/2026 Lunar
  const info = getLunarReminder(new Date("2026-03-03T02:00:00Z"));
  assert.ok(info.label.includes("15/1"));
  assert.ok(info.alert?.includes("Rằm"));
});

test("REGISTERED_MODULES contains lunar-calendar and ai-butler", () => {
  const ids = REGISTERED_MODULES.map((m) => m.id);
  assert.deepEqual(ids, ["lunar-calendar", "ai-butler"]);
});

test("GET /api/health returns registered modules", async () => {
  const req = new Request("http://localhost/api/health");
  const res = await worker.fetch(req, {} as any, {} as any);
  assert.equal(res.status, 200);
  const json = (await res.json()) as { ok: boolean; modules: string[] };
  assert.equal(json.ok, true);
  assert.deepEqual(json.modules, ["lunar-calendar", "ai-butler"]);
});

test("GET /api/v1/embedded/today rejects missing API key with 401", async () => {
  const req = new Request("http://localhost/api/v1/embedded/today");
  const res = await worker.fetch(req, {} as any, {} as any);
  assert.equal(res.status, 401);
});

test("createSessionToken and verifySessionToken roundtrip and reject tampering", async () => {
  const secret = "test-secret-key-for-ci";
  const token = await createSessionToken(
    { uid: 1, name: "Bố", role: "parent", avatar: "👨" },
    secret,
  );
  const verified = await verifySessionToken(token, secret);
  assert.equal(verified?.uid, 1);
  assert.equal(verified?.role, "parent");

  const tampered = token.slice(0, -2) + "xx";
  assert.equal(await verifySessionToken(tampered, secret), null);
});

test("hashPassword and verifyPassword validate PBKDF2 passwords", async () => {
  const hashed = await hashPassword("my-family-pass");
  assert.ok(hashed.startsWith("pbkdf2$"));
  assert.equal(await verifyPassword("my-family-pass", hashed), true);
  assert.equal(await verifyPassword("wrong-pass", hashed), false);
});

test("Protected API and HTML routes reject unauthenticated requests", async () => {
  const apiRes = await worker.fetch(new Request("http://localhost/api/v1/tasks"), {} as any, {} as any);
  assert.equal(apiRes.status, 401);

  const htmlRes = await worker.fetch(new Request("http://localhost/"), {} as any, {} as any);
  assert.equal(htmlRes.status, 302);
  assert.equal(htmlRes.headers.get("Location"), "/login.html");
});

test("GET /api/v1/auth/me succeeds with valid signed session cookie", async () => {
  const secret = "test-secret-key-for-ci";
  const token = await createSessionToken(
    { uid: 3, name: "Hannah", role: "child", avatar: "🦄" },
    secret,
  );
  const req = new Request("http://localhost/api/v1/auth/me", {
    headers: { Cookie: `${SESSION_COOKIE_NAME}=${token}` },
  });
  const res = await worker.fetch(req, { AUTH_SECRET: secret } as any, {} as any);
  assert.equal(res.status, 200);
  const json = (await res.json()) as { user: { name: string; role: string } };
  assert.equal(json.user.name, "Hannah");
  assert.equal(json.user.role, "child");
});
