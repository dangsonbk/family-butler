import { Hono } from "hono";
import { deleteCookie, setCookie } from "hono/cookie";
import {
  createSessionToken,
  getAuthSecret,
  getSessionFromContext,
  hashPassword,
  requireParent,
  requireSession,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from "../core/session.ts";
import type { Env, GroupRole, SessionPayload } from "../types.ts";

export const authRoutes = new Hono<{ Bindings: Env; Variables: { user: SessionPayload } }>();

function setSessionCookie(c: any, token: string) {
  const isHttps = new URL(c.req.url).protocol === "https:";
  setCookie(c, SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: "Lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

authRoutes.get("/status", async (c) => {
  try {
    const [countRow, session] = await Promise.all([
      c.env.DB.prepare("SELECT COUNT(*) as cnt FROM users WHERE password_hash IS NOT NULL").first<{
        cnt: number;
      }>(),
      getSessionFromContext(c),
    ]);

    return c.json({
      authenticated: Boolean(session),
      currentUser: session,
      needsSetup: (countRow?.cnt ?? 0) === 0,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Database error";
    return c.json({ error: `Lỗi cơ sở dữ liệu: ${msg}` }, 500);
  }
});

/**
 * First-time admin setup: only works when NO user has a password_hash yet.
 */
authRoutes.post("/setup", async (c) => {
  const existing = await c.env.DB.prepare(
    "SELECT COUNT(*) as cnt FROM users WHERE password_hash IS NOT NULL",
  ).first<{ cnt: number }>();

  if ((existing?.cnt ?? 0) > 0) {
    return c.json({ error: "Hệ thống đã được thiết lập tài khoản quản trị." }, 403);
  }

  const body = await c.req.json();
  const username = String(body?.username ?? "").trim().toLowerCase();
  const password = String(body?.password ?? "");
  const name = String(body?.name ?? "Bố").trim() || "Bố";

  if (username.length < 2 || password.length < 6) {
    return c.json({ error: "Username tối thiểu 2 ký tự, mật khẩu tối thiểu 6 ký tự." }, 400);
  }

  const passwordHash = await hashPassword(password);
  const matched = await c.env.DB.prepare("SELECT id, name, group_role, avatar FROM users WHERE username = ?")
    .bind(username)
    .first<{ id: number; name: string; group_role: GroupRole; avatar: string }>();

  let user: { id: number; name: string; group_role: GroupRole; avatar: string };
  if (matched) {
    await c.env.DB.prepare("UPDATE users SET password_hash = ?, group_role = 'parent' WHERE id = ?")
      .bind(passwordHash, matched.id)
      .run();
    user = { ...matched, group_role: "parent" };
  } else {
    const inserted = await c.env.DB.prepare(
      "INSERT INTO users (name, username, group_role, avatar, password_hash) VALUES (?, ?, 'parent', '👨', ?) RETURNING id, name, group_role, avatar",
    )
      .bind(name, username, passwordHash)
      .first<{ id: number; name: string; group_role: GroupRole; avatar: string }>();
    user = inserted!;
  }

  const secret = await getAuthSecret(c.env);
  if (!secret) return c.json({ error: "Không thể khởi tạo khóa phiên." }, 500);

  const token = await createSessionToken(
    { uid: user.id, name: user.name, role: user.group_role, avatar: user.avatar },
    secret,
  );
  setSessionCookie(c, token);

  return c.json({ success: true, user });
});

authRoutes.post("/login", async (c) => {
  const body = await c.req.json();
  const username = String(body?.username ?? "").trim().toLowerCase();
  const password = String(body?.password ?? "");

  if (!username || !password) {
    return c.json({ error: "Vui lòng nhập tên đăng nhập và mật khẩu." }, 400);
  }

  const user = await c.env.DB.prepare(
    "SELECT id, name, username, group_role, avatar, password_hash FROM users WHERE LOWER(username) = ?",
  )
    .bind(username)
    .first<{
      id: number;
      name: string;
      username: string;
      group_role: GroupRole;
      avatar: string;
      password_hash: string | null;
    }>();

  if (!user || !user.password_hash) {
    return c.json({ error: "Sai tên đăng nhập hoặc mật khẩu." }, 401);
  }

  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    return c.json({ error: "Sai tên đăng nhập hoặc mật khẩu." }, 401);
  }

  const secret = await getAuthSecret(c.env);
  if (!secret) return c.json({ error: "Không thể khởi tạo khóa phiên." }, 500);

  const token = await createSessionToken(
    { uid: user.id, name: user.name, role: user.group_role, avatar: user.avatar },
    secret,
  );
  setSessionCookie(c, token);

  return c.json({
    success: true,
    user: { uid: user.id, name: user.name, role: user.group_role, avatar: user.avatar },
  });
});

authRoutes.post("/logout", (c) => {
  deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });
  return c.json({ success: true });
});

authRoutes.get("/me", requireSession, (c) => {
  return c.json({ user: c.get("user") });
});

authRoutes.post("/set-password", requireSession, requireParent, async (c) => {
  const body = await c.req.json();
  const targetUserId = Number(body?.user_id);
  const newPassword = String(body?.password ?? "");
  const username = body?.username ? String(body.username).trim().toLowerCase() : null;

  if (!targetUserId || newPassword.length < 6) {
    return c.json({ error: "Mật khẩu phải có ít nhất 6 ký tự." }, 400);
  }

  const hashed = await hashPassword(newPassword);
  await c.env.DB.prepare(
    "UPDATE users SET password_hash = ?, username = COALESCE(?, username) WHERE id = ?",
  )
    .bind(hashed, username, targetUserId)
    .run();

  return c.json({ success: true });
});
