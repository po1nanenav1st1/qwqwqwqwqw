const { DatabaseSync } = require("node:sqlite");
const bcrypt = require("bcryptjs");
const path = require("path");

const db = new DatabaseSync(path.join(__dirname, "database.sqlite"));
db.exec("PRAGMA foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    login TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('user', 'manager'))
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    due_date TEXT NOT NULL,
    completion_date TEXT,
    complexity TEXT NOT NULL,
    estimated_time REAL NOT NULL,
    executor TEXT NOT NULL,
    status TEXT NOT NULL,
    task_type TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

const userCount = db.prepare("SELECT COUNT(*) AS count FROM users").get().count;

if (userCount === 0) {
  const insertUser = db.prepare(
    "INSERT INTO users (login, password_hash, role) VALUES (?, ?, ?)"
  );

  insertUser.run("manager", bcrypt.hashSync("manager123", 10), "manager");
  insertUser.run("user", bcrypt.hashSync("user123", 10), "user");
}

const taskCount = db.prepare("SELECT COUNT(*) AS count FROM tasks").get().count;

if (taskCount === 0) {
  const insertTask = db.prepare(`
    INSERT INTO tasks
    (title, description, due_date, completion_date, complexity, estimated_time, executor, status, task_type)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const examples = [
    [
      "Разработка главной страницы",
      "Создать макет и сверстать главную страницу сайта заказчика.",
      "2027-01-15",
      "",
      "Средняя",
      12,
      "Анна Смирнова",
      "В работе",
      "Разработка"
    ],
    [
      "Подготовка фирменного стиля",
      "Разработать цветовую палитру, логотип и набор графических элементов.",
      "2027-01-20",
      "",
      "Высокая",
      18,
      "Иван Петров",
      "Новая",
      "Дизайн"
    ],
    [
      "Проверка адаптивной версии",
      "Проверить отображение страниц на мобильных устройствах.",
      "2027-01-10",
      "2027-01-09",
      "Низкая",
      4,
      "Анна Смирнова",
      "Завершена",
      "Тестирование"
    ]
  ];

  for (const row of examples) insertTask.run(...row);
}

module.exports = db;
