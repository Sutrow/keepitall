// src/js/main.js

document.addEventListener("DOMContentLoaded", () => {
    /* ========= ПЕРЕКЛЮЧЕНИЕ ЭКРАНОВ (лендинг / авторизация) ========= */

    const page = document.querySelector(".page");
    const landingScreen = document.getElementById("landing-screen");
    const authScreen = document.getElementById("auth-screen");

    const openAuthButtons = document.querySelectorAll("[data-open-auth]");
    const backToLandingButtons = document.querySelectorAll("[data-back-to-landing]");

    const showAuthScreen = () => {
        if (!page || !landingScreen || !authScreen) return;
        page.classList.remove("page--landing");
        page.classList.add("page--auth");
        landingScreen.setAttribute("hidden", "hidden");
        authScreen.removeAttribute("hidden");
    };

    const showLandingScreen = () => {
        if (!page || !landingScreen || !authScreen) return;
        page.classList.remove("page--auth");
        page.classList.add("page--landing");
        authScreen.setAttribute("hidden", "hidden");
        landingScreen.removeAttribute("hidden");
    };

    openAuthButtons.forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.preventDefault();
            showAuthScreen();
        });
    });

    backToLandingButtons.forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.preventDefault();
            showLandingScreen();
        });
    });

    /* ========= ВКЛАДКИ "Я пользователь / Я представитель компании" =========
     * HTML ожидание:
     * <button class="auth-tab auth-tab--active" data-role="user">Я пользователь</button>
     * <button class="auth-tab" data-role="company">Я представитель компании</button>
     */

    const roleTabs = document.querySelectorAll(".auth-tab");
    let currentRole = "user";

    const loginForm = document.getElementById("login-form");
    const registerForm = document.getElementById("register-form");
    const authMessage = document.getElementById("auth-message");

    function setRole(role) {
        currentRole = role;
        if (loginForm) loginForm.dataset.role = role;
        if (registerForm) registerForm.dataset.role = role;
    }

    roleTabs.forEach((tab) => {
        tab.addEventListener("click", (e) => {
            e.preventDefault();
            if (tab.classList.contains("auth-tab--active")) return;

            roleTabs.forEach((t) => t.classList.remove("auth-tab--active"));
            tab.classList.add("auth-tab--active");

            const role = tab.dataset.role === "company" ? "company" : "user";
            setRole(role);
        });
    });

    // по умолчанию считаем, что активен "я пользователь"
    setRole("user");

    /* ========= ПЕРЕКЛЮЧЕНИЕ ВХОД / РЕГИСТРАЦИЯ =========
     * HTML ожидание:
     *   форма входа:      <form id="login-form" class="auth-form" ...>
     *   форма регистрации:<form id="register-form" class="auth-form" hidden ...>
     *
     *   ссылка на регистрацию: <a href="#" data-open-register>Зарегистрироваться</a>
     *   ссылка "есть аккаунт": <a href="#" data-open-login>У меня уже есть аккаунт</a>
     */

    const openRegisterLinks = document.querySelectorAll("[data-open-register]");
    const openLoginLinks = document.querySelectorAll("[data-open-login]");

    function showLoginForm() {
        if (!loginForm || !registerForm) return;
        loginForm.removeAttribute("hidden");
        registerForm.setAttribute("hidden", "hidden");
        clearAuthMessage();
    }

    function showRegisterForm() {
        if (!loginForm || !registerForm) return;
        registerForm.removeAttribute("hidden");
        loginForm.setAttribute("hidden", "hidden");
        clearAuthMessage();
    }

    showLoginForm();

    openRegisterLinks.forEach((link) => {
        link.addEventListener("click", (e) => {
            e.preventDefault();
            showRegisterForm();
        });
    });

    openLoginLinks.forEach((link) => {
        link.addEventListener("click", (e) => {
            e.preventDefault();
            showLoginForm();
        });
    });

    /* ========= "БАЗА ДАННЫХ" НА localStorage =========
     * !!! Это только для учебного проекта, пароли так хранить нельзя в проде :)
     */

    const STORAGE_KEY = "keepitall_users";

    function loadUsers() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            console.error("Не удалось прочитать пользователей из localStorage", e);
            return [];
        }
    }

    function saveUsers(users) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(users));
    }

    function findUser(login, role) {
        const users = loadUsers();
        return users.find(
            (u) =>
                u.login.toLowerCase() === String(login).toLowerCase() &&
                u.role === role
        );
    }

    function showAuthMessage(text, type = "info") {
        if (authMessage) {
            authMessage.textContent = text;
            authMessage.dataset.type = type; // можно стилизовать по data-type в CSS
        } else {
            // на случай отсутствия блока — хотя бы alert
            alert(text);
        }
    }

    function clearAuthMessage() {
        if (authMessage) {
            authMessage.textContent = "";
            authMessage.removeAttribute("data-type");
        }
    }

    /* ========= ОБРАБОТКА РЕГИСТРАЦИИ ========= */

    if (registerForm) {
        registerForm.addEventListener("submit", (e) => {
            e.preventDefault();
            clearAuthMessage();

            const formData = new FormData(registerForm);
            const login = (formData.get("login") || "").trim();
            const password = String(formData.get("password") || "");
            const passwordRepeat = String(formData.get("passwordRepeat") || "");

            if (!login || !password || !passwordRepeat) {
                showAuthMessage("Заполните логин и оба поля пароля.", "error");
                return;
            }

            if (password.length < 4) {
                showAuthMessage("Пароль должен быть не короче 4 символов.", "error");
                return;
            }

            if (password !== passwordRepeat) {
                showAuthMessage("Пароли не совпадают.", "error");
                return;
            }

            const users = loadUsers();
            const existing = users.find(
                (u) =>
                    u.login.toLowerCase() === login.toLowerCase() &&
                    u.role === currentRole
            );

            if (existing) {
                showAuthMessage(
                    "Пользователь с таким логином для этой роли уже существует.",
                    "error"
                );
                return;
            }

            const newUser = {
                login,
                password, // в реальном проекте тут должен быть хэш
                role: currentRole, // "user" или "company"
                createdAt: new Date().toISOString(),
            };

            users.push(newUser);
            saveUsers(users);

            showAuthMessage("Регистрация прошла успешно. Теперь можете войти.", "success");

            // переключаемся обратно на форму входа
            showLoginForm();

            // подставим логин в форму входа для удобства
            if (loginForm) {
                const loginInput = loginForm.querySelector('input[name="login"]');
                if (loginInput) loginInput.value = login;
            }
        });
    }

    /* ========= ОБРАБОТКА ВХОДА ========= */

    if (loginForm) {
        loginForm.addEventListener("submit", (e) => {
            e.preventDefault();
            clearAuthMessage();

            const formData = new FormData(loginForm);
            const login = (formData.get("login") || "").trim();
            const password = String(formData.get("password") || "");

            if (!login || !password) {
                showAuthMessage("Введите логин и пароль.", "error");
                return;
            }

            const user = findUser(login, currentRole);

            if (!user || user.password !== password) {
                showAuthMessage("Неверный логин или пароль.", "error");
                return;
            }

            // сохраняем "текущего пользователя"
            localStorage.setItem(
                "keepitall_currentUser",
                JSON.stringify({ login: user.login, role: user.role })
            );

            showAuthMessage(
                `Успешный вход как ${
                    currentRole === "company" ? "представитель компании" : "пользователь"
                }.`,
                "success"
            );

            // сохраняем "текущего пользователя"
            localStorage.setItem(
                "keepitall_currentUser",
                JSON.stringify({ login: user.login, role: user.role })
            );

            // перенаправляем на страницу с ботом
            window.location.href = "/app.html";

        });
    }
});
