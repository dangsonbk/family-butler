import type { Env } from "../types.ts";

const DEFAULT_AI_MODEL = "@cf/meta/llama-3.1-8b-instruct-fast";

/**
 * Runs a concise Vietnamese family-butler prompt on Cloudflare Workers AI (Free Tier).
 * Falls back gracefully when AI binding is unavailable in offline local tests.
 */
export async function runButlerAI(
  env: Env,
  systemPrompt: string,
  userPrompt: string,
  model = DEFAULT_AI_MODEL,
): Promise<{ text: string; usedFallback: boolean }> {
  if (!env.AI) {
    return {
      text: "Workers AI chưa được kích hoạt trong môi trường hiện tại. Hãy chạy `cf dev` (đăng nhập Cloudflare) hoặc deploy lên Workers để AI tổng hợp dữ liệu thực.",
      usedFallback: true,
    };
  }

  try {
    const response = await (env.AI as any).run(model, {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      max_tokens: 450,
    });

    const text =
      typeof response === "string"
        ? response
        : response?.response || response?.result?.response || "";

    if (!text.trim()) {
      return {
        text: "AI chưa trả về nội dung phân tích. Vui lòng thử lại sau.",
        usedFallback: true,
      };
    }
    return { text: text.trim(), usedFallback: false };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown AI error";
    return {
      text: `Không thể gọi Workers AI lúc này (${message}). Đang dùng chế độ tóm tắt cơ bản.`,
      usedFallback: true,
    };
  }
}
