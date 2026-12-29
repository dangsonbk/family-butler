import assert from "node:assert/strict";
import test from "node:test";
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
