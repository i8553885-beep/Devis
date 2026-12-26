
// ============================================
// VDEVILS MONITOR — APPLICATION V1
// ============================================

const { createClient } = window.supabase;

const db = createClient(
    window.APP_CONFIG.SUPABASE_URL,
    window.APP_CONFIG.SUPABASE_KEY
);

const $ = (id) => document.getElementById(id);

let currentUser = null;
let authMode = "login";
let currentPage = "dashboard";

let sites = [];
let clients = [];
let issues = [];

const statusNames = {
    new: "Новое",
    in_progress: "В работе",
    resolved: "Исправлено",
    closed: "Закрыто",
    active: "Активен",
    paused: "Приостановлен"
};

const priorityNames = {
    low: "Низкий",
    normal: "Обычный",
    high: "Высокий",
    critical: "Критичный"
};

const sourceNames = {
    automatic: "Автоматический мониторинг",
    client: "Обращение клиента"
};

// ============================================
// NOTIFICATIONS
// ============================================

function notify(message, error = false) {
    const element = $("notice");

    element.textContent = message;
    element.classList.remove("hidden", "error");

    if (error) {
        element.classList.add("error");
    }

    clearTimeout(notify.timer);

    notify.timer = setTimeout(() => {
        element.classList.add("hidden");
    }, 4500);
}

function showAuthMessage(message, error = true) {
    $("authMessage").textContent = message;
    $("authMessage").style.color = error
        ? "var(--red)"
        : "var(--green)";
}

// ============================================
// AUTHORIZATION
// ============================================

function setAuthMode(mode) {
    authMode = mode;

    $("loginTab").classList.toggle("active", mode === "login");
    $("registerTab").classList.toggle("active", mode === "register");

    $("authSubmit").textContent =
        mode === "login" ? "Войти" : "Создать аккаунт";

    showAuthMessage("");
}

$("loginTab").addEventListener("click", () => {
    setAuthMode("login");
});

$("registerTab").addEventListener("click", () => {
    setAuthMode("register");
});

$("authForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = $("authEmail").value.trim();
    const password = $("authPassword").value;

    const button = $("authSubmit");

    button.disabled = true;
    button.textContent = "Подождите...";

    try {
        if (authMode === "register") {
            const { data, error } = await db.auth.signUp({
                email,
                password
            });

            if (error) throw error;

            if (data.session) {
                await enterApplication(data.session.user);
            } else {
                showAuthMessage(
                    "Регистрация завершена. Проверь почту и подтверди адрес, затем войди.",
                    false
                );
            }
        } else {
            const { data, error } = await db.auth.signInWithPassword({
                email,
                password
            });

            if (error) throw error;

            await enterApplication(data.user);
        }
    } catch (error) {
        showAuthMessage(error.message || "Не удалось выполнить операцию.");
    } finally {
        button.disabled = false;
        button.textContent =
            authMode === "login" ? "Войти" : "Создать аккаунт";
    }
});

$("logoutBtn").addEventListener("click", async () => {
    const { error } = await db.auth.signOut();

    if (error) {
        notify(error.message, true);
        return;
    }

    currentUser = null;
    $("appScreen").classList.add("hidden");
    $("authScreen").classList.remove("hidden");

    $("authPassword").value = "";
    showAuthMessage("Ты вышел из аккаунта.", false);
});

async function enterApplication(user) {
    currentUser = user;

    $("authScreen").classList.add("hidden");
    $("appScreen").classList.remove("hidden");
    $("userEmail").textContent = user.email || "Аккаунт";

    await loadAllData();
    openPage("dashboard");
}

db.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
        currentUser = null;
    }
});

// ============================================
// DATA LOADING
// ============================================

async function loadAllData() {
    if (!currentUser) return;

    try {
        const [clientsResult, sitesResult, issuesResult] =
            await Promise.all([
                db.from("clients")
                    .select("*")
                    .order("created_at", { ascending: false }),

                db.from("sites")
                    .select("*")
                    .order("created_at", { ascending: false }),

                db.from("issues")
                    .select("*")
                    .order("created_at", { ascending: false })
            ]);

        if (clientsResult.error) throw clientsResult.error;
        if (sitesResult.error) throw sitesResult.error;
        if (issuesResult.error) throw issuesResult.error;

        clients = clientsResult.data || [];
        sites = sitesResult.data || [];
        issues = issuesResult.data || [];

        renderAll();
    } catch (error) {
        notify("Ошибка загрузки данных: " + error.message, true);
    }
}

// ============================================
// NAVIGATION
// ============================================

function openPage(page) {
    currentPage = page;

    const pages = [
        "dashboard",
        "sites",
        "clients",
        "automatic",
        "requests"
    ];

    pages.forEach((name) => {
        $(name + "Page").classList.toggle(
            "hidden",
            name !== page
        );
    });

    document.querySelectorAll("[data-page]").forEach((button) => {
        button.classList.toggle(
            "active",
            button.dataset.page === page
        );
    });

    const titles = {
        dashboard: "Главная",
        sites: "Мои сайты",
        clients: "Клиенты",
        automatic: "Автоматические проблемы",
        requests: "Обращения клиентов"
    };

    $("pageTitle").textContent = titles[page];
}

document.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", () => {
        openPage(button.dataset.page);
    });
});

document.querySelectorAll("[data-goto]").forEach((button) => {
    button.addEventListener("click", () => {
        openPage(button.dataset.goto);
    });
});

// ============================================
// RENDERING
// ============================================

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function getSiteName(id) {
    const site = sites.find((item) => item.id === id);
    return site ? site.name : "Сайт не указан";
}

function getClientName(id) {
    const client = clients.find((item) => item.id === id);
    return client ? client.name : "Без клиента";
}

function emptyState(text) {
    return `<div class="empty-state">${escapeHTML(text)}</div>`;
}

function issueCard(issue) {
    const siteName = getSiteName(issue.site_id);

    return `
        <article class="item-card">
            <div class="item-main">
                <h4>${escapeHTML(issue.title)}</h4>
                <p>${escapeHTML(siteName)} · ${escapeHTML(sourceNames[issue.source])}</p>
                <p>${escapeHTML(issue.description || "Нет описания")}</p>
            </div>

            <div class="item-actions">
                <span class="status status-${escapeHTML(issue.priority)}">
                    ${escapeHTML(priorityNames[issue.priority])}
                </span>

                <select class="small-action issue-status"
                    data-id="${escapeHTML(issue.id)}"
                    aria-label="Статус проблемы">
                    ${Object.entries(statusNames)
                        .filter(([key]) =>
                            ["new", "in_progress", "resolved", "closed"].includes(key)
                        )
                        .map(([key, name]) => `
                            <option value="${key}"
                                ${issue.status === key ? "selected" : ""}>
                                ${name}
                            </option>
                        `).join("")}
                </select>
            </div>
        </article>
    `;
}

function siteCard(site) {
    const clientName = getClientName(site.client_id);

    return `
        <article class="item-card">
            <div class="item-main">
                <h4>${escapeHTML(site.name)}</h4>
                <p>${escapeHTML(site.url)}</p>
                <p>${escapeHTML(clientName)} · ${escapeHTML(statusNames[site.status])}</p>
            </div>

            <div class="item-actions">
                <span class="status ${site.status === "active" ? "status-resolved" : ""}">
                    ${escapeHTML(statusNames[site.status])}
                </span>
                <button class="small-action danger delete-site"
                    data-id="${escapeHTML(site.id)}">
                    Удалить
                </button>
            </div>
        </article>
    `;
}

function clientCard(client) {
    const count = sites.filter(
        (site) => site.client_id === client.id
    ).length;

    return `
        <article class="item-card">
            <div class="item-main">
                <h4>${escapeHTML(client.name)}</h4>
                <p>${escapeHTML(client.email || "Почта не указана")}</p>
                <p>${escapeHTML(client.phone || "Телефон не указан")} · Сайтов: ${count}</p>
            </div>

            <div class="item-actions">
                <button class="small-action danger delete-client"
                    data-id="${escapeHTML(client.id)}">
                    Удалить
                </button>
            </div>
        </article>
    `;
}

function renderAll() {
    $("statSites").textContent = sites.length;
    $("statClients").textContent = clients.length;

    const automatic = issues.filter(
        (item) => item.source === "automatic" &&
        !["resolved", "closed"].includes(item.status)
    );

    const requests = issues.filter(
        (item) => item.source === "client" &&
        !["resolved", "closed"].includes(item.status)
    );

    $("statAuto").textContent = automatic.length;
    $("statRequests").textContent = requests.length;

    $("autoBadge").textContent = automatic.length;
    $("requestBadge").textContent = requests.length;

    $("autoBadge").classList.toggle("hidden", automatic.length === 0);
    $("requestBadge").classList.toggle("hidden", requests.length === 0);

    $("sitesList").innerHTML = sites.length
        ? sites.map(siteCard).join("")
        : emptyState("Пока нет сайтов. Добавь свой первый сайт.");

    $("clientsList").innerHTML = clients.length
        ? clients.map(clientCard).join("")
        : emptyState("Пока нет клиентов. Добавь первого клиента.");

    $("automaticList").innerHTML = automatic.length
        ? automatic.map(issueCard).join("")
        : emptyState("Автоматически найденных проблем пока нет.");

    $("requestsList").innerHTML = requests.length
        ? requests.map(issueCard).join("")
        : emptyState("Обращений клиентов пока нет.");

    const activeIssues = issues.filter(
        (item) => !["resolved", "closed"].includes(item.status)
    );

    $("recentIssues").innerHTML = activeIssues.length
        ? activeIssues.slice(0, 5).map(issueCard).join("")
        : emptyState("Сейчас нет открытых проблем.");

    $("recentSites").innerHTML = sites.length
        ? sites.slice(0, 4).map(siteCard).join("")
        : emptyState("Добавь первый сайт, чтобы начать работу.");

    attachCardEvents();
}

// ============================================
// CARD EVENTS
// ============================================

function attachCardEvents() {
    document.querySelectorAll(".delete-site").forEach((button) => {
        button.addEventListener("click", async () => {
            if (!confirm("Удалить этот сайт?")) return;

            const { error } = await db.from("sites")
                .delete()
                .eq("id", button.dataset.id);

            if (error) {
                notify(error.message, true);
                return;
            }

            notify("Сайт удалён.");
            await loadAllData();
        });
    });

    document.querySelectorAll(".delete-client").forEach((button) => {
        button.addEventListener("click", async () => {
            if (!confirm("Удалить этого клиента? Связанные сайты останутся без клиента.")) return;

            const { error } = await db.from("clients")
                .delete()
                .eq("id", button.dataset.id);

            if (error) {
                notify(error.message, true);
                return;
            }

            notify("Клиент удалён.");
            await loadAllData();
        });
    });

    document.querySelectorAll(".issue-status").forEach((select) => {
        select.addEventListener("change", async () => {
            const { error } = await db.from("issues")
                .update({ status: select.value })
                .eq("id", select.dataset.id);

            if (error) {
                notify(error.message, true);
                await loadAllData();
                return;
            }

            notify("Статус проблемы обновлён.");
            await loadAllData();
        });
    });
}

// ============================================
// MODAL
// ============================================

function closeModal() {
    $("modal").classList.add("hidden");
    $("modalForm").onsubmit = null;
    $("modalFields").innerHTML = "";
    $("modalError").textContent = "";
}

$("modalClose").addEventListener("click", closeModal);
$("modalCancel").addEventListener("click", closeModal);
$("modalBackdrop").addEventListener("click", closeModal);

function openModal(title, fields, onSubmit) {
    $("modalTitle").textContent = title;
    $("modalFields").innerHTML = fields;
    $("modalError").textContent = "";
    $("modal").classList.remove("hidden");

    $("modalForm").onsubmit = async (event) => {
        event.preventDefault();

        const button = $("modalForm").querySelector('[type="submit"]');
        button.disabled = true;

        try {
            await onSubmit();
            closeModal();
        } catch (error) {
            $("modalError").textContent = error.message || "Ошибка сохранения.";
        } finally {
            button.disabled = false;
        }
    };
}

function siteOptions() {
    return `
        <option value="">Не выбран</option>
        ${sites.map((site) => `
            <option value="${escapeHTML(site.id)}">
                ${escapeHTML(site.name)}
            </option>
        `).join("")}
    `;
}

// ============================================
// ADD SITE
// ============================================

function addSite() {
    openModal("Добавить сайт", `
        <label>Название сайта</label>
        <input name="name" required placeholder="Например, Сайт компании">

        <label>Адрес сайта</label>
        <input name="url" required type="url" placeholder="https://example.ru">

        <label>Клиент</label>
        <select name="client_id">
            <option value="">Без клиента</option>
            ${clients.map((client) => `
                <option value="${escapeHTML(client.id)}">
                    ${escapeHTML(client.name)}
                </option>
            `).join("")}
        </select>
    `, async () => {
        const form = new FormData($("modalForm"));

        const record = {
            owner_id: currentUser.id,
            name: form.get("name").trim(),
            url: form.get("url").trim(),
            client_id: form.get("client_id") || null
        };

        const { error } = await db.from("sites").insert(record);

        if (error) throw error;

        notify("Сайт добавлен.");
        await loadAllData();
    });
}

$("addSiteBtn").addEventListener("click", addSite);
$("dashboardAddSite").addEventListener("click", addSite);

// ============================================
// ADD CLIENT
// ============================================

$("addClientBtn").addEventListener("click", () => {
    openModal("Добавить клиента", `
        <label>Имя или название компании</label>
        <input name="name" required placeholder="Название клиента">

        <label>Электронная почта</label>
        <input name="email" type="email" placeholder="client@example.com">

        <label>Телефон</label>
        <input name="phone" placeholder="+7 ...">

        <label>Заметки</label>
        <textarea name="notes" placeholder="Дополнительная информация"></textarea>
    `, async () => {
        const form = new FormData($("modalForm"));

        const { error } = await db.from("clients").insert({
            owner_id: currentUser.id,
            name: form.get("name").trim(),
            email: form.get("email").trim() || null,
            phone: form.get("phone").trim() || null,
            notes: form.get("notes").trim() || null
        });

        if (error) throw error;

        notify("Клиент добавлен.");
        await loadAllData();
    });
});

// ============================================
// ADD ISSUE
// ============================================

function addIssue(source) {
    const title = source === "automatic"
        ? "Создать автоматическую проблему"
        : "Создать обращение клиента";

    openModal(title, `
        <label>Сайт</label>
        <select name="site_id">
            ${siteOptions()}
        </select>

        <label>Название проблемы</label>
        <input name="title" required placeholder="Например, Не работает форма">

        <label>Описание</label>
        <textarea name="description" placeholder="Опиши проблему"></textarea>

        <label>Приоритет</label>
        <select name="priority">
            <option value="normal">Обычный</option>
            <option value="low">Низкий</option>
            <option value="high">Высокий</option>
            <option value="critical">Критичный</option>
        </select>
    `, async () => {
        const form = new FormData($("modalForm"));

        const { error } = await db.from("issues").insert({
            owner_id: currentUser.id,
            site_id: form.get("site_id") || null,
            source,
            title: form.get("title").trim(),
            description: form.get("description").trim() || null,
            priority: form.get("priority")
        });

        if (error) throw error;

        notify(
            source === "automatic"
                ? "Автоматическая проблема добавлена."
                : "Обращение добавлено."
        );

        await loadAllData();
    });
}

$("addRequestBtn").addEventListener("click", () => {
    addIssue("client");
});

// ============================================
// INITIALIZATION
// ============================================

async function initialize() {
    try {
        const { data, error } = await db.auth.getSession();

        if (error) throw error;

        if (data.session?.user) {
            await enterApplication(data.session.user);
        } else {
            $("authScreen").classList.remove("hidden");
        }
    } catch (error) {
        showAuthMessage("Ошибка подключения: " + error.message);
        $("authScreen").classList.remove("hidden");
    } finally {
        $("loading").classList.add("hidden");
    }
}

initialize();
