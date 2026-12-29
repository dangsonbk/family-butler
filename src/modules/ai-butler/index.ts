import { runButlerAI } from "../../core/ai.ts";
import type { ButlerModule, ModuleContext } from "../../core/module.ts";
import type { Env } from "../../types.ts";

export async function generateFamilyInsight(env: Env, period: "daily" | "weekly" | "on_demand" = "on_demand") {
  const [tasksRow, txRow, todosRow] = await Promise.all([
    env.DB.prepare(
      "SELECT COUNT(*) as total, SUM(CASE WHEN status != 'done' THEN 1 ELSE 0 END) as pending FROM tasks",
    ).first<{ total: number; pending: number }>(),
    env.DB.prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
        COALESCE(SUM(CASE WHEN type = 'outcome' THEN amount ELSE 0 END), 0) as outcome
       FROM transactions
       WHERE strftime('%Y-%m', occurred_at) = strftime('%Y-%m', 'now')`,
    ).first<{ income: number; outcome: number }>(),
    env.DB.prepare("SELECT COUNT(*) as total FROM todos").first<{ total: number }>(),
  ]);

  const systemPrompt =
    "Bạn là Quản gia gia đình thông minh, tận tâm. Trả lời bằng tiếng Việt ngắn gọn, rõ ràng, thực tế (tối đa 4 gạch đầu dòng).";
  const userPrompt = [
    `Tổng hợp tình hình gia đình (${period}):`,
    `- Việc nhà/nhắc việc: ${tasksRow?.pending ?? 0} việc chưa xong trên tổng ${tasksRow?.total ?? 0} việc.`,
    `- Lịch học/thói quen của con: ${todosRow?.total ?? 0} đầu mục đang theo dõi.`,
    `- Tài chính tháng này: Thu ${txRow?.income ?? 0}đ, Chi ${txRow?.outcome ?? 0}đ.`,
    "Hãy đưa ra nhận xét ngắn và 1-2 gợi ý thiết thực cho gia đình hôm nay.",
  ].join("\n");

  const aiResult = await runButlerAI(env, systemPrompt, userPrompt);
  const summaryText = aiResult.usedFallback
    ? `Tóm tắt nhanh: Còn ${tasksRow?.pending ?? 0} việc cần xử lý; Thu tháng ${((txRow?.income ?? 0) / 1e6).toFixed(1)}tr / Chi ${((txRow?.outcome ?? 0) / 1e6).toFixed(1)}tr. (${aiResult.text})`
    : aiResult.text;

  await env.DB.prepare(
    "INSERT INTO ai_insights (module_id, period, summary_text) VALUES ('ai-butler', ?, ?)",
  )
    .bind(period, summaryText)
    .run();

  return { summary: summaryText, usedFallback: aiResult.usedFallback };
}

export const aiButlerModule: ButlerModule = {
  id: "ai-butler",
  name: "AI Quản gia Tổng hợp",
  description: "Sử dụng Cloudflare Workers AI phân tích công việc, bài tập và chi tiêu gia đình.",
  defaultScheduleType: "daily_at",
  defaultRunAt: "20:00",
  defaultSettings: { model: "@cf/meta/llama-3.1-8b-instruct-fast" },

  registerRoutes(app) {
    app.post("/api/v1/modules/ai-butler/analyze", async (c) => {
      const result = await generateFamilyInsight(c.env, "on_demand");
      return c.json(result);
    });

    app.get("/api/v1/modules/ai-butler/latest", async (c) => {
      const row = await c.env.DB.prepare(
        "SELECT id, period, summary_text, created_at FROM ai_insights ORDER BY id DESC LIMIT 1",
      ).first();
      return c.json({ insight: row || null });
    });
  },

  async onCron(ctx: ModuleContext) {
    const res = await generateFamilyInsight(ctx.env, "daily");
    return { ok: true, message: res.summary.slice(0, 120) };
  },

  async getWidget(ctx: ModuleContext) {
    const row = await ctx.env.DB.prepare(
      "SELECT summary_text FROM ai_insights ORDER BY id DESC LIMIT 1",
    ).first<{ summary_text: string }>();
    return {
      moduleId: "ai-butler",
      title: "Nhận xét của Quản gia",
      summary: row?.summary_text || "Bấm 'Phân tích AI' trên Dashboard để tạo nhận xét đầu tiên.",
      level: "info",
    };
  },
};
