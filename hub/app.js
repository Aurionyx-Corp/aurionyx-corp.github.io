const grid = document.querySelector("#app-grid");
const searchInput = document.querySelector("#search");
const count = document.querySelector("#catalog-count");
const emptyState = document.querySelector("#empty-state");
const installButton = document.querySelector("#install-button");
const themeButton = document.querySelector("#theme-toggle");

let apps = [];
let activeFilter = "all";
let deferredInstallPrompt = null;

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeButton.textContent = theme === "light" ? "☼" : "◐";
  themeButton.setAttribute("aria-label", theme === "light" ? "Включить тёмную тему" : "Включить светлую тему");
  try { localStorage.setItem("aurionyx-hub-theme", theme); } catch (_) {}
}

try {
  const savedTheme = localStorage.getItem("aurionyx-hub-theme");
  if (savedTheme === "light" || savedTheme === "dark") applyTheme(savedTheme);
} catch (_) {}

themeButton.addEventListener("click", () => {
  applyTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light");
});

function createCard(app) {
  const card = document.createElement("article");
  card.className = "app-card";

  const top = document.createElement("div");
  top.className = "card-top";

  const icon = document.createElement("div");
  icon.className = "app-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = app.icon || "✦";

  const status = document.createElement("span");
  status.className = "status " + (app.status || "soon");
  status.textContent = app.statusLabel || "Скоро";
  top.append(icon, status);

  const title = document.createElement("h3");
  title.textContent = app.name;

  const subtitle = document.createElement("div");
  subtitle.className = "app-subtitle";
  subtitle.textContent = app.subtitle || "";

  const description = document.createElement("p");
  description.className = "app-description";
  description.textContent = app.description || "";

  const platforms = document.createElement("div");
  platforms.className = "platforms";
  const labels = { web: "WEB", android: "ANDROID", desktop: "WINDOWS" };
  (app.platforms || []).forEach(platform => {
    const chip = document.createElement("span");
    chip.className = "platform";
    chip.textContent = labels[platform] || platform.toUpperCase();
    platforms.append(chip);
  });

  const actionRow = document.createElement("div");
  actionRow.className = "card-action";
  if (app.url) {
    const link = document.createElement("a");
    link.className = "action-link";
    link.href = app.url;
    link.textContent = app.action || "Открыть";
    link.append(document.createTextNode(" ↗"));
    if (/^https?:\/\//i.test(app.url)) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    actionRow.append(link);
  } else {
    const unavailable = document.createElement("span");
    unavailable.className = "action-disabled";
    unavailable.textContent = app.action || "Скоро";
    actionRow.append(unavailable);
  }

  card.append(top, title, subtitle, description, platforms, actionRow);
  return card;
}

function renderApps() {
  const query = (searchInput.value || "").trim().toLocaleLowerCase("ru");
  const filtered = apps.filter(app => {
    const matchesFilter = activeFilter === "all" || (app.categories || []).includes(activeFilter);
    const searchable = [app.name, app.subtitle, app.description, ...(app.platforms || [])]
      .join(" ").toLocaleLowerCase("ru");
    return matchesFilter && searchable.includes(query);
  });

  grid.replaceChildren();
  filtered.forEach(app => grid.append(createCard(app)));
  emptyState.hidden = filtered.length !== 0;
  count.textContent = filtered.length === apps.length
    ? `${apps.length} ${pluralApps(apps.length)}`
    : `${filtered.length} из ${apps.length}`;
}

function pluralApps(number) {
  const mod10 = number % 10;
  const mod100 = number % 100;
  if (mod10 === 1 && mod100 !== 11) return "проект";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "проекта";
  return "проектов";
}

document.querySelectorAll(".filter").forEach(button => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    document.querySelectorAll(".filter").forEach(item => {
      const selected = item === button;
      item.classList.toggle("active", selected);
      item.setAttribute("aria-pressed", String(selected));
    });
    renderApps();
  });
});

searchInput.addEventListener("input", renderApps);
document.addEventListener("keydown", event => {
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchInput.focus();
  }
  if (event.key === "Escape" && document.activeElement === searchInput) {
    searchInput.value = "";
    searchInput.blur();
    renderApps();
  }
});

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  deferredInstallPrompt = event;
  installButton.hidden = false;
});

installButton.addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  installButton.hidden = true;
});

window.addEventListener("appinstalled", () => {
  installButton.hidden = true;
  deferredInstallPrompt = null;
});

async function start() {
  try {
    const response = await fetch("./catalog.json", { cache: "no-cache" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const catalogue = await response.json();
    apps = Array.isArray(catalogue.apps) ? catalogue.apps : [];
    renderApps();
  } catch (error) {
    grid.innerHTML = "";
    const message = document.createElement("div");
    message.className = "loading-card";
    message.textContent = "Не удалось загрузить каталог. Обнови страницу чуть позже.";
    grid.append(message);
    count.textContent = "Каталог временно недоступен";
    console.error("AURIONYX App Hub catalogue error:", error);
  }

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    try { await navigator.serviceWorker.register("./sw.js", { scope: "./" }); }
    catch (error) { console.warn("PWA offline mode is unavailable:", error); }
  }
}

start();
