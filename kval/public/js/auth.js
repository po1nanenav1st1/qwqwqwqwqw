const loginForm = document.querySelector("#loginForm");
const loginError = document.querySelector("#loginError");

fetch("/api/me")
  .then((response) => {
    if (response.ok) window.location.href = "/index.html";
  })
  .catch(() => {});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.textContent = "";

  const login = document.querySelector("#login").value.trim();
  const password = document.querySelector("#password").value;

  try {
    const response = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ login, password })
    });

    const data = await response.json();

    if (!response.ok) {
      loginError.textContent = data.error || "Не удалось войти.";
      return;
    }

    window.location.href = "/index.html";
  } catch {
    loginError.textContent = "Не удалось связаться с сервером.";
  }
});
