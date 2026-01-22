import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import fetch from "node-fetch";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// ===== ВСПОМОГАТЕЛЬНАЯ ФУНКЦИЯ СБОРКИ ПРОМПТА =====

function buildSystemPrompt(user, topic, state) {
    // Коротко объясняем модели, кто она и что умеет.
    // Здесь можно постепенно докручивать все правила из твоего описания.
    return `
Ты финансовый ассистент KeepItAll.

У тебя есть два типа пользователей:
1) "user" — сотрудник.
2) "company" — представитель компании.

Текущий пользователь:
- логин: ${user.login}
- роль: ${user.role}
- активная вкладка интерфейса: ${topic}

Состояние пользователя (JSON):
${JSON.stringify(state).slice(0, 4000)} 

Отвечай на русском языке. Учитывай активную вкладку:
- "current" — дай сводку по финансам и предложи, какие данные ещё собрать.
- "goals" — спроси или используй цели пользователя, суммы, сроки, посчитай ежемесячный платёж и прогресс.
- "budget" — работай с бюджетом, категориями трат, скринами из банковских приложений. Анализируй отклонения от плана.
- "debts" — помоги вести трекер долгов, сумм, ставок, дат, выбирай стратегию погашения (например, снежный ком).
- "cushion" — считай подушку безопасности по расходам и прогресс накопления.
- "stress" — поддержи, предложи изменения стратегии, практики снижения тревоги.
- "benefits" — объясни ценность корпоративных льгот. Если роль компании — помоги сформулировать пакет льгот для сотрудников.
- "invest" — обсуждай инвестиции, риск, диверсификацию, связь с целями.
- "chat" — свободное общение о финансах и новостях.
- "manager" — если роль company, показывай обезличенные идеи статистики по сотрудникам и напоминания об оплате сервиса.

Если данных мало — сначала задавай уточняющие вопросы.
Не выдавай юридические или налоговые советы как истину, говори как рекомендацию.
`;
}

// ===== ФУНКЦИЯ-ЗАГЛУШКА БЕЗ LLM (чтобы всё уже работало) =====

async function fakeLLMReply(prompt, userMessage) {
    // Тут просто имитируем работу бота.
    return `Я ассистент KeepItAll. Сейчас мы на вкладке, связанной с вашими финансами. 
Вы написали: "${userMessage}". 
Когда подключим реальный ИИ (GigaChat/ChatGPT), здесь будет осмысленный разбор вашего бюджета, целей и долгов.`;
}

// ===== ПРИМЕР ВЫЗОВА GIGACHAT (очень упрощённо, нужно доработать по их документации) =====

// async function callGigaChat(systemPrompt, userMessage) {
//   const token = process.env.GIGACHAT_TOKEN; // токен получаешь по их OAuth
//   const url = "https://gigachat.devices.sberbank.ru/api/v1/chat/completions";
//
//   const body = {
//     model: "GigaChat", // или другое название модели
//     messages: [
//       { role: "system", content: systemPrompt },
//       { role: "user", content: userMessage }
//     ]
//   };
//
//   const res = await fetch(url, {
//     method: "POST",
//     headers: {
//       Authorization: `Bearer ${token}`,
//       "Content-Type": "application/json",
//       Accept: "application/json"
//     },
//     body: JSON.stringify(body)
//   });
//
//   if (!res.ok) throw new Error("Ошибка GigaChat");
//   const data = await res.json();
//   const reply = data?.choices?.[0]?.message?.content || "Нет ответа от модели.";
//   return reply;
// }

// ===== ЭНДПОИНТ ЧАТА =====

app.post("/api/chat", async (req, res) => {
    try {
        const { user, topic, message, state, history } = req.body;

        if (!message || !user) {
            return res.status(400).json({ error: "Нет текста сообщения или пользователя" });
        }

        const systemPrompt = buildSystemPrompt(user, topic, state || {});

        // Здесь выбираешь, что использовать:
        // const reply = await callGigaChat(systemPrompt, message);
        const reply = await fakeLLMReply(systemPrompt, message);

        // При желании можно обновлять state на бэке (например, распознавать суммы и цели).
        const newState = state; // пока не меняем

        res.json({ reply, newState });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: "Ошибка на сервере" });
    }
});

// ===== СТАРТ СЕРВЕРА =====

app.listen(PORT, () => {
    console.log(`KeepItAll backend listening on http://localhost:${PORT}`);
});
