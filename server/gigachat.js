// gigachat-proxy.js
const express = require("express");
const cors = require("cors");
const crypto = require("crypto");

// РЕКОМЕНДУЕТСЯ НЕ ВКЛЮЧАТЬ.
// Лучше установить сертификаты НУЦ Минцифры (см. доку SDK). :contentReference[oaicite:1]{index=1}
// process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

const OAUTH_URL = "https://ngw.devices.sberbank.ru:9443/api/v2/oauth"; // :contentReference[oaicite:2]{index=2}
const CHAT_URL = "https://gigachat.devices.sberbank.ru/api/v1/chat/completions"; // :contentReference[oaicite:3]{index=3}

const AUTH_KEY = process.env.GIGACHAT_AUTH_KEY; // ключ авторизации (base64 от ClientID:ClientSecret) :contentReference[oaicite:4]{index=4}
const SCOPE = process.env.GIGACHAT_SCOPE || "GIGACHAT_API_PERS"; // :contentReference[oaicite:5]{index=5}
const PORT = process.env.PORT || 3001;

if (!AUTH_KEY) throw new Error("Set env var GIGACHAT_AUTH_KEY");

let currentToken = null;
let tokenExpiryMs = 0;

function expiresAtToMs(expires_at) {
    const n = Number(expires_at);
    if (!Number.isFinite(n)) return 0;
    // в документации пример expires_at в секундах :contentReference[oaicite:6]{index=6}
    return n < 1e12 ? n * 1000 : n; // на всякий случай поддержим и миллисекунды
}

async function getToken() {
    const now = Date.now();
    if (currentToken && now < tokenExpiryMs) return currentToken;

    const rquid = crypto.randomUUID(); // uuid4 обязателен
    const body = new URLSearchParams({ scope: SCOPE });

    const resp = await fetch(OAUTH_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "Accept": "application/json",
            "RqUID": rquid,
            "Authorization": `Basic ${AUTH_KEY}`,
        },
        body,
    });

    if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`OAuth error ${resp.status}: ${text}`);
    }

    const data = await resp.json();
    currentToken = data.access_token;

    const expMs = expiresAtToMs(data.expires_at);
    tokenExpiryMs = Math.max(now, (expMs || (now + 25 * 60_000)) - 60_000); // обновляем на минуту раньше

    return currentToken;
}

const app = express();
app.use(cors());
app.use(express.json());

// Прокси: просто пробрасывает тело запроса в GigaChat
app.post("/api/chat", async (req, res) => {
    try {
        const token = await getToken();

        const resp = await fetch(CHAT_URL, {
            method: "POST",
            headers: {
                "Accept": "application/json",
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`, // :contentReference[oaicite:8]{index=8}
            },
            body: JSON.stringify(req.body),
        });

        const text = await resp.text(); // чтобы вернуть и ошибки тоже
        res
            .status(resp.status)
            .type(resp.headers.get("content-type") || "application/json")
            .send(text);
    } catch (e) {
        res.status(500).json({ error: String(e.message || e) });
    }
});

app.listen(PORT, () => console.log(`GigaChat proxy: http://localhost:${PORT}`));
