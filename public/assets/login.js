let isSetupMode = false;

async function init() {
  const errEl = document.getElementById("login-error");
  try {
    const res = await fetch("/api/v1/auth/status");
    const data = await res.json();

    if (!res.ok) {
      errEl.textContent = data.error || "Không thể kết nối cơ sở dữ liệu.";
      document.getElementById("submit-btn").disabled = true;
      return;
    }

    if (data.authenticated) {
      window.location.href = data.currentUser?.role === "child" ? "/kids.html" : "/";
      return;
    }

    isSetupMode = Boolean(data.needsSetup);
    if (isSetupMode) {
      document.getElementById("setup-banner").style.display = "block";
      document.getElementById("name-field").style.display = "flex";
      document.getElementById("login-subtitle").textContent = "Thiết lập tài khoản quản trị lần đầu.";
      document.getElementById("submit-btn").textContent = "Tạo tài khoản & Đăng nhập";
      document.getElementById("username-input").value = "bo";
    }
  } catch {
    errEl.textContent = "Lỗi kết nối tới máy chủ.";
  }
}

document.getElementById("auth-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errEl = document.getElementById("login-error");
  errEl.textContent = "";

  const username = document.getElementById("username-input").value.trim();
  const password = document.getElementById("password-input").value;
  const name = document.getElementById("name-input").value.trim();

  const endpoint = isSetupMode ? "/api/v1/auth/setup" : "/api/v1/auth/login";
  const payload = isSetupMode ? { name, username, password } : { username, password };

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();

  if (!res.ok) {
    errEl.textContent = data.error || "Đăng nhập thất bại.";
    return;
  }

  window.location.href = data.user?.group_role === "child" || data.user?.role === "child"
    ? "/kids.html"
    : "/";
});

init();
