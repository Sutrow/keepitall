// src/js/app.js


const CHATS_KEY = "keepitall_chats";
const ACTIVE_CHAT_KEY = "keepitall_activeChatId";

function loadChats() {
    try {
        const raw = localStorage.getItem(CHATS_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
    } catch {
        return [];
    }
}

function saveChats(chats) {
    localStorage.setItem(CHATS_KEY, JSON.stringify(chats));
}

function uid() {
    return (crypto?.randomUUID?.() || `chat_${Date.now()}_${Math.random().toString(16).slice(2)}`);
}

function formatDate(iso) {
    const d = new Date(iso);
    return d.toLocaleString("ru-RU", {
        day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit"
    });
}

function makeTitleFromFirstMessage(text) {
    const t = String(text).trim();
    if (!t) return "Новый чат";
    const words = t.split(/\s+/).slice(0, 6).join(" ");
    return words.length > 40 ? words.slice(0, 37) + "…" : words;
}


document.addEventListener("DOMContentLoaded", () => {
    const userNameSpan = document.getElementById("assistant-user-name");
    const logoutButton = document.getElementById("logout-button");
    const chatWindow = document.querySelector(".assistant-chat__window");
    const assistantForm = document.getElementById("assistant-form");
    const messageInput = assistantForm?.elements?.message;

    const historyContainer = document.querySelector(".assistant-history");
    const historyPlaceholder = document.querySelector(
        ".assistant-history__placeholder"
    );

    let hasRealMessages = false;






    const topicItems = document.querySelectorAll(".assistant-menu__item");

    // Куда стучимся с фронта
    const API_BASE = "";

    // 1. Читаем текущего пользователя из localStorage
    let currentUser = null;
    try {
        const raw = localStorage.getItem("keepitall_currentUser");
        if (raw) {
            currentUser = JSON.parse(raw);
        }
    } catch (e) {
        console.error("Ошибка чтения keepitall_currentUser", e);
    }

    // 2. Если не залогинен — отправляем на главную
    if (!currentUser || !currentUser.login) {
        window.location.href = "/";
        return;
    }

    // 3. Подставляем логин вместо "Иван"
    if (userNameSpan) {
        userNameSpan.textContent = currentUser.login;
    }

    // 4. Кнопка "Выйти": чистим currentUser и возвращаем на index.html
    if (logoutButton) {
        logoutButton.addEventListener("click", () => {
            localStorage.removeItem("keepitall_currentUser");
            window.location.href = "/";
        });
    }

    // ====== ВЫБОР ТЕМЫ (вкладки слева) ======

    let currentTopic = "Текущие финансы";

    if (topicItems.length) {
        currentTopic = topicItems[0].textContent.trim();

        topicItems.forEach((item) => {
            item.addEventListener("click", () => {
                topicItems.forEach((i) =>
                    i.classList.remove("assistant-menu__item--active")
                );
                item.classList.add("assistant-menu__item--active");
                currentTopic = item.textContent.trim();

                addMessage(
                    "assistant",
                    `Переключились на вкладку «${currentTopic}». Расскажите, что именно хотите обсудить.`,
                    true
                );
            });
        });
    }

    // ====== ХРАНЕНИЕ ИСТОРИИ ДЛЯ GIGACHAT ======

    /** @type {{role: "user" | "assistant", content: string}[]} */
    const dialogHistory = [];


    /*function addHistoryItem(text) {
        if (!historyContainer) return;

        // убираем плейсхолдер "История запросов появится здесь"
        if (historyPlaceholder && historyPlaceholder.parentNode) {
            historyPlaceholder.parentNode.removeChild(historyPlaceholder);
        }

        const item = document.createElement("div");
        item.className = "assistant-history__item";

        const dateDiv = document.createElement("div");
        dateDiv.className = "assistant-history__date";

        const now = new Date();
        dateDiv.textContent = now.toLocaleString("ru-RU", {
            day: "2-digit",
            month: "2-digit",
            year: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
        });

        const textDiv = document.createElement("div");
        textDiv.className = "assistant-history__text";
        const short = text.length > 80 ? text.slice(0, 77) + "…" : text;
        textDiv.textContent = short;

        item.appendChild(dateDiv);
        item.appendChild(textDiv);
        historyContainer.appendChild(item);

        // прокручиваем историю вниз
        historyContainer.scrollTop = historyContainer.scrollHeight;
    }*/

    // Простенький парсер markdown-подобного текста
    function formatAssistantText(text) {
        if (!text) return "";

        // Экранируем HTML, чтобы не словить XSS
        let html = String(text)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");

        // **жирный**
        html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

        // *курсив*  (опционально, если хочешь)
        html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");

        // переносы строк
        html = html.replace(/\n/g, "<br>");

        return html;
    }


    function addMessage(role, text, isHint = false, pushToDialog = true) {
        if (!chatWindow) return;

        if (!hasRealMessages && !isHint) {
            const greeting = chatWindow.querySelector(".assistant-chat__greeting");
            if (greeting) greeting.remove();
            hasRealMessages = true;
        }

        const msg = document.createElement("div");
        msg.className =
            "assistant-chat__message " +
            (role === "user"
                ? "assistant-chat__message--user"
                : "assistant-chat__message--bot");

        if (isHint) msg.classList.add("assistant-chat__message--hint");

        if (role === "assistant" && !isHint) {
            // Ассистенту даём форматирование
            msg.innerHTML = formatAssistantText(text);
        } else {
            // Пользовательские и подсказочные — как чистый текст
            msg.textContent = text;
        }

        chatWindow.appendChild(msg);
        chatWindow.scrollTop = chatWindow.scrollHeight;

        if (!isHint && pushToDialog) {
            dialogHistory.push({ role, content: text });
        }
    }



    // ====== ЧАТЫ (localStorage) ======
    let chats = loadChats();
    let activeChatId = localStorage.getItem(ACTIVE_CHAT_KEY) || null;

    function getActiveChat() {
        return chats.find(c => c.id === activeChatId) || null;
    }

    function renderHistory() {
        if (!historyContainer) return;
        historyContainer.innerHTML = "";

        const existing = chats
            .filter(c => c.title)
            .sort((a,b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));

        if (!existing.length) {
            const ph = document.createElement("div");
            ph.className = "assistant-history__placeholder";
            ph.textContent = "История запросов появится здесь";
            historyContainer.appendChild(ph);
            return;
        }

        existing.forEach(chat => {
            const item = document.createElement("div");
            item.className = "assistant-history__item";
            item.dataset.chatId = chat.id;

            const dateDiv = document.createElement("div");
            dateDiv.className = "assistant-history__date";
            dateDiv.textContent = formatDate(chat.createdAt);

            const textDiv = document.createElement("div");
            textDiv.className = "assistant-history__text";
            textDiv.textContent = chat.title;

            item.appendChild(dateDiv);
            item.appendChild(textDiv);

            item.addEventListener("click", () => {
                activeChatId = chat.id;
                localStorage.setItem(ACTIVE_CHAT_KEY, activeChatId);
                renderChat();
            });

            historyContainer.appendChild(item);
        });

        historyContainer.scrollTop = 0;
    }

    function renderChat() {
        if (!chatWindow) return;
        const chat = getActiveChat();

        chatWindow.innerHTML = "";

        if (!chat || chat.messages.length === 0) {
            const p = document.createElement("p");
            p.className = "assistant-chat__greeting";
            p.innerHTML = `<span id="assistant-user-name">${currentUser.login}</span>, здравствуйте!<br/>Я Ваш персональный Финансовый ассистент`;
            chatWindow.appendChild(p);
            return;
        }

        chat.messages.forEach(m => addMessage(m.role, m.content, false, false));

    }

    function createNewChat() {
        const now = new Date().toISOString();
        const chat = { id: uid(), title: "", createdAt: now, updatedAt: now, messages: [] };
        chats.push(chat);
        activeChatId = chat.id;
        localStorage.setItem(ACTIVE_CHAT_KEY, activeChatId);
        saveChats(chats);
        renderHistory();
        renderChat();
        return chat;
    }

    // ====== КНОПКА "Новый чат" ======
    const newChatBtn = document.getElementById("new-chat");
    newChatBtn?.addEventListener("click", () => {
        createNewChat();
    });


    // начальное приветствие уже есть в HTML, но в историю добавим,
    // чтобы модель "видела", что она ассистент
    dialogHistory.push({
        role: "assistant",
        content: `${currentUser.login}, здравствуйте! Я Ваш персональный финансовый ассистент.`,
    });

    // ====== INIT ======
    if (!activeChatId || !getActiveChat()) {
        createNewChat(); // она сама отрендерит
    } else {
        renderHistory();
        renderChat();
    }


    // ====== ОТПРАВКА ЗАПРОСА НА БЭКЕНД ======

    async function sendToBackend(userText) {
        const chat = getActiveChat();
        const history = chat
            ? chat.messages.map(m => ({ role: m.role, content: m.content }))
            : [];

        const payload = {
            user: {
                login: currentUser.login,
                role: currentUser.role,   // "user" или "company"
            },
            topic: currentTopic,
            message: userText,
            history,                   // ← подставили сюда
        };

        try {
            const response = await fetch(`/api/chat`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(payload),
            });

            if (!response.ok) {
                const errText = await response.text();
                console.error("Ошибка от /api/chat:", response.status, errText);
                return "Не получилось получить ответ от ассистента. Попробуйте ещё раз чуть позже.";
            }

            const data = await response.json();
            return (
                (data && data.reply) ||
                "Ассистент пока молчит — кажется, что-то пошло не так."
            );
        } catch (e) {
            console.error("Ошибка сети при запросе к /api/chat:", e);
            return "Не получилось связаться с сервером. Проверьте подключение к интернету.";
        }
    }

    // ====== ОБРАБОТЧИК ФОРМЫ ЧАТА ======

    if (assistantForm && chatWindow && messageInput) {
        assistantForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const text = messageInput.value.trim();
            if (!text) return;

            // === 1. Работа с текущим чатом в localStorage ===
            const chat = getActiveChat() || createNewChat();
            const nowIso = new Date().toISOString();

            if (!chat.title) {
                chat.title = makeTitleFromFirstMessage(text);
                chat.createdAt = nowIso;
            }

            chat.updatedAt = nowIso;
            chat.messages.push({ role: "user", content: text, ts: nowIso });
            saveChats(chats);
            renderHistory();

            // === 2. Показать сообщение пользователя ===
            addMessage("user", text);

            // === 3. Очистить инпут ===
            messageInput.value = "";
            messageInput.focus();

            // === 4. Добавить "Ассистент печатает…" ===
            const typingMsg = document.createElement("div");
            typingMsg.className =
                "assistant-chat__message assistant-chat__message--bot assistant-chat__message--typing";
            typingMsg.textContent = "Ассистент печатает…";
            chatWindow.appendChild(typingMsg);
            chatWindow.scrollTop = chatWindow.scrollHeight;

            // === 5. Получить ответ от бэкенда ===
            const replyText = await sendToBackend(text);

            // === 6. Убрать индикатор печати ===
            typingMsg.remove();

            // === 7. Сохранить ответ бота в тот же чат ===
            const nowIso2 = new Date().toISOString();
            chat.updatedAt = nowIso2;
            chat.messages.push({ role: "assistant", content: replyText, ts: nowIso2 });
            saveChats(chats);
            renderHistory();

            // === 8. Показать ответ бота в окне чата ===
            addMessage("assistant", replyText);
        });
    }

});
