import { Hono } from "hono";
import type { Env } from "../types.ts";

/**
 * Ported & unified from D:\Projects\hannah_schedule\src\index.ts
 * Keeps full compatibility for timetable, smart todos, daily routine, notes, events & competitions.
 */
export const kidsRoutes = new Hono<{ Bindings: Env }>();

kidsRoutes.get("/state", async (c) => {
  const [settingsRaw, scheduleRaw, todosRaw, routineRaw, notesRaw, eventsRaw, competitionsRaw] =
    await Promise.all([
      c.env.DB.prepare("SELECT * FROM settings").all(),
      c.env.DB.prepare("SELECT * FROM schedule ORDER BY day_of_week ASC, time_range ASC").all(),
      c.env.DB.prepare("SELECT * FROM todos ORDER BY id DESC").all(),
      c.env.DB.prepare("SELECT * FROM routine ORDER BY time ASC").all(),
      c.env.DB.prepare("SELECT * FROM notes ORDER BY id DESC").all(),
      c.env.DB.prepare("SELECT * FROM events ORDER BY date ASC").all(),
      c.env.DB.prepare("SELECT * FROM competitions ORDER BY date ASC").all(),
    ]);

  const settingsMap: Record<string, string> = {};
  settingsRaw.results.forEach((row: any) => {
    settingsMap[row.key] = row.value;
  });

  const todosFormatted = todosRaw.results.map((t: any) => ({
    ...t,
    completed_dates: t.completed_dates ? JSON.parse(t.completed_dates) : [],
  }));

  return c.json({
    childName: settingsMap["childName"] || "Hannah",
    avatar: settingsMap["avatar"] || "🦄",
    theme: settingsMap["theme"] || "warm",
    icalUrl: settingsMap["icalUrl"] || "",
    schedule: scheduleRaw.results,
    todos: todosFormatted,
    routine: routineRaw.results,
    notes: notesRaw.results,
    events: eventsRaw.results,
    competitions: competitionsRaw.results,
  });
});

kidsRoutes.post("/settings", async (c) => {
  const body = await c.req.json();
  const queries = [];
  for (const key of ["childName", "avatar", "theme", "icalUrl"]) {
    if (body[key] !== undefined) {
      queries.push(
        c.env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").bind(
          key,
          String(body[key]),
        ),
      );
    }
  }
  if (queries.length > 0) await c.env.DB.batch(queries);
  return c.json({ success: true });
});

kidsRoutes.post("/schedule", async (c) => {
  const { day_of_week, subject_name, time_range, type, color } = await c.req.json();
  const res = await c.env.DB.prepare(
    "INSERT INTO schedule (day_of_week, subject_name, time_range, type, color) VALUES (?, ?, ?, ?, ?) RETURNING id",
  )
    .bind(day_of_week, subject_name, time_range, type || "main", color || "blue")
    .first();
  return c.json({ success: true, id: res?.id }, 201);
});

kidsRoutes.delete("/schedule/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM schedule WHERE id = ?").bind(c.req.param("id")).run();
  return c.json({ success: true });
});

kidsRoutes.post("/todos", async (c) => {
  const { task_name, repeat, day_of_week, due_date } = await c.req.json();
  const res = await c.env.DB.prepare(
    "INSERT INTO todos (task_name, repeat, day_of_week, due_date, completed_dates) VALUES (?, ?, ?, ?, '[]') RETURNING id",
  )
    .bind(task_name, repeat || "once", day_of_week || null, due_date || null)
    .first();
  await c.env.KV.delete("embedded:today");
  return c.json({ success: true, id: res?.id }, 201);
});

kidsRoutes.put("/todos/:id/toggle", async (c) => {
  const { completed_dates } = await c.req.json();
  await c.env.DB.prepare("UPDATE todos SET completed_dates = ? WHERE id = ?")
    .bind(JSON.stringify(completed_dates || []), c.req.param("id"))
    .run();
  await c.env.KV.delete("embedded:today");
  return c.json({ success: true });
});

kidsRoutes.delete("/todos/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM todos WHERE id = ?").bind(c.req.param("id")).run();
  await c.env.KV.delete("embedded:today");
  return c.json({ success: true });
});

kidsRoutes.post("/routine", async (c) => {
  const { time, activity, icon } = await c.req.json();
  const res = await c.env.DB.prepare(
    "INSERT INTO routine (time, activity, icon) VALUES (?, ?, ?) RETURNING id",
  )
    .bind(time, activity, icon || "⏰")
    .first();
  return c.json({ success: true, id: res?.id }, 201);
});

kidsRoutes.delete("/routine/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM routine WHERE id = ?").bind(c.req.param("id")).run();
  return c.json({ success: true });
});

kidsRoutes.post("/notes", async (c) => {
  const { content, color } = await c.req.json();
  const res = await c.env.DB.prepare("INSERT INTO notes (content, color) VALUES (?, ?) RETURNING id")
    .bind(content, color || "yellow")
    .first();
  return c.json({ success: true, id: res?.id }, 201);
});

kidsRoutes.delete("/notes/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM notes WHERE id = ?").bind(c.req.param("id")).run();
  return c.json({ success: true });
});

kidsRoutes.post("/events", async (c) => {
  const { title, date, color } = await c.req.json();
  const res = await c.env.DB.prepare(
    "INSERT INTO events (title, date, color) VALUES (?, ?, ?) RETURNING id",
  )
    .bind(title, date, color || "blue")
    .first();
  return c.json({ success: true, id: res?.id }, 201);
});

kidsRoutes.delete("/events/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM events WHERE id = ?").bind(c.req.param("id")).run();
  return c.json({ success: true });
});

kidsRoutes.post("/competitions", async (c) => {
  const { name, date, time, goal, status, icon } = await c.req.json();
  const res = await c.env.DB.prepare(
    "INSERT INTO competitions (name, date, time, goal, status, icon) VALUES (?, ?, ?, ?, ?, ?) RETURNING id",
  )
    .bind(name, date, time || null, goal || "", status || "upcoming", icon || "🏆")
    .first();
  return c.json({ success: true, id: res?.id }, 201);
});

kidsRoutes.put("/competitions/:id", async (c) => {
  const { status } = await c.req.json();
  await c.env.DB.prepare("UPDATE competitions SET status = ? WHERE id = ?")
    .bind(status, c.req.param("id"))
    .run();
  return c.json({ success: true });
});

kidsRoutes.delete("/competitions/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM competitions WHERE id = ?").bind(c.req.param("id")).run();
  return c.json({ success: true });
});
