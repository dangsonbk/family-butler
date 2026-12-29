const fmtVND = (n) => new Intl.NumberFormat("vi-VN").format(Number(n || 0)) + "đ";

const api = async (url, options = {}) => {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  if (res.status === 401 && !url.includes("/api/v1/embedded/")) {
    window.location.href = "/login.html";
    return {};
  }
  return res.json();
};

const state = {
  users: [],
  tasks: [],
  transactions: [],
  modules: [],
};

function esc(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

async function loadAll() {
  const [fam, tasksRes, fin, mods, widgets, aiLatest] = await Promise.all([
    api("/api/v1/family"),
    api("/api/v1/tasks"),
    api("/api/v1/finance"),
    api("/api/v1/modules"),
    api("/api/v1/modules/widgets"),
    api("/api/v1/modules/ai-butler/latest"),
  ]);

  state.users = fam.users || [];
  state.tasks = tasksRes.tasks || [];
  state.transactions = fin.transactions || [];
  state.modules = mods.modules || [];

  const pendingCount = state.tasks.filter((t) => t.status !== "done").length;
  document.getElementById("stat-tasks").textContent = `${pendingCount}/${state.tasks.length}`;
  document.getElementById("stat-balance").textContent = fmtVND(fin.summary?.balance);
  document.getElementById("stat-inout").textContent =
    `Thu ${fmtVND(fin.summary?.income)} / Chi ${fmtVND(fin.summary?.outcome)}`;
  document.getElementById("stat-members").textContent = String(state.users.length);

  const lunarWidget = (widgets.widgets || []).find((w) => w.moduleId === "lunar-calendar");
  if (lunarWidget) {
    document.getElementById("stat-lunar").textContent = lunarWidget.summary.split(" - ")[0];
    document.getElementById("stat-lunar-alert").textContent =
      lunarWidget.level === "warn" ? "Sắp tới ngày cúng" : "Lịch Việt Nam";
  }

  document.getElementById("ai-box").textContent =
    aiLatest.insight?.summary_text ||
    "Chưa có phân tích nào. Bấm 'Phân tích ngay' để AI tổng hợp dữ liệu gia đình.";

  renderUserSelects();
  renderTasks();
  renderTransactions();
  renderUsers();
  renderModules();
}

function renderUserSelects() {
  const filterEl = document.getElementById("filter-assignee");
  const assignEl = document.getElementById("task-assignee");
  const currentFilter = filterEl.value;

  filterEl.innerHTML = `<option value="">Tất cả thành viên</option>` +
    state.users.map((u) => `<option value="${u.id}">${esc(u.avatar)} ${esc(u.name)}</option>`).join("");
  filterEl.value = currentFilter;

  assignEl.innerHTML = `<option value="">Chung cả nhà</option>` +
    state.users.map((u) => `<option value="${u.id}">${esc(u.avatar)} ${esc(u.name)}</option>`).join("");
}

function renderTasks() {
  const filterId = document.getElementById("filter-assignee").value;
  const list = filterId
    ? state.tasks.filter((t) => String(t.assigned_to) === filterId)
    : state.tasks;

  const container = document.getElementById("task-list");
  if (!list.length) {
    container.innerHTML = `<p class="item-meta">Chưa có công việc nào.</p>`;
    return;
  }

  container.innerHTML = list.map((t) => {
    const isDone = t.status === "done";
    const typeLabel = { task: "Việc nhà", reminder: "Nhắc việc", note: "Ghi chú", trip_plan: "Đi chơi" }[t.type] || t.type;
    return `
      <div class="list-item ${isDone ? "done" : ""}">
        <div class="item-left">
          <input type="checkbox" ${isDone ? "checked" : ""} data-toggle-task="${t.id}" data-next="${isDone ? "todo" : "done"}">
          <div>
            <div class="item-title">${esc(t.title)}</div>
            <div class="item-meta">
              <span class="badge">${esc(typeLabel)}</span>
              ${t.assignee_name ? `· ${esc(t.assignee_avatar || "")} ${esc(t.assignee_name)}` : "· Cả nhà"}
              ${t.due_at ? `· Hạn <span class="mono">${esc(t.due_at)}</span>` : ""}
            </div>
          </div>
        </div>
        <button class="btn btn-sm" data-del-task="${t.id}">Xóa</button>
      </div>
    `;
  }).join("");
}

function renderTransactions() {
  const container = document.getElementById("tx-list");
  if (!state.transactions.length) {
    container.innerHTML = `<p class="item-meta">Chưa có giao dịch nào.</p>`;
    return;
  }

  container.innerHTML = state.transactions.slice(0, 10).map((tx) => {
    const isIncome = tx.type === "income";
    return `
      <div class="list-item">
        <div>
          <div class="item-title">${esc(tx.note || tx.category)}</div>
          <div class="item-meta">
            <span class="badge">${esc(tx.category)}</span>
            <span class="mono">${esc(tx.occurred_at)}</span> · ${esc(tx.source)}
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <span class="mono ${isIncome ? "amount-in" : "amount-out"}">
            ${isIncome ? "+" : "-"}${fmtVND(tx.amount)}
          </span>
          <button class="btn btn-sm" data-del-tx="${tx.id}">Xóa</button>
        </div>
      </div>
    `;
  }).join("");
}

function renderUsers() {
  const container = document.getElementById("user-list");
  container.innerHTML = state.users.map((u) => `
    <div class="list-item">
      <div class="item-left">
        <span style="font-size:20px">${esc(u.avatar)}</span>
        <div>
          <div class="item-title">${esc(u.name)} <span class="mono item-meta">@${esc(u.username || "—")}</span></div>
          <div class="item-meta">Nhóm: <span class="badge">${esc(u.group_role)}</span> · <span class="mono">${u.points} điểm</span></div>
        </div>
      </div>
      <button class="btn btn-sm" data-set-pw="${u.id}" data-user-name="${esc(u.name)}">Đặt mật khẩu</button>
    </div>
  `).join("");
}

function renderModules() {
  const container = document.getElementById("module-list");
  container.innerHTML = state.modules.map((m) => `
    <div class="list-item">
      <div>
        <div class="item-title">${esc(m.name)} <span class="badge ${m.enabled ? "badge-ok" : ""}">${m.enabled ? "Bật" : "Tắt"}</span></div>
        <div class="item-meta">${esc(m.description)}</div>
        ${m.last_status ? `<div class="item-meta">Gần nhất: ${esc(m.last_status)}</div>` : ""}
      </div>
      <div style="display:flex;gap:6px;shrink:0">
        <button class="btn btn-sm" data-run-mod="${m.module_id}">Chạy</button>
        <button class="btn btn-sm" data-toggle-mod="${m.module_id}" data-next="${m.enabled ? 0 : 1}">${m.enabled ? "Tắt" : "Bật"}</button>
      </div>
    </div>
  `).join("");
}

// Event Listeners
document.getElementById("filter-assignee").addEventListener("change", renderTasks);

document.getElementById("task-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await api("/api/v1/tasks", {
    method: "POST",
    body: JSON.stringify({
      title: document.getElementById("task-title").value.trim(),
      type: document.getElementById("task-type").value,
      assigned_to: document.getElementById("task-assignee").value || null,
      due_at: document.getElementById("task-due").value || null,
    }),
  });
  e.target.reset();
  loadAll();
});

document.getElementById("tx-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await api("/api/v1/finance", {
    method: "POST",
    body: JSON.stringify({
      type: document.getElementById("tx-type").value,
      category: document.getElementById("tx-category").value,
      amount: Number(document.getElementById("tx-amount").value),
      note: document.getElementById("tx-note").value.trim(),
    }),
  });
  e.target.reset();
  loadAll();
});

document.getElementById("user-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await api("/api/v1/family", {
    method: "POST",
    body: JSON.stringify({
      name: document.getElementById("user-name").value.trim(),
      group_role: document.getElementById("user-role").value,
      avatar: document.getElementById("user-avatar").value.trim() || "👤",
    }),
  });
  e.target.reset();
  loadAll();
});

document.getElementById("btn-ai-run").addEventListener("click", async () => {
  const box = document.getElementById("ai-box");
  box.textContent = "Đang tổng hợp dữ liệu bằng Workers AI...";
  const res = await api("/api/v1/modules/ai-butler/analyze", { method: "POST" });
  box.textContent = res.summary || "Hoàn tất.";
});

const embeddedKeyInput = document.getElementById("embedded-api-key");
embeddedKeyInput.value = localStorage.getItem("fb_embedded_key") || "";

document.getElementById("btn-test-embedded").addEventListener("click", async () => {
  const key = embeddedKeyInput.value.trim();
  if (!key) {
    document.getElementById("embedded-preview").textContent = "Vui lòng nhập X-API-Key của thiết bị trước khi test.";
    return;
  }
  localStorage.setItem("fb_embedded_key", key);
  const data = await api("/api/v1/embedded/today", {
    headers: { "X-API-Key": key },
  });
  document.getElementById("embedded-preview").textContent = JSON.stringify(data, null, 2);
});

document.getElementById("btn-logout").addEventListener("click", async () => {
  await api("/api/v1/auth/logout", { method: "POST" });
  window.location.href = "/login.html";
});

document.body.addEventListener("click", async (e) => {
  const t = e.target;
  if (t.dataset.setPw) {
    const pw = window.prompt(`Nhập mật khẩu mới (tối thiểu 6 ký tự) cho ${t.dataset.userName}:`);
    if (!pw || pw.length < 6) return;
    await api("/api/v1/auth/set-password", {
      method: "POST",
      body: JSON.stringify({ user_id: Number(t.dataset.setPw), password: pw }),
    });
    alert("Đã cập nhật mật khẩu.");
  } else if (t.dataset.toggleTask) {
    await api(`/api/v1/tasks/${t.dataset.toggleTask}`, {
      method: "PATCH",
      body: JSON.stringify({ status: t.dataset.next }),
    });
    loadAll();
  } else if (t.dataset.delTask) {
    await api(`/api/v1/tasks/${t.dataset.delTask}`, { method: "DELETE" });
    loadAll();
  } else if (t.dataset.delTx) {
    await api(`/api/v1/finance/${t.dataset.delTx}`, { method: "DELETE" });
    loadAll();
  } else if (t.dataset.toggleMod) {
    await api(`/api/v1/modules/${t.dataset.toggleMod}`, {
      method: "PATCH",
      body: JSON.stringify({ enabled: Number(t.dataset.next) === 1 }),
    });
    loadAll();
  } else if (t.dataset.runMod) {
    await api(`/api/v1/modules/${t.dataset.runMod}/run`, { method: "POST" });
    loadAll();
  }
});

loadAll();
