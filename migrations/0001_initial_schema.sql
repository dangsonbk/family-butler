-- Family Butler Stage 1 Schema (Cloudflare D1 / SQLite)
-- Combines core family management + ported Hannah Schedule tables + modular config

-- 1. Family Members & Groups (parents, children, elders, guests)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT,
  group_role TEXT NOT NULL DEFAULT 'parent', -- 'parent' | 'child' | 'elder' | 'guest'
  avatar TEXT NOT NULL DEFAULT '👤',
  points INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Family Tasks, Notes, Reminders & Trip Plans
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  type TEXT NOT NULL DEFAULT 'task',        -- 'task' | 'note' | 'reminder' | 'trip_plan'
  assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  due_at TEXT,                              -- ISO date/datetime e.g. '2026-12-30'
  recurrence TEXT NOT NULL DEFAULT 'none',  -- 'none' | 'daily' | 'weekly' | 'monthly'
  priority TEXT NOT NULL DEFAULT 'normal',  -- 'low' | 'normal' | 'high'
  status TEXT NOT NULL DEFAULT 'todo',      -- 'todo' | 'doing' | 'done'
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. Family Finance (Income & Outcome)
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  type TEXT NOT NULL,                       -- 'income' | 'outcome'
  category TEXT NOT NULL DEFAULT 'general', -- 'electric' | 'water' | 'food' | 'education' | 'vehicle' | 'salary' | 'general'
  amount INTEGER NOT NULL,                  -- VND integer
  occurred_at TEXT NOT NULL,                -- YYYY-MM-DD
  source TEXT NOT NULL DEFAULT 'manual',    -- 'manual' | 'telegram_ocr' | 'macrodroid' | 'api'
  external_ref TEXT,
  note TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 4. Dynamic Module Configurations (1 Cron Dispatcher reads this)
CREATE TABLE IF NOT EXISTS module_configs (
  module_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  schedule_type TEXT NOT NULL DEFAULT 'daily_at', -- 'interval_15m' | 'daily_at' | 'manual'
  run_at TEXT DEFAULT '07:00',                    -- HH:MM comma-separated
  settings_json TEXT NOT NULL DEFAULT '{}',
  last_run_at TEXT,
  last_status TEXT
);

-- 5. AI Butler Insights & Module Reports
CREATE TABLE IF NOT EXISTS ai_insights (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  module_id TEXT NOT NULL DEFAULT 'ai-butler',
  period TEXT NOT NULL DEFAULT 'daily',     -- 'daily' | 'weekly' | 'on_demand'
  summary_text TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 6. Embedded Device API Tokens (hashed or scoped keys)
CREATE TABLE IF NOT EXISTS device_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_name TEXT NOT NULL,
  token_value TEXT NOT NULL UNIQUE,
  scopes TEXT NOT NULL DEFAULT 'read:today',
  last_seen_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ============================================================================
-- PORTED FROM D:\Projects\hannah_schedule (Kids Corner: Timetable, Todos, Routine)
-- ============================================================================

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schedule (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day_of_week INTEGER NOT NULL, -- 2: Thu 2 .. 8: Chu nhat
  subject_name TEXT NOT NULL,
  time_range TEXT NOT NULL,
  type TEXT NOT NULL,           -- 'main' | 'extra'
  color TEXT NOT NULL           -- 'pink' | 'purple' | 'blue' | 'green' | 'orange'
);

CREATE TABLE IF NOT EXISTS todos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_name TEXT NOT NULL,
  repeat TEXT NOT NULL,         -- 'once' | 'daily' | 'weekly'
  day_of_week INTEGER,
  due_date TEXT,
  completed_dates TEXT          -- JSON array e.g. '["2026-12-29"]'
);

CREATE TABLE IF NOT EXISTS routine (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  time TEXT NOT NULL,           -- 'HH:MM'
  activity TEXT NOT NULL,
  icon TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  content TEXT NOT NULL,
  color TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  date TEXT NOT NULL,           -- YYYY-MM-DD
  color TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS competitions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  date TEXT NOT NULL,
  time TEXT,
  goal TEXT NOT NULL,
  status TEXT NOT NULL,         -- 'upcoming' | 'completed'
  icon TEXT NOT NULL
);

-- ============================================================================
-- SEED DATA (Idempotent)
-- ============================================================================

INSERT OR IGNORE INTO users (id, name, group_role, avatar, points) VALUES
  (1, 'Bố', 'parent', '👨', 0),
  (2, 'Mẹ', 'parent', '👩', 0),
  (3, 'Hannah', 'child', '🦄', 120);

INSERT OR IGNORE INTO settings (key, value) VALUES
  ('childName', 'Hannah'),
  ('avatar', '🦄'),
  ('theme', 'warm'),
  ('icalUrl', '');

INSERT OR IGNORE INTO module_configs (module_id, name, description, enabled, schedule_type, run_at, settings_json) VALUES
  ('lunar-calendar', 'Âm lịch & Cúng Rằm', 'Tự động quy đổi Âm lịch Việt Nam, nhắc trước ngày Rằm (15) và Mùng 1.', 1, 'daily_at', '07:00', '{"remind_days_before": 1}'),
  ('ai-butler', 'AI Quản gia Tổng hợp', 'Sử dụng Cloudflare Workers AI phân tích công việc, bài tập và chi tiêu gia đình.', 1, 'daily_at', '20:00', '{"model": "@cf/meta/llama-3.1-8b-instruct-fast"}');

INSERT OR IGNORE INTO tasks (id, title, description, type, assigned_to, created_by, due_at, recurrence, priority, status) VALUES
  (1, 'Đổ rác trước 19:00', 'Phân loại rác hữu cơ và tái chế', 'reminder', 1, 2, date('now'), 'daily', 'high', 'todo'),
  (2, 'Rửa xe & kiểm tra lốp', 'Cuối tuần mang xe đi rửa và bơm lốp', 'task', 1, 1, date('now', '+2 days'), 'weekly', 'normal', 'todo'),
  (3, 'Chuẩn bị kế hoạch đi chơi cuối tuần', 'Chọn địa điểm picnic hoặc công viên', 'trip_plan', 2, 1, date('now', '+4 days'), 'none', 'normal', 'doing');

INSERT OR IGNORE INTO transactions (id, user_id, type, category, amount, occurred_at, source, note) VALUES
  (1, 1, 'income', 'salary', 35000000, strftime('%Y-%m-01', 'now'), 'manual', 'Lương tháng'),
  (2, 2, 'outcome', 'electric', 1250000, date('now', '-3 days'), 'manual', 'Tiền điện tháng này'),
  (3, 2, 'outcome', 'food', 420000, date('now', '-1 day'), 'manual', 'Đi siêu thị cuối tuần');

-- Note: Create device tokens at runtime via D1 or dashboard; never commit real tokens in migrations.
