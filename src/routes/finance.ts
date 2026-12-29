import { Hono } from "hono";
import type { Env } from "../types.ts";

export const financeRoutes = new Hono<{ Bindings: Env }>();

financeRoutes.get("/", async (c) => {
  const month = c.req.query("month"); // YYYY-MM
  const limit = Math.min(Number(c.req.query("limit") || 50), 200);

  let where = "";
  const params: unknown[] = [];
  if (month) {
    where = "WHERE strftime('%Y-%m', t.occurred_at) = ?";
    params.push(month);
  }

  const listQuery = `
    SELECT t.*, u.name as user_name
    FROM transactions t
    LEFT JOIN users u ON t.user_id = u.id
    ${where}
    ORDER BY t.occurred_at DESC, t.id DESC
    LIMIT ?
  `;
  const summaryQuery = `
    SELECT
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as total_income,
      COALESCE(SUM(CASE WHEN type = 'outcome' THEN amount ELSE 0 END), 0) as total_outcome
    FROM transactions t
    ${where}
  `;

  const [listRes, summaryRes] = await Promise.all([
    c.env.DB.prepare(listQuery).bind(...params, limit).all(),
    (params.length
      ? c.env.DB.prepare(summaryQuery).bind(...params)
      : c.env.DB.prepare(summaryQuery)
    ).first<{ total_income: number; total_outcome: number }>(),
  ]);

  const income = summaryRes?.total_income ?? 0;
  const outcome = summaryRes?.total_outcome ?? 0;

  return c.json({
    transactions: listRes.results,
    summary: {
      income,
      outcome,
      balance: income - outcome,
    },
  });
});

financeRoutes.post("/", async (c) => {
  const body = await c.req.json();
  if (!body?.type || body?.amount === undefined) {
    return c.json({ error: "type and amount are required" }, 400);
  }

  const row = await c.env.DB.prepare(
    `INSERT INTO transactions (user_id, type, category, amount, occurred_at, source, external_ref, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
  )
    .bind(
      body.user_id || null,
      body.type,
      body.category || "general",
      Math.round(Number(body.amount)),
      body.occurred_at || new Date().toISOString().slice(0, 10),
      body.source || "manual",
      body.external_ref || null,
      body.note || "",
    )
    .first();

  await c.env.KV.delete("embedded:today");
  return c.json({ transaction: row }, 201);
});

financeRoutes.delete("/:id", async (c) => {
  const id = Number(c.req.param("id"));
  await c.env.DB.prepare("DELETE FROM transactions WHERE id = ?").bind(id).run();
  await c.env.KV.delete("embedded:today");
  return c.json({ success: true });
});
