import { Hono } from "hono";
import { requireEmbeddedAuth } from "../core/auth.ts";
import { getLunarReminder } from "../modules/lunar-calendar/index.ts";
import type { Env } from "../types.ts";

export const embeddedRoutes = new Hono<{ Bindings: Env }>();

embeddedRoutes.use("/*", requireEmbeddedAuth);

/**
 * Ultra-lightweight endpoint for ESP32, E-Ink displays, and Home Assistant.
 * Uses KV cache to minimize D1 row reads and keep payload tiny.
 */
embeddedRoutes.get("/today", async (c) => {
  const cached = await c.env.KV.get("embedded:today");
  if (cached) {
    return c.json(JSON.parse(cached));
  }

  const now = new Date();
  const vnNow = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const todayStr = vnNow.toISOString().slice(0, 10);
  const lunar = getLunarReminder(now);

  const [tasksRes, todosRes, insightRes] = await Promise.all([
    c.env.DB.prepare(
      `SELECT t.title, u.name as assignee
       FROM tasks t LEFT JOIN users u ON t.assigned_to = u.id
       WHERE t.status != 'done'
       ORDER BY t.priority DESC, t.id ASC LIMIT 6`,
    ).all<{ title: string; assignee: string | null }>(),
    c.env.DB.prepare("SELECT task_name, completed_dates FROM todos").all<{
      task_name: string;
      completed_dates: string | null;
    }>(),
    c.env.DB.prepare("SELECT summary_text FROM ai_insights ORDER BY id DESC LIMIT 1").first<{
      summary_text: string;
    }>(),
  ]);

  const pendingHomework = todosRes.results.filter((t) => {
    const dates: string[] = t.completed_dates ? JSON.parse(t.completed_dates) : [];
    return !dates.includes(todayStr);
  });

  const payload = {
    date: todayStr,
    lunar: lunar.label,
    lunar_alert: lunar.alert,
    tasks: tasksRes.results.map((t) => (t.assignee ? `${t.title} (${t.assignee})` : t.title)),
    homework_pending: pendingHomework.length,
    butler_note: insightRes?.summary_text?.slice(0, 180) || "Chúc gia đình một ngày tốt lành.",
  };

  await c.env.KV.put("embedded:today", JSON.stringify(payload), { expirationTtl: 300 });
  return c.json(payload);
});

/**
 * Allows external systems (Home Assistant, MacroDroid, utility scripts) to ingest utility bills/expenses.
 */
embeddedRoutes.post("/ingest/utility", async (c) => {
  const body = await c.req.json();
  if (!body?.amount || !body?.category) {
    return c.json({ error: "category and amount are required" }, 400);
  }

  const row = await c.env.DB.prepare(
    `INSERT INTO transactions (type, category, amount, occurred_at, source, external_ref, note)
     VALUES ('outcome', ?, ?, ?, 'api', ?, ?) RETURNING id`,
  )
    .bind(
      body.category,
      Math.round(Number(body.amount)),
      body.occurred_at || new Date().toISOString().slice(0, 10),
      body.external_ref || null,
      body.note || `Imported ${body.category}`,
    )
    .first();

  await c.env.KV.delete("embedded:today");
  return c.json({ success: true, id: row?.id }, 201);
});
