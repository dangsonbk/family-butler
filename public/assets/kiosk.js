function updateClock() {
  const now = new Date();
  document.getElementById("kiosk-clock").textContent = now.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  });
  document.getElementById("kiosk-date").textContent = now.toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function getKioskToken() {
  const urlToken = new URLSearchParams(window.location.search).get("token");
  if (urlToken) {
    localStorage.setItem("fb_embedded_key", urlToken);
    return urlToken;
  }
  return localStorage.getItem("fb_embedded_key") || "";
}

async function refreshKiosk() {
  const token = getKioskToken();
  if (!token) {
    document.getElementById("kiosk-tasks").innerHTML =
      `<div class="kiosk-item">Chưa có API Key thiết bị. Mở URL dạng <code>?token=&lt;YOUR_TOKEN&gt;</code> để kích hoạt Kiosk.</div>`;
    document.getElementById("kiosk-ai").textContent = "Chờ cấu hình X-API-Key...";
    return;
  }

  try {
    const res = await fetch("/api/v1/embedded/today", {
      headers: { "X-API-Key": token },
    });
    const data = await res.json();
    if (!res.ok) {
      document.getElementById("kiosk-ai").textContent = data.error || "API Key không hợp lệ.";
      return;
    }

    const tasksEl = document.getElementById("kiosk-tasks");
    if (!data.tasks || !data.tasks.length) {
      tasksEl.innerHTML = `<div class="kiosk-item">Hôm nay không còn việc tồn đọng.</div>`;
    } else {
      tasksEl.innerHTML = data.tasks.map((t) => `<div class="kiosk-item">• ${t}</div>`).join("");
    }

    document.getElementById("kiosk-homework").textContent =
      `Bài tập / thói quen chưa tick: ${data.homework_pending ?? 0} mục`;
    document.getElementById("kiosk-lunar").textContent =
      data.lunar_alert || `Âm lịch: ${data.lunar || "—"}`;
    document.getElementById("kiosk-ai").textContent = data.butler_note || "";
  } catch {
    document.getElementById("kiosk-ai").textContent = "Mất kết nối tạm thời với máy chủ.";
  }
}

updateClock();
refreshKiosk();
setInterval(updateClock, 10000);
setInterval(refreshKiosk, 60000);
