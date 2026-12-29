export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  KV: KVNamespace;
  AI?: Ai;
  EMBEDDED_API_KEY?: string;
}

export type GroupRole = "parent" | "child" | "elder" | "guest";

export interface FamilyUser {
  id: number;
  name: string;
  email: string | null;
  group_role: GroupRole;
  avatar: string;
  points: number;
  created_at: string;
}

export interface ModuleConfigRow {
  module_id: string;
  name: string;
  description: string;
  enabled: number;
  schedule_type: "interval_15m" | "daily_at" | "manual";
  run_at: string;
  settings_json: string;
  last_run_at: string | null;
  last_status: string | null;
}

export interface ButlerWidget {
  moduleId: string;
  title: string;
  summary: string;
  level?: "info" | "warn" | "alert";
}
