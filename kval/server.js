const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const path = require("path");
const db = require("./database");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: process.env.SESSION_SECRET || "change-this-secret-before-deployment",
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 1000 * 60 * 60 * 4
  }
}));

app.use(express.static(path.join(__dirname, "public")));

function requireAuth(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ error: "Необходимо войти в систему." });
  }
  next();
}

function requireManager(req, res, next) {
  if (!req.session.user || req.session.user.role !== "manager") {
    return res.status(403).json({ error: "Недостаточно прав для этого действия." });
  }
  next();
}

function validateTask(body) {
  const required = [
    "title", "description", "due_date", "complexity",
    "estimated_time", "executor", "status", "task_type"
  ];

  for (const field of required) {
    if (body[field] === undefined || String(body[field]).trim() === "") {
      return `Заполните поле: ${field}`;
    }
  }

  if (!Number.isFinite(Number(body.estimated_time)) || Number(body.estimated_time) <= 0) {
    return "Время на выполнение должно быть положительным числом.";
  }

  return null;
}

app.post("/api/login", (req, res) => {
  const { login, password } = req.body;

  if (!login || !password) {
    return res.status(400).json({ error: "Введите логин и пароль." });
  }

  const user = db.prepare("SELECT * FROM users WHERE login = ?").get(login.trim());

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: "Неверный логин или пароль." });
  }

  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: "Не удалось создать сессию." });

    req.session.user = {
      id: user.id,
      login: user.login,
      role: user.role
    };

    res.json({ user: req.session.user });
  });
});

app.get("/api/me", requireAuth, (req, res) => {
  res.json({ user: req.session.user });
});

app.post("/api/logout", requireAuth, (req, res) => {
  req.session.destroy((err) => {
    if (err) return res.status(500).json({ error: "Не удалось завершить сеанс." });
    res.clearCookie("connect.sid");
    res.json({ message: "Вы вышли из системы." });
  });
});

app.get("/api/tasks", requireAuth, (req, res) => {
  const { status, executor } = req.query;
  const conditions = [];
  const values = [];

  if (status) {
    conditions.push("status = ?");
    values.push(status);
  }

  if (req.session.user.role === "manager" && executor) {
    conditions.push("executor = ?");
    values.push(executor);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const tasks = db.prepare(`SELECT * FROM tasks ${where} ORDER BY id DESC`).all(...values);

  res.json({ tasks });
});

app.get("/api/executors", requireAuth, requireManager, (req, res) => {
  const executors = db.prepare(
    "SELECT DISTINCT executor FROM tasks ORDER BY executor"
  ).all().map(row => row.executor);

  res.json({ executors });
});

app.post("/api/tasks", requireAuth, requireManager, (req, res) => {
  const error = validateTask(req.body);
  if (error) return res.status(400).json({ error });

  const task = req.body;
  const result = db.prepare(`
    INSERT INTO tasks
    (title, description, due_date, completion_date, complexity, estimated_time, executor, status, task_type)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    task.title.trim(),
    task.description.trim(),
    task.due_date,
    task.completion_date || null,
    task.complexity,
    Number(task.estimated_time),
    task.executor.trim(),
    task.status,
    task.task_type
  );

  res.status(201).json({ id: result.lastInsertRowid, message: "Задача добавлена." });
});

app.put("/api/tasks/:id", requireAuth, requireManager, (req, res) => {
  const error = validateTask(req.body);
  if (error) return res.status(400).json({ error });

  const task = req.body;
  const result = db.prepare(`
    UPDATE tasks SET
      title = ?, description = ?, due_date = ?, completion_date = ?,
      complexity = ?, estimated_time = ?, executor = ?, status = ?, task_type = ?
    WHERE id = ?
  `).run(
    task.title.trim(),
    task.description.trim(),
    task.due_date,
    task.completion_date || null,
    task.complexity,
    Number(task.estimated_time),
    task.executor.trim(),
    task.status,
    task.task_type,
    req.params.id
  );

  if (!result.changes) return res.status(404).json({ error: "Задача не найдена." });
  res.json({ message: "Изменения сохранены." });
});

app.delete("/api/tasks/:id", requireAuth, requireManager, (req, res) => {
  const result = db.prepare("DELETE FROM tasks WHERE id = ?").run(req.params.id);
  if (!result.changes) return res.status(404).json({ error: "Задача не найдена." });
  res.json({ message: "Задача удалена." });
});

app.get("/", (req, res) => {
  res.redirect("/login.html");
});

app.listen(PORT, () => {
  console.log(`Сервер запущен: http://localhost:${PORT}`);
});
