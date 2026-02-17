const API_BASE = "http://localhost:4000";

// ---------- helpers ----------
function $(id) { return document.getElementById(id); }

function setMsg(text, isError = true) {
  const el = $("msg");
  if (!el) return;
  el.textContent = text || "";
  el.style.color = isError ? "#b00020" : "#0b6b2b";
}

function getToken() {
  return localStorage.getItem("token");
}

function setToken(token) {
  localStorage.setItem("token", token);
}

function clearToken() {
  localStorage.removeItem("token");
}

async function api(path, { method = "GET", body = null, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (auth) {
    const token = getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : null
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data.error || `Request failed: ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

// ---------- page detection ----------
const isLoginPage = window.location.pathname.endsWith("login.html") || window.location.pathname.endsWith("/");
const isDashboardPage = window.location.pathname.endsWith("dashboard.html");

// ---------- LOGIN PAGE ----------
async function handleRegister() {
  try {
    setMsg("");
    const name = $("r_name").value.trim();
    const email = $("r_email").value.trim();
    const password = $("r_pass").value;

    if (!name || !email || !password) {
      setMsg("Please fill all register fields.");
      return;
    }

    await api("/api/auth/register", {
      method: "POST",
      auth: false,
      body: { name, email, password }
    });

    setMsg("Registered successfully. Now login.", false);
  } catch (e) {
    setMsg(e.message);
  }
}

async function handleLogin() {
  try {
    setMsg("");
    const email = $("l_email").value.trim();
    const password = $("l_pass").value;

    if (!email || !password) {
      setMsg("Please fill login fields.");
      return;
    }

    const result = await api("/api/auth/login", {
      method: "POST",
      auth: false,
      body: { email, password }
    });

    setToken(result.token);
    window.location.href = "dashboard.html";
  } catch (e) {
    setMsg(e.message);
  }
}

// ---------- DASHBOARD PAGE ----------
function renderApplications(apps) {
  const container = $("apps");
  container.innerHTML = "";

  if (!apps.length) {
    container.innerHTML = `<div class="small">No applications yet. Add one above.</div>`;
    return;
  }

  for (const a of apps) {
    const card = document.createElement("div");
    card.className = "app-card";

    const interviews = (a.interviews || []).map(i =>
      `<li>${escapeHtml(i.roundName)} — ${new Date(i.dateTime).toLocaleString()} (${escapeHtml(i.mode || "Online")})</li>`
    ).join("");

    const tasks = (a.tasks || []).map(t =>
      `<li>
        <span class="badge">${t.done ? "Done" : "Pending"}</span>
        ${escapeHtml(t.title)} ${t.dueDate ? `— <span class="small">${new Date(t.dueDate).toLocaleDateString()}</span>` : ""}
        <button class="secondary" data-action="toggleTask" data-appid="${a._id}" data-taskid="${t._id}">
          Toggle
        </button>
      </li>`
    ).join("");

    card.innerHTML = `
      <div class="app-top">
        <div>
          <div><strong>${escapeHtml(a.company)}</strong> — ${escapeHtml(a.role)}</div>
          <div class="small">Created: ${new Date(a.createdAt).toLocaleString()}</div>
        </div>
        <div class="badge">${escapeHtml(a.status)}</div>
      </div>

      <div class="inline">
        <select data-action="statusSelect" data-appid="${a._id}">
          ${["Draft","Applied","Interviewing","Offer","Rejected","Accepted"].map(s =>
            `<option ${s === a.status ? "selected" : ""}>${s}</option>`
          ).join("")}
        </select>
        <button class="secondary" data-action="deleteApp" data-appid="${a._id}">Delete</button>
      </div>

      <div class="subsection">
        <strong>Add Interview</strong>
        <div class="inline">
          <input data-action="interviewRound" data-appid="${a._id}" placeholder="Round name (e.g., HR)" />
          <input data-action="interviewDate" data-appid="${a._id}" type="datetime-local" />
          <select data-action="interviewMode" data-appid="${a._id}">
            <option>Online</option>
            <option>Onsite</option>
            <option>Phone</option>
          </select>
          <button data-action="addInterview" data-appid="${a._id}">Add</button>
        </div>

        ${(a.interviews && a.interviews.length) ? `<ul class="list">${interviews}</ul>` : `<div class="small">No interviews yet.</div>`}
      </div>

      <div class="subsection">
        <strong>Add Task</strong>
        <div class="inline">
          <input data-action="taskTitle" data-appid="${a._id}" placeholder="Task (e.g., Revise arrays)" />
          <input data-action="taskDue" data-appid="${a._id}" type="date" />
          <button data-action="addTask" data-appid="${a._id}">Add</button>
        </div>

        ${(a.tasks && a.tasks.length) ? `<ul class="list">${tasks}</ul>` : `<div class="small">No tasks yet.</div>`}
      </div>
    `;

    container.appendChild(card);
  }

  // delegate button actions
  container.querySelectorAll("button[data-action]").forEach(btn => {
    btn.addEventListener("click", onCardAction);
  });

  // status changes
  container.querySelectorAll("select[data-action='statusSelect']").forEach(sel => {
    sel.addEventListener("change", onStatusChange);
  });
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function loadApplications() {
  try {
    setMsg("");
    const apps = await api("/api/applications");
    renderApplications(apps);
  } catch (e) {
    setMsg(e.message);
    if (e.message.toLowerCase().includes("token")) {
      clearToken();
      window.location.href = "login.html";
    }
  }
}

async function addApplication() {
  try {
    setMsg("");
    const company = $("company").value.trim();
    const role = $("role").value.trim();
    const status = $("status").value;

    if (!company || !role) {
      setMsg("Company and role are required.");
      return;
    }

    await api("/api/applications", {
      method: "POST",
      body: { company, role, status }
    });

    $("company").value = "";
    $("role").value = "";
    $("status").value = "Draft";

    await loadApplications();
    setMsg("Application added.", false);
  } catch (e) {
    setMsg(e.message);
  }
}

async function onStatusChange(e) {
  const appId = e.target.dataset.appid;
  const newStatus = e.target.value;

  try {
    await api(`/api/applications/${appId}`, {
      method: "PUT",
      body: { status: newStatus }
    });
    setMsg("Status updated.", false);
  } catch (err) {
    setMsg(err.message);
  }
}

async function onCardAction(e) {
  const action = e.target.dataset.action;
  const appId = e.target.dataset.appid;

  try {
    if (action === "deleteApp") {
      await api(`/api/applications/${appId}`, { method: "DELETE" });
      await loadApplications();
      setMsg("Deleted application.", false);
      return;
    }

    if (action === "addInterview") {
      const round = document.querySelector(`input[data-action="interviewRound"][data-appid="${appId}"]`).value.trim();
      const dt = document.querySelector(`input[data-action="interviewDate"][data-appid="${appId}"]`).value;
      const mode = document.querySelector(`select[data-action="interviewMode"][data-appid="${appId}"]`).value;

      if (!round || !dt) {
        setMsg("Interview round name and date/time are required.");
        return;
      }

      await api(`/api/applications/${appId}/interviews`, {
        method: "POST",
        body: {
          roundName: round,
          dateTime: new Date(dt).toISOString(),
          mode,
          locationLink: ""
        }
      });

      await loadApplications();
      setMsg("Interview added.", false);
      return;
    }

    if (action === "addTask") {
      const title = document.querySelector(`input[data-action="taskTitle"][data-appid="${appId}"]`).value.trim();
      const due = document.querySelector(`input[data-action="taskDue"][data-appid="${appId}"]`).value;

      if (!title) {
        setMsg("Task title is required.");
        return;
      }

      await api(`/api/applications/${appId}/tasks`, {
        method: "POST",
        body: {
          title,
          dueDate: due ? new Date(due).toISOString() : null
        }
      });

      await loadApplications();
      setMsg("Task added.", false);
      return;
    }

    if (action === "toggleTask") {
      const taskId = e.target.dataset.taskid;
      await api(`/api/applications/${appId}/tasks/${taskId}`, { method: "PATCH" });
      await loadApplications();
      setMsg("Task toggled.", false);
      return;
    }
  } catch (err) {
    setMsg(err.message);
  }
}

function logout() {
  clearToken();
  window.location.href = "login.html";
}

// ---------- wire up ----------
if (isLoginPage) {
  // if already logged in, go dashboard
  if (getToken()) window.location.href = "dashboard.html";

  $("btnRegister")?.addEventListener("click", handleRegister);
  $("btnLogin")?.addEventListener("click", handleLogin);
}

if (isDashboardPage) {
  if (!getToken()) window.location.href = "login.html";

  $("btnLogout")?.addEventListener("click", logout);
  $("btnAddApp")?.addEventListener("click", addApplication);
  $("btnRefresh")?.addEventListener("click", loadApplications);

  loadApplications();
}
