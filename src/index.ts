import { Hono } from "hono";
import { cors } from "hono/cors";
import { ensureDatabaseReady } from "./core/bootstrap.ts";
import { dispatchScheduledModules } from "./core/scheduler.ts";
import { getSessionFromContext, requireParent, requireSession } from "./core/session.ts";
import { REGISTERED_MODULES } from "./modules/index.ts";
import { authRoutes } from "./routes/auth.ts";
import { embeddedRoutes } from "./routes/embedded.ts";
import { familyRoutes } from "./routes/family.ts";
import { financeRoutes } from "./routes/finance.ts";
import { kidsRoutes } from "./routes/kids.ts";
import { createModulesRouter } from "./routes/modules.ts";
import { tasksRoutes } from "./routes/tasks.ts";
import type { Env, SessionPayload } from "./types.ts";

const app = new Hono<{ Bindings: Env; Variables: { user: SessionPayload } }>();

app.use("/api/*", cors());
app.use("/api/v1/*", async (c, next) => {
  await ensureDatabaseReady(c.env.DB);
  await next();
});

app.get("/api/health", (c) => {
  return c.json({
    ok: true,
    service: "family-butler",
    modules: REGISTERED_MODULES.map((m) => m.id),
  });
});

// Public auth routes + API-key-protected embedded routes
app.route("/api/v1/auth", authRoutes);
app.route("/api/v1/embedded", embeddedRoutes);

// Session-protected API routes
app.use("/api/v1/family/*", requireSession);
app.use("/api/v1/tasks/*", requireSession);
app.use("/api/v1/kids/*", requireSession);
app.use("/api/v1/finance/*", requireSession, requireParent);
app.use("/api/v1/modules/*", requireSession);

app.route("/api/v1/family", familyRoutes);
app.route("/api/v1/tasks", tasksRoutes);
app.route("/api/v1/finance", financeRoutes);
app.route("/api/v1/kids", kidsRoutes);
app.route("/api/v1/modules", createModulesRouter(REGISTERED_MODULES));

for (const mod of REGISTERED_MODULES) {
  mod.registerRoutes?.(app as any);
}

// Protect Web UI pages (/, /index.html, /kids.html) with session cookie
app.all("*", async (c) => {
  const path = new URL(c.req.url).pathname;
  const protectedPages = new Set(["/", "/index.html", "/kids.html"]);

  if (protectedPages.has(path)) {
    await ensureDatabaseReady(c.env.DB);
    const session = await getSessionFromContext(c);
    if (!session) {
      return c.redirect("/login.html", 302);
    }
    if ((path === "/" || path === "/index.html") && session.role === "child") {
      return c.redirect("/kids.html", 302);
    }
  }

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
