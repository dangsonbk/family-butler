import type { Hono } from "hono";
import type { ButlerWidget, Env, ModuleConfigRow } from "../types.ts";

export interface ModuleContext {
  env: Env;
  now: Date;
}

export interface ModuleRunResult {
  ok: boolean;
  message: string;
}

/**
 * Standard plugin contract for every Family Butler feature module.
 * Adding a new module only requires implementing this interface and registering it.
 */
export interface ButlerModule {
  id: string;
  name: string;
  description: string;
  defaultScheduleType: "interval_15m" | "daily_at" | "manual";
  defaultRunAt: string;
  defaultSettings: Record<string, unknown>;
  registerRoutes?: (app: Hono<{ Bindings: Env }>) => void;
  onCron?: (ctx: ModuleContext, config: ModuleConfigRow) => Promise<ModuleRunResult>;
  getWidget?: (ctx: ModuleContext, config: ModuleConfigRow) => Promise<ButlerWidget | null>;
}
