const tasksBody = document.querySelector("#tasksBody");
const taskModal = document.querySelector("#taskModal");
const taskForm = document.querySelector("#taskForm");
const pageMessage = document.querySelector("#pageMessage");
let currentUser = null;

const fields = {
  title: document.querySelector("#title"),
  description: document.querySelector("#description"),
  due_date: document.querySelector("#dueDate"),
  completion_date: document.querySelector("#completionDate"),
  complexity: document.querySelector("#complexity"),
  estimated_time: document.querySelector("#estimatedTime"),
  executor: document.querySelector("#executor"),
  status: document.querySelector("#status"),
  task_type: document.querySelector("#taskType")
};

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[char]);
}

function formatDate(value) {
  if (!value) return "—";
  const parts = value.split("-");
  return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : value;
}

function showMessage(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle("error-message", isError);
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));

  if (response.status === 401) {
    window.location.href = "/login.html";
    throw new Error("Сеанс завершён.");
  }

  if (!response.ok) throw new Error(data.error || "Произошла ошибка.");
  return data;
}

async function initialize() {
  try {
    const data = await api("/api/me");
    currentUser = data.user;

    const isManager = currentUser.role === "manager";
    document.querySelector("#userBadge").textContent =
      `${currentUser.login} · ${isManager ? "Менеджер" : "Пользователь"}`;

    document.querySelector("#addTaskButton").classList.toggle("hidden", !isManager);
    document.querySelector("#executorFilterWrap").classList.toggle("hidden", !isManager);
    document.querySelectorAll(".manager-column").forEach((el) => {
      el.classList.toggle("hidden", !isManager);
    });

    if (isManager) await loadExecutors();
    await loadTasks();
  } catch (error) {
    showMessage(pageMessage, error.message, true);
  }
}

async function loadExecutors() {
  const data = await api("/api/executors");
  const select = document.querySelector("#executorFilter");
  select.innerHTML = '<option value="">Все исполнители</option>';

  data.executors.forEach((executor) => {
    const option = document.createElement("option");
    option.value = executor;
    option.textContent = executor;
    select.append(option);
  });
}

async function loadTasks() {
  const status = document.querySelector("#statusFilter").value;
  const executor = currentUser.role === "manager"
    ? document.querySelector("#executorFilter").value
    : "";

  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (executor) params.set("executor", executor);

  const data = await api(`/api/tasks?${params.toString()}`);
  renderTasks(data.tasks);
}

function renderTasks(tasks) {
  document.querySelector("#taskCount").textContent = `Найдено задач: ${tasks.length}`;

  if (!tasks.length) {
    tasksBody.innerHTML = '<tr><td colspan="6" class="empty-state">По выбранным фильтрам задач нет.</td></tr>';
    return;
  }

  const isManager = currentUser.role === "manager";

  tasksBody.innerHTML = tasks.map((task) => `
    <tr>
      <td>
        <div class="task-name">${escapeHTML(task.title)}</div>
        <div class="task-description">${escapeHTML(task.task_type)} · ${escapeHTML(task.estimated_time)} ч.</div>
      </td>
      <td>${escapeHTML(task.executor)}</td>
      <td>${formatDate(task.due_date)}</td>
      <td>${escapeHTML(task.complexity)}</td>
      <td><span class="status status-${statusClass(task.status)}">${escapeHTML(task.status)}</span></td>
      ${isManager ? `
        <td class="actions-cell">
          <button class="small-action" data-edit="${task.id}" type="button">Изменить</button>
          <button class="small-action delete-action" data-delete="${task.id}" type="button">Удалить</button>
        </td>` : ""}
    </tr>
  `).join("");

  if (isManager) {
    tasksBody.querySelectorAll("[data-edit]").forEach((button) => {
      button.addEventListener("click", () => editTask(tasks.find(t => t.id === Number(button.dataset.edit))));
    });

    tasksBody.querySelectorAll("[data-delete]").forEach((button) => {
      button.addEventListener("click", () => deleteTask(button.dataset.delete));
    });
  }
}

function statusClass(status) {
  return ({
    "Новая": "new",
    "В работе": "progress",
    "Завершена": "done",
    "Приостановлена": "paused"
  })[status] || "new";
}

function openModal(task = null) {
  taskForm.reset();
  document.querySelector("#taskId").value = task?.id || "";
  document.querySelector("#modalTitle").textContent = task ? "Редактирование задачи" : "Новая задача";
  document.querySelector("#formMessage").textContent = "";

  for (const [key, input] of Object.entries(fields)) {
    input.value = task?.[key] ?? "";
  }

  taskModal.classList.remove("hidden");
  document.body.classList.add("modal-open");
}

function closeModal() {
  taskModal.classList.add("hidden");
  document.body.classList.remove("modal-open");
}

function editTask(task) {
  if (task) openModal(task);
}

async function deleteTask(id) {
  if (!confirm("Удалить выбранную задачу?")) return;

  try {
    await api(`/api/tasks/${id}`, { method: "DELETE" });
    showMessage(pageMessage, "Задача удалена.");
    await loadTasks();
    if (currentUser.role === "manager") await loadExecutors();
  } catch (error) {
    showMessage(pageMessage, error.message, true);
  }
}

document.querySelector("#addTaskButton").addEventListener("click", () => openModal());
document.querySelector("#closeModal").addEventListener("click", closeModal);
document.querySelector("#cancelModal").addEventListener("click", closeModal);

document.querySelector("#applyFilters").addEventListener("click", () => {
  loadTasks().catch(error => showMessage(pageMessage, error.message, true));
});

document.querySelector("#resetFilters").addEventListener("click", () => {
  document.querySelector("#statusFilter").value = "";
  document.querySelector("#executorFilter").value = "";
  loadTasks().catch(error => showMessage(pageMessage, error.message, true));
});

document.querySelector("#logoutButton").addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST" });
    window.location.href = "/login.html";
  } catch (error) {
    showMessage(pageMessage, error.message, true);
  }
});

taskForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const id = document.querySelector("#taskId").value;
  const task = {};

  for (const [key, input] of Object.entries(fields)) {
    task[key] = input.value.trim();
  }

  task.estimated_time = Number(task.estimated_time);

  try {
    if (id) {
      await api(`/api/tasks/${id}`, {
        method: "PUT",
        body: JSON.stringify(task)
      });
      showMessage(pageMessage, "Изменения сохранены.");
    } else {
      await api("/api/tasks", {
        method: "POST",
        body: JSON.stringify(task)
      });
      showMessage(pageMessage, "Новая задача добавлена.");
    }

    closeModal();
    await loadTasks();
    await loadExecutors();
  } catch (error) {
    showMessage(document.querySelector("#formMessage"), error.message, true);
  }
});

taskModal.addEventListener("click", (event) => {
  if (event.target === taskModal) closeModal();
});

initialize();
