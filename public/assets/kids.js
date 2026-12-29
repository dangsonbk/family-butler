const todayStr = () => new Date().toISOString().slice(0, 10);
const daysMap = { 2: "Thứ 2", 3: "Thứ 3", 4: "Thứ 4", 5: "Thứ 5", 6: "Thứ 6", 7: "Thứ 7", 8: "Chủ nhật" };

const api = async (url, options = {}) => {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (res.status === 401) {
    window.location.href = "/login.html";
    return {};
  }
  return res.json();
};

function esc(s) {
  return String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

let state = {};

async function loadKidsState() {
  state = await api("/api/v1/kids/state");
  document.getElementById("kid-name").textContent = state.childName || "Hannah";
  document.getElementById("kid-avatar").textContent = state.avatar || "🦄";

  const today = todayStr();
  const todos = state.todos || [];
  const doneCount = todos.filter((t) => (t.completed_dates || []).includes(today)).length;
  document.getElementById("todo-progress").textContent = `${doneCount}/${todos.length}`;

  document.getElementById("kid-todo-list").innerHTML = todos.length
    ? todos.map((t) => {
        const isDone = (t.completed_dates || []).includes(today);
        return `
          <div class="list-item ${isDone ? "done" : ""}">
            <div class="item-left">
              <input type="checkbox" ${isDone ? "checked" : ""} data-toggle-todo="${t.id}">
              <div>
                <div class="item-title">${esc(t.task_name)}</div>
                <div class="item-meta"><span class="badge">${esc(t.repeat)}</span></div>
              </div>
            </div>
            <button class="btn btn-sm" data-del-todo="${t.id}">Xóa</button>
          </div>
        `;
      }).join("")
    : `<p class="item-meta">Chưa có bài tập hay thói quen nào.</p>`;

  const sched = state.schedule || [];
  document.getElementById("kid-schedule-list").innerHTML = sched.length
    ? sched.map((s) => `
        <div class="list-item">
          <div>
            <div class="item-title">${esc(daysMap[s.day_of_week] || s.day_of_week)} · ${esc(s.subject_name)}</div>
            <div class="item-meta mono">${esc(s.time_range)} · <span class="badge">${s.type === "extra" ? "Học thêm" : "Chính khóa"}</span></div>
          </div>
          <button class="btn btn-sm" data-del-sched="${s.id}">Xóa</button>
        </div>
      `).join("")
    : `<p class="item-meta">Chưa có thời khóa biểu.</p>`;

  const routine = state.routine || [];
  document.getElementById("kid-routine-list").innerHTML = routine.length
    ? routine.map((r) => `
        <div class="list-item">
          <div class="item-left">
            <span>${esc(r.icon)}</span>
            <div>
              <div class="item-title">${esc(r.activity)}</div>
              <div class="item-meta mono">${esc(r.time)}</div>
            </div>
          </div>
          <button class="btn btn-sm" data-del-routine="${r.id}">Xóa</button>
        </div>
      `).join("")
    : `<p class="item-meta">Chưa có lịch sinh hoạt.</p>`;

  const notes = state.notes || [];
  document.getElementById("kid-note-list").innerHTML = notes.length
    ? notes.map((n) => `
        <div class="list-item">
          <div class="item-title">${esc(n.content)}</div>
          <button class="btn btn-sm" data-del-note="${n.id}">Xóa</button>
        </div>
      `).join("")
    : `<p class="item-meta">Chưa có ghi chú.</p>`;
}

document.getElementById("kid-todo-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await api("/api/v1/kids/todos", {
    method: "POST",
    body: JSON.stringify({
      task_name: document.getElementById("kid-todo-name").value.trim(),
      repeat: document.getElementById("kid-todo-repeat").value,
    }),
  });
  e.target.reset();
  document.getElementById("btn-logout").addEventListener("click", async () => {
  await api("/api/v1/auth/logout", { method: "POST" });
  window.location.href = "/login.html";
});

loadKidsState();
});

document.getElementById("kid-schedule-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await api("/api/v1/kids/schedule", {
    method: "POST",
    body: JSON.stringify({
      day_of_week: Number(document.getElementById("sched-day").value),
      subject_name: document.getElementById("sched-subject").value.trim(),
      time_range: document.getElementById("sched-time").value.trim(),
      type: document.getElementById("sched-type").value,
      color: "blue",
    }),
  });
  e.target.reset();
  document.getElementById("btn-logout").addEventListener("click", async () => {
  await api("/api/v1/auth/logout", { method: "POST" });
  window.location.href = "/login.html";
});

loadKidsState();
});

document.getElementById("kid-routine-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await api("/api/v1/kids/routine", {
    method: "POST",
    body: JSON.stringify({
      time: document.getElementById("routine-time").value,
      activity: document.getElementById("routine-activity").value.trim(),
      icon: document.getElementById("routine-icon").value.trim() || "⏰",
    }),
  });
  e.target.reset();
  document.getElementById("btn-logout").addEventListener("click", async () => {
  await api("/api/v1/auth/logout", { method: "POST" });
  window.location.href = "/login.html";
});

loadKidsState();
});

document.getElementById("kid-note-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await api("/api/v1/kids/notes", {
    method: "POST",
    body: JSON.stringify({
      content: document.getElementById("kid-note-content").value.trim(),
      color: "yellow",
    }),
  });
  e.target.reset();
  document.getElementById("btn-logout").addEventListener("click", async () => {
  await api("/api/v1/auth/logout", { method: "POST" });
  window.location.href = "/login.html";
});

loadKidsState();
});

document.body.addEventListener("click", async (e) => {
  const t = e.target;
  if (t.dataset.toggleTodo) {
    const id = Number(t.dataset.toggleTodo);
    const todo = (state.todos || []).find((x) => x.id === id);
    if (!todo) return;
    const today = todayStr();
    const dates = new Set(todo.completed_dates || []);
    if (dates.has(today)) dates.delete(today);
    else dates.add(today);
    await api(`/api/v1/kids/todos/${id}/toggle`, {
      method: "PUT",
      body: JSON.stringify({ completed_dates: Array.from(dates) }),
    });
    document.getElementById("btn-logout").addEventListener("click", async () => {
  await api("/api/v1/auth/logout", { method: "POST" });
  window.location.href = "/login.html";
});

loadKidsState();
  } else if (t.dataset.delTodo) {
    await api(`/api/v1/kids/todos/${t.dataset.delTodo}`, { method: "DELETE" });
    document.getElementById("btn-logout").addEventListener("click", async () => {
  await api("/api/v1/auth/logout", { method: "POST" });
  window.location.href = "/login.html";
});

loadKidsState();
  } else if (t.dataset.delSched) {
    await api(`/api/v1/kids/schedule/${t.dataset.delSched}`, { method: "DELETE" });
    document.getElementById("btn-logout").addEventListener("click", async () => {
  await api("/api/v1/auth/logout", { method: "POST" });
  window.location.href = "/login.html";
});

loadKidsState();
  } else if (t.dataset.delRoutine) {
    await api(`/api/v1/kids/routine/${t.dataset.delRoutine}`, { method: "DELETE" });
    document.getElementById("btn-logout").addEventListener("click", async () => {
  await api("/api/v1/auth/logout", { method: "POST" });
  window.location.href = "/login.html";
});

loadKidsState();
  } else if (t.dataset.delNote) {
    await api(`/api/v1/kids/notes/${t.dataset.delNote}`, { method: "DELETE" });
    document.getElementById("btn-logout").addEventListener("click", async () => {
  await api("/api/v1/auth/logout", { method: "POST" });
  window.location.href = "/login.html";
});

loadKidsState();
  }
});

document.getElementById("btn-logout").addEventListener("click", async () => {
  await api("/api/v1/auth/logout", { method: "POST" });
  window.location.href = "/login.html";
});

loadKidsState();
