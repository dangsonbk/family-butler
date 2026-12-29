import { Hono } from "hono";
import type { Env } from "../types.ts";

export const familyRoutes = new Hono<{ Bindings: Env }>();

familyRoutes.get("/", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, name, email, group_role, avatar, points, created_at FROM users ORDER BY id ASC",
  ).all();
  return c.json({ users: results });
});

familyRoutes.post("/", async (c) => {
  const body = await c.req.json();
  if (!body?.name) return c.json({ error: "name is required" }, 400);

  const row = await c.env.DB.prepare(
    "INSERT INTO users (name, email, group_role, avatar) VALUES (?, ?, ?, ?) RETURNING *",
  )
    .bind(body.name, body.email || null, body.group_role || "parent", body.avatar || "👤")
    .first();

  return c.json({ user: row }, 201);
});

familyRoutes.patch("/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const body = await c.req.json();
  await c.env.DB.prepare(
    `UPDATE users SET
      name = COALESCE(?, name),
      group_role = COALESCE(?, group_role),
      avatar = COALESCE(?, avatar),
      points = COALESCE(?, points)
     WHERE id = ?`,
  )
    .bind(body.name ?? null, body.group_role ?? null, body.avatar ?? null, body.points ?? null, id)
    .run();

  return c.json({ success: true });
});

familyRoutes.delete("/:id", async (c) => {
  const id = Number(c.req.param("id"));
  await c.env.DB.prepare("DELETE FROM users WHERE id = ?").bind(id).run();
  return c.json({ success: true });
});
