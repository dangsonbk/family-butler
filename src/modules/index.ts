import type { ButlerModule } from "../core/module.ts";
import { aiButlerModule } from "./ai-butler/index.ts";
import { lunarCalendarModule } from "./lunar-calendar/index.ts";

/**
 * Central Module Registry.
 * Stage 2 modules (telegram-ocr, bank-macrodroid, weather-alert, gold-price, medicine, study-desk)
 * plug in right here without modifying core routing or scheduler logic.
 */
export const REGISTERED_MODULES: ButlerModule[] = [
  lunarCalendarModule,
  aiButlerModule,
];
