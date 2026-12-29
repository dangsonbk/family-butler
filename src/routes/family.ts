import { Hono } from "hono";
import { hashPassword } from "../core/session.ts";
import type { Env } from "../types.ts";

export const familyRoutes = new Hono<{ Bindings: Env }>();

familyRoutes.get("/", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, name, username, email, group_role, avatar, points, (password_hash IS NOT NULL) as has_password, created_at FROM users ORDER BY id ASC",
  ).all();
  return c.json({ users: results });
});

familyRoutes.post("/", async (c) => {
  const body = await c.req.json();
  if (!body?.name) return c.json({ error: "name is required" }, 400);

  const username = body.username ? String(body.username).trim().toLowerCase() : null;
  const passwordHash = body.password ? await hashPassword(String(body.password)) : null;

  const row = await c.env.DB.prepare(
    "INSERT INTO users (name, username, email, group_role, avatar, password_hash) VALUES (?, ?, ?, ?, ?, ?) RETURNING id, name, username, email, group_role, avatar, points, created_at",
  )
    .bind(
      body.name,
      username,
      body.email || null,
      body.group_role || "parent",
      body.avatar || "👤",
      passwordHash,
    )
    .first();

  return c.json({ user: row }, 201);
});

familyRoutes.patch("/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const body = await c.req.json();
  await c.env.DB.prepare(
    `UPDATE users SET
      name = COALESCE(?, name),
      username = COALESCE(?, username),
      group_role = COALESCE(?, group_role),
      avatar = COALESCE(?, avatar),
      points = COALESCE(?, points)
     WHERE id = ?`,
  )
    .bind(
      body.name ?? null,
      body.username ? String(body.username).trim().toLowerCase() : null,
      body.group_role ?? null,
      body.avatar ?? null,
      body.points ?? null,
      id,
    )
    .run();

  return c.json({ success: true });
});

familyRoutes.delete("/:id", async (c) => {
  const id = Number(c.req.param("id"));
  await c.env.DB.prepare("DELETE FROM users WHERE id = ?").bind(id).run();
  return c.json({ success: true });
});
