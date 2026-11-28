# CART3R SNIPER PRO API

## Render setup
Create a Web Service from `Komkheth/AI-SIGNAL` after uploading this `backend` folder.
- Root Directory: `backend`
- Runtime: Node
- Build Command: `npm install`
- Start Command: `npm start`

Add environment variables from `.env.example` in Render. Do not commit real keys or paste them into chat.

## Endpoints
- `GET /` — service status
- `GET /health` — health and integration flags
- `GET /api/config` — frontend feature flags
- `GET /api/signals` — deliberately empty until a real candle-data strategy is implemented
- `GET /api/news` — Finnhub headlines when `FINNHUB_API_KEY` is configured
- `POST /api/assistant/chat` — OpenAI Responses API when `OPENAI_API_KEY` is configured
- `POST /api/webhook/signal` — authenticated Telegram forwarding; requires `x-webhook-secret`

## Important
This starter does not calculate live ICT signals, place trades, or execute broker orders. It deliberately does not invent tradable signals. A validated candle-data strategy engine still needs to be built and tested.
