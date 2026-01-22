// server/index.js
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const express = require("express");
const cors = require("cors");
const https = require("https");
const crypto = require("crypto");


// Если у тебя Node 18+ — глобальный fetch уже есть.
// Если Node <18, раскомментируй две строки ниже:
// const fetch = (...args) =>
//   import("node-fetch").then(({ default: fetch }) => fetch(...args));

const app = express();
const PORT = process.env.PORT || 3001;

const httpsAgent = new https.Agent({
    rejectUnauthorized: false,
});

app.use(cors());
app.use(express.json());

/*  1) РАЗДАЧА СТАТИКИ (CSS/JS/PNG) */
app.use(express.static(path.join(__dirname, "../public")));

/* 2) ГЛАВНАЯ СТРАНИЦА */
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "../public/index.html"));
});

/* 3) СТРАНИЦА АССИСТЕНТА (если нужна отдельная) */
app.get("/app", (req, res) => {
    res.sendFile(path.join(__dirname, "../public/app.html"));
});


// ================== GIGACHAT OAuth + Chat API ==================

const OAUTH_URL = "https://ngw.devices.sberbank.ru:9443/api/v2/oauth";
const GIGACHAT_API_URL =
    "https://gigachat.devices.sberbank.ru/api/v1/chat/completions";

// ВАЖНО: сюда подставь свой BASIC_AUTH (лучше через .env)
const BASIC_AUTH = process.env.BASIC_AUTH

let currentToken = null;
let tokenExpiry = 0;

async function getToken() {
    const now = Date.now();
    if (currentToken && now < tokenExpiry) {
        return currentToken;
    }

    const rquid = crypto.randomUUID();
    const formData = new URLSearchParams();
    formData.append("scope", "GIGACHAT_API_PERS");

    const tokenResponse = await fetch(OAUTH_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
            RqUID: rquid,
            Authorization: BASIC_AUTH,
        },
        body: formData.toString(),
        agent: httpsAgent,
    });

    if (!tokenResponse.ok) {
        const errorText = await tokenResponse.text();
        throw new Error(
            `Не удалось получить токен: ${tokenResponse.status} ${errorText}`
        );
    }

    const tokenData = await tokenResponse.json();
    currentToken = tokenData.access_token;
    // немного заранее, чтобы точно успеть обновиться
    tokenExpiry = tokenData.expires_at - 60_000;
    console.log(
        `Получен новый токен, действует до ${new Date(
            tokenExpiry
        ).toISOString()}`
    );
    return currentToken;
}

async function refreshToken() {
    try {
        await getToken();
        console.log("Токен обновлён по расписанию.");
    } catch (err) {
        console.error("Ошибка при обновлении токена:", err);
    }
}

// каждые 30 минут пытаемся освежить токен
setInterval(refreshToken, 30 * 60 * 1000);

// ================== построение системного промпта ==================

function buildSystemPrompt(user, topic) {
    const login = user?.login || "пользователь";
    const role = user?.role === "company" ? "представитель компании" : "сотрудник";
    const topicName = topic || "Текущие финансы";

    return `
Ты финансовый ассистент KeepItAll.

Текущий пользователь:
- логин: ${login}
- роль: ${role}
- активная вкладка интерфейса: ${topicName}

Твоя задача — помогать с личными финансами и корпоративными льготами.

Общие правила:
- Отвечай по-русски, дружелюбно и просто.
- Давай структурированные ответы: списки, шаги, примеры.
- Если не хватает данных (доход, траты, цели, долги и т.д.) — сначала задавай уточняющие вопросы.
- Помни про вкладки: "Текущие финансы", "Мои цели", "Бюджет", "Долги",
  "Подушка безопасности", "Финансовый стресс", "Корпоративные льготы",
  "Инвестиции", "Хочу общаться".
- Если роль "представитель компании", можешь предлагать идеи по корпоративным льготам и обезличенной статистике.
- Не давай обещаний доходности и не замещай профессиональную консультацию, говори, что это рекомендации.
`;
}

// ================== основной endpoint чата ==================

app.post("/api/chat", async (req, res) => {
    try {
        const { user, topic, message, history } = req.body;

        if (!user || !message) {
            return res
                .status(400)
                .json({ error: "Нет данных пользователя или текста сообщения" });
        }

        const token = await getToken();
        const systemPrompt = buildSystemPrompt(user, topic);

        // Преобразуем историю из фронта в формат GigaChat
        const historyMessages = Array.isArray(history)
            ? history.map((m) => ({
                role: m.role === "assistant" ? "assistant" : "user",
                content: String(m.content || ""),
            }))
            : [];

        const body = {
            model: "GigaChat",
            messages: [
                { role: "system", content: systemPrompt },
                ...historyMessages,
                { role: "user", content: String(message) },
            ],
            temperature: 0.6,
            top_p: 0.9,
            n: 1,
            stream: false,
            max_tokens: 800,
            repetition_penalty: 1.05,
        };

        const response = await fetch(GIGACHAT_API_URL, {
            method: "POST",
            headers: {
                Accept: "application/json",
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
            agent: httpsAgent,
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error("Ошибка от GigaChat API:", response.status, errorText);
            return res.status(response.status).send(errorText);
        }

        const data = await response.json();
        const reply =
            data?.choices?.[0]?.message?.content?.trim() ||
            "Не удалось получить ответ от модели GigaChat.";

        // Возвращаем упрощённый ответ
        res.json({
            reply,
            // если надо дебажить — можно смотреть raw:
            // raw: data
        });
    } catch (err) {
        console.error("Ошибка в /api/chat:", err);
        res
            .status(500)
            .json({ error: "Ошибка сервера при обращении к GigaChat" });
    }
});

// ================== старт сервера ==================

app.listen(PORT, () => {
    console.log(`KeepItAll backend запущен на http://localhost:${PORT}`);
});
