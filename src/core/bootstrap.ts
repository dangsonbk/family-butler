let initialized = false;

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    username TEXT UNIQUE,
    email TEXT,
    group_role TEXT NOT NULL DEFAULT 'parent',
    avatar TEXT NOT NULL DEFAULT '👤',
    points INTEGER NOT NULL DEFAULT 0,
    password_hash TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    type TEXT NOT NULL DEFAULT 'task',
    assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    due_at TEXT,
    recurrence TEXT NOT NULL DEFAULT 'none',
    priority TEXT NOT NULL DEFAULT 'normal',
    status TEXT NOT NULL DEFAULT 'todo',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    type TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    amount INTEGER NOT NULL,
    occurred_at TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'manual',
    external_ref TEXT,
    note TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS module_configs (
    module_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    schedule_type TEXT NOT NULL DEFAULT 'daily_at',
    run_at TEXT DEFAULT '07:00',
    settings_json TEXT NOT NULL DEFAULT '{}',
    last_run_at TEXT,
    last_status TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS ai_insights (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    module_id TEXT NOT NULL DEFAULT 'ai-butler',
    period TEXT NOT NULL DEFAULT 'daily',
    summary_text TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS device_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_name TEXT NOT NULL,
    token_value TEXT NOT NULL UNIQUE,
    scopes TEXT NOT NULL DEFAULT 'read:today',
    last_seen_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS schedule (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day_of_week INTEGER NOT NULL,
    subject_name TEXT NOT NULL,
    time_range TEXT NOT NULL,
    type TEXT NOT NULL,
    color TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS todos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_name TEXT NOT NULL,
    repeat TEXT NOT NULL,
    day_of_week INTEGER,
    due_date TEXT,
    completed_dates TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS routine (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    time TEXT NOT NULL,
    activity TEXT NOT NULL,
    icon TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content TEXT NOT NULL,
    color TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    color TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS competitions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    date TEXT NOT NULL,
    time TEXT,
    goal TEXT NOT NULL,
    status TEXT NOT NULL,
    icon TEXT NOT NULL
  )`,
  `INSERT OR IGNORE INTO users (id, name, username, group_role, avatar, points) VALUES
    (1, 'Bố', 'bo', 'parent', '👨', 0),
    (2, 'Mẹ', 'me', 'parent', '👩', 0),
    (3, 'Hannah', 'hannah', 'child', '🦄', 120)`,
  `INSERT OR IGNORE INTO settings (key, value) VALUES
    ('childName', 'Hannah'),
    ('avatar', '🦄'),
    ('theme', 'warm'),
    ('icalUrl', '')`,
  `INSERT OR IGNORE INTO module_configs (module_id, name, description, enabled, schedule_type, run_at, settings_json) VALUES
    ('lunar-calendar', 'Âm lịch & Cúng Rằm', 'Tự động quy đổi Âm lịch Việt Nam, nhắc trước ngày Rằm (15) và Mùng 1.', 1, 'daily_at', '07:00', '{"remind_days_before": 1}'),
    ('ai-butler', 'AI Quản gia Tổng hợp', 'Sử dụng Cloudflare Workers AI phân tích công việc, bài tập và chi tiêu gia đình.', 1, 'daily_at', '20:00', '{"model": "@cf/meta/llama-3.1-8b-instruct-fast"}')`,
];

const SAFE_ALTERS = [
  "ALTER TABLE users ADD COLUMN username TEXT",
  "ALTER TABLE users ADD COLUMN password_hash TEXT",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username)",
  "UPDATE users SET username = 'bo' WHERE id = 1 AND username IS NULL",
  "UPDATE users SET username = 'me' WHERE id = 2 AND username IS NULL",
  "UPDATE users SET username = 'hannah' WHERE id = 3 AND username IS NULL",
];

/**
 * Ensures D1 schema and default seed rows exist once per Worker isolate.
 */
export async function ensureDatabaseReady(db: D1Database | undefined): Promise<void> {
  if (initialized || !db) return;
  await db.batch(SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)));
  for (const sql of SAFE_ALTERS) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Ignore if column/index already exists
    }
  }
  initialized = true;
}
