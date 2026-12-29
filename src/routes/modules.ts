import { Hono } from "hono";
import type { ButlerModule } from "../core/module.ts";
import type { Env, ModuleConfigRow } from "../types.ts";

export function createModulesRouter(modules: ButlerModule[]) {
  const router = new Hono<{ Bindings: Env }>();

  router.get("/", async (c) => {
    const { results } = await c.env.DB.prepare("SELECT * FROM module_configs ORDER BY module_id ASC")
      .all<ModuleConfigRow>();
    return c.json({ modules: results });
  });

  router.get("/widgets", async (c) => {
    const { results } = await c.env.DB.prepare(
      "SELECT * FROM module_configs WHERE enabled = 1",
    ).all<ModuleConfigRow>();
    const cfgMap = new Map(results.map((r) => [r.module_id, r]));

    const widgets = [];
    for (const mod of modules) {
      const cfg = cfgMap.get(mod.id);
      if (cfg && mod.getWidget) {
        const w = await mod.getWidget({ env: c.env, now: new Date() }, cfg);
        if (w) widgets.push(w);
      }
    }
    return c.json({ widgets });
  });

  router.patch("/:id", async (c) => {
    const id = c.req.param("id");
    const body = await c.req.json();
    await c.env.DB.prepare(
      `UPDATE module_configs SET
        enabled = COALESCE(?, enabled),
        run_at = COALESCE(?, run_at),
        settings_json = COALESCE(?, settings_json)
       WHERE module_id = ?`,
    )
      .bind(
        body.enabled !== undefined ? (body.enabled ? 1 : 0) : null,
        body.run_at ?? null,
        body.settings_json ? JSON.stringify(body.settings_json) : null,
        id,
      )
      .run();

    return c.json({ success: true });
  });

  router.post("/:id/run", async (c) => {
    const id = c.req.param("id");
    const mod = modules.find((m) => m.id === id);
    if (!mod || !mod.onCron) {
      return c.json({ error: "Module not found or not runnable" }, 404);
    }

    const cfg = await c.env.DB.prepare("SELECT * FROM module_configs WHERE module_id = ?")
      .bind(id)
      .first<ModuleConfigRow>();
    if (!cfg) return c.json({ error: "Module config missing" }, 404);

    const res = await mod.onCron({ env: c.env, now: new Date() }, cfg);
    await c.env.DB.prepare(
      "UPDATE module_configs SET last_run_at = datetime('now'), last_status = ? WHERE module_id = ?",
    )
      .bind(res.message, id)
      .run();

    return c.json(res);
  });

  return router;
}
