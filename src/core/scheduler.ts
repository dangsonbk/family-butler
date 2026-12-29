import type { ButlerModule, ModuleContext } from "./module.ts";
import type { Env, ModuleConfigRow } from "../types.ts";

/**
 * Checks whether a module with `daily_at` should run during the current 15-minute window (UTC+7).
 */
function shouldRunDailyAt(runAt: string, now: Date, lastRunAt: string | null): boolean {
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const hh = String(vnTime.getUTCHours()).padStart(2, "0");
  const mm = vnTime.getUTCMinutes();
  const todayStr = vnTime.toISOString().slice(0, 10);

  if (lastRunAt && lastRunAt.startsWith(todayStr)) {
    return false;
  }

  const slots = runAt
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return slots.some((slot) => {
    const [targetH, targetM] = slot.split(":").map(Number);
    if (Number.isNaN(targetH) || Number.isNaN(targetM)) return false;
    const currentTotal = Number(hh) * 60 + mm;
    const targetTotal = targetH * 60 + targetM;
    return currentTotal >= targetTotal && currentTotal < targetTotal + 15;
  });
}

/**
 * Single Cron Dispatcher: reads `module_configs` from D1 and invokes enabled modules.
 * This bypasses the 5 Cron Triggers limit on Cloudflare Workers Free plan.
 */
export async function dispatchScheduledModules(
  env: Env,
  modules: ButlerModule[],
  now = new Date(),
): Promise<{ executed: string[]; skipped: string[] }> {
  const rows = await env.DB.prepare("SELECT * FROM module_configs WHERE enabled = 1")
    .all<ModuleConfigRow>();

  const configMap = new Map(rows.results.map((r) => [r.module_id, r]));
  const executed: string[] = [];
  const skipped: string[] = [];
  const ctx: ModuleContext = { env, now };

  for (const mod of modules) {
    const cfg = configMap.get(mod.id);
    if (!cfg || !mod.onCron) {
      skipped.push(mod.id);
      continue;
    }

    const due =
      cfg.schedule_type === "interval_15m" ||
      (cfg.schedule_type === "daily_at" && shouldRunDailyAt(cfg.run_at, now, cfg.last_run_at));

    if (!due) {
      skipped.push(mod.id);
      continue;
    }

    const result = await mod.onCron(ctx, cfg);
    await env.DB.prepare(
      "UPDATE module_configs SET last_run_at = ?, last_status = ? WHERE module_id = ?",
    )
      .bind(new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString(), result.message, mod.id)
      .run();

    executed.push(mod.id);
  }

  // Refresh KV cache for embedded devices after scheduled run
  await env.KV.delete("embedded:today");
  return { executed, skipped };
}
