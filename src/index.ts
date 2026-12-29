import { Hono } from "hono";
import { cors } from "hono/cors";
import { dispatchScheduledModules } from "./core/scheduler.ts";
import { REGISTERED_MODULES } from "./modules/index.ts";
import { embeddedRoutes } from "./routes/embedded.ts";
import { familyRoutes } from "./routes/family.ts";
import { financeRoutes } from "./routes/finance.ts";
import { kidsRoutes } from "./routes/kids.ts";
import { createModulesRouter } from "./routes/modules.ts";
import { tasksRoutes } from "./routes/tasks.ts";
import type { Env } from "./types.ts";

const app = new Hono<{ Bindings: Env }>();

app.use("/api/*", cors());

app.get("/api/health", (c) => {
  return c.json({
    ok: true,
    service: "family-butler",
    modules: REGISTERED_MODULES.map((m) => m.id),
  });
});

app.route("/api/v1/family", familyRoutes);
app.route("/api/v1/tasks", tasksRoutes);
app.route("/api/v1/finance", financeRoutes);
app.route("/api/v1/kids", kidsRoutes);
app.route("/api/v1/embedded", embeddedRoutes);
app.route("/api/v1/modules", createModulesRouter(REGISTERED_MODULES));

for (const mod of REGISTERED_MODULES) {
  mod.registerRoutes?.(app);
}

// Fallback to Cloudflare Workers Static Assets for Web Dashboard, Kiosk, and Kids Corner
app.all("*", async (c) => {
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.text("Not Found", 404);
});

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(dispatchScheduledModules(env, REGISTERED_MODULES, new Date()));
  },
};
