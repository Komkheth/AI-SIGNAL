require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const app = express();
const PORT = Number(process.env.PORT || 10000);
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "https://komkheth.github.io")
  .split(",").map(v => v.trim()).filter(Boolean);

app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin not allowed by CORS"));
  }
}));
app.use(express.json({ limit: "32kb" }));

app.get("/", (_req, res) => res.json({ name: "CART3R SNIPER PRO API", status: "ok" }));
app.get("/health", (_req, res) => res.json({
  status: "ok",
  signal_engine: "WAITING_FOR_MARKET_DATA",
  news_enabled: Boolean(process.env.FINNHUB_API_KEY),
  ai_chat_enabled: Boolean(process.env.OPENAI_API_KEY),
  telegram_enabled: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID)
}));

app.get("/api/config", (_req, res) => res.json({
  news_enabled: Boolean(process.env.FINNHUB_API_KEY),
  ai_chat_enabled: Boolean(process.env.OPENAI_API_KEY),
  telegram_enabled: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID),
  live_signals_enabled: false
}));

app.get("/api/signals", (_req, res) => {
  res.json({
    signals: [],
    enabled: false,
    message: "Live candle data and a validated strategy engine are not configured."
  });
});

app.get("/api/news", async (req, res) => {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return res.json({ enabled: false, items: [], message: "Finnhub API key is not configured on the server." });
  try {
    const category = String(req.query.category || "general").slice(0, 30);
    const url = new URL("https://finnhub.io/api/v1/news");
    url.searchParams.set("category", category);
    url.searchParams.set("token", key);
    const response = await fetch(url);
    if (!response.ok) throw new Error("News provider returned HTTP " + response.status);
    const rows = await response.json();
    const items = (Array.isArray(rows) ? rows : []).slice(0, 8).map(n => ({
      headline: n.headline || "Market update",
      summary: n.summary || "",
      source: n.source || "Finnhub",
      url: n.url || "",
      related: n.related || "Market",
      bias: "MIXED"
    }));
    res.json({ enabled: true, items });
  } catch (error) {
    res.status(502).json({ enabled: false, items: [], detail: error.message });
  }
});

app.post("/api/assistant/chat", async (req, res) => {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return res.status(503).json({ detail: "AI is not configured. Add OPENAI_API_KEY in Render environment variables." });
  const question = String(req.body?.question || "").trim().slice(0, 2000);
  const symbol = String(req.body?.symbol || "unknown").slice(0, 30);
  const timeframe = String(req.body?.timeframe || "unknown").slice(0, 10);
  if (!question) return res.status(400).json({ detail: "Question is required." });
  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Authorization": "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
        instructions: "You are an educational market-analysis assistant. Do not claim access to live prices or candles unless provided. Do not invent signals, entries, stop losses, targets, news, or certainty. Explain uncertainty and remind the user this is not financial advice.",
        input: "Market: " + symbol + "\nTimeframe: " + timeframe + "\nUser question: " + question
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || "OpenAI request failed");
    res.json({ reply: data.output_text || "I couldn't produce a response." });
  } catch (error) {
    res.status(502).json({ detail: error.message });
  }
});

app.post("/api/webhook/signal", async (req, res) => {
  const secret = process.env.WEBHOOK_SECRET;
  if (!secret || req.get("x-webhook-secret") !== secret) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const { symbol, timeframe, direction, entry, stop_loss, take_profit, reason } = req.body || {};
  const required = [symbol, timeframe, direction, entry, stop_loss, take_profit];
  if (!required.every(v => v !== undefined && String(v).length <= 100)) {
    return res.status(400).json({ error: "Missing or invalid signal fields" });
  }
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return res.status(503).json({ error: "Telegram is not configured" });
  const message = [
    "CART3R SNIPER PRO ALERT",
    String(symbol), String(timeframe), String(direction).toUpperCase(),
    "Entry: " + entry, "Stop loss: " + stop_loss, "Take profit: " + take_profit,
    reason ? "Reason: " + String(reason).slice(0, 500) : "",
    "Educational alert only — verify independently."
  ].filter(Boolean).join("\n");
  try {
    const tg = await fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: message })
    });
    const result = await tg.json();
    if (!tg.ok || !result.ok) throw new Error(result.description || "Telegram send failed");
    res.json({ ok: true, telegram_sent: true });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.listen(PORT, "0.0.0.0", () => console.log("CART3R API listening on " + PORT));
