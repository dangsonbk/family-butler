import { bindings, defineConfig, triggers } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "family-butler",
    compatibilityDate: "2026-12-17",
    entrypoint,
    assets: {
      htmlHandling: "auto-trailing-slash",
    },
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({ name: "family-butler-db" }),
      KV: bindings.kv(),
      AI: bindings.ai(),
    },
    triggers: [
      triggers.scheduled({ schedule: "*/15 * * * *" }),
    ],
  },
});
