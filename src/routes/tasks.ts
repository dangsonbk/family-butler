import { Hono } from "hono";
import type { Env } from "../types.ts";

export const tasksRoutes = new Hono<{ Bindings: Env }>();

tasksRoutes.get("/", async (c) => {
  const status = c.req.query("status");
  const assignee = c.req.query("assigned_to");

  let sql = `
    SELECT t.*, u.name as assignee_name, u.avatar as assignee_avatar
    FROM tasks t
    LEFT JOIN users u ON t.assigned_to = u.id
    WHERE 1=1
  `;
  const params: unknown[] = [];
  if (status) {
    sql += " AND t.status = ?";
    params.push(status);
  }
  if (assignee) {
    sql += " AND t.assigned_to = ?";
    params.push(Number(assignee));
  }
  sql += " ORDER BY CASE t.status WHEN 'done' THEN 2 ELSE 1 END, t.due_at ASC, t.id DESC";

  const stmt = c.env.DB.prepare(sql);
  const { results } = params.length ? await stmt.bind(...params).all() : await stmt.all();
  return c.json({ tasks: results });
});

tasksRoutes.post("/", async (c) => {
  const body = await c.req.json();
  if (!body?.title) return c.json({ error: "title is required" }, 400);

  const row = await c.env.DB.prepare(
    `INSERT INTO tasks (title, description, type, assigned_to, created_by, due_at, recurrence, priority, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
  )
    .bind(
      body.title,
      body.description || "",
      body.type || "task",
      body.assigned_to || null,
      body.created_by || null,
      body.due_at || null,
      body.recurrence || "none",
      body.priority || "normal",
      body.status || "todo",
    )
    .first();

  await c.env.KV.delete("embedded:today");
  return c.json({ task: row }, 201);
});

tasksRoutes.patch("/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const body = await c.req.json();
  await c.env.DB.prepare(
    `UPDATE tasks SET
      title = COALESCE(?, title),
      description = COALESCE(?, description),
      type = COALESCE(?, type),
      assigned_to = COALESCE(?, assigned_to),
      due_at = COALESCE(?, due_at),
      priority = COALESCE(?, priority),
      status = COALESCE(?, status)
     WHERE id = ?`,
  )
    .bind(
      body.title ?? null,
      body.description ?? null,
      body.type ?? null,
      body.assigned_to ?? null,
      body.due_at ?? null,
      body.priority ?? null,
      body.status ?? null,
      id,
    )
    .run();

  await c.env.KV.delete("embedded:today");
  return c.json({ success: true });
});

tasksRoutes.delete("/:id", async (c) => {
  const id = Number(c.req.param("id"));
  await c.env.DB.prepare("DELETE FROM tasks WHERE id = ?").bind(id).run();
  await c.env.KV.delete("embedded:today");
  return c.json({ success: true });
});
