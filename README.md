# WhatsMyTask

WhatsMyTask turns WhatsApp conversations into structured tasks using AI. It runs on a local server and connects to your phone via [Android Automate](https://llamalab.com/automate/), processing incoming messages in real time to extract, prioritize, and track tasks — without any manual input.

![Stack](https://img.shields.io/badge/stack-Node.js%20%7C%20React%20%7C%20Firebase%20%7C%20Gemini-blue)

## How it works

```
WhatsApp → Android Automate → POST /messages → Buffer (60s debounce)
                                                      ↓
                                              Pre-filter (3-layer)
                                                      ↓
                                           Gemini 2.5 Flash (AI)
                                                      ↓
                                    Firestore (tasks) + React dashboard
```

1. **Android Automate** captures incoming WhatsApp messages and forwards them to `POST /messages`
2. The backend **buffers messages per sender** for 60 seconds (debounce), then sends the full block to the AI
3. A **3-layer pre-filter** (`isLikelyActionable`) skips pure conversation to minimize API calls
4. **Gemini 2.5 Flash** analyzes the block and returns structured JSON: new tasks or updates to existing ones
5. Tasks are stored in **Firestore** and shown in a **React dashboard** served by the same Express server

## Features

- Automatic task extraction from natural WhatsApp conversation
- Detects task updates: mark done, cancel, pause, reassign, set urgent
- Smart pre-filter with strong signals, weak signals, and conversation markers
- Rate limiter for Gemini API: RPD (daily), RPM, and TPM — persisted in Firestore
- Manual analysis endpoint (`POST /analyze`) for on-demand processing
- End-of-day report generator (`POST /eod`)
- React dashboard with filters, stats, and undo/redo toasts
- Firebase RTDB + Firestore + weekly cleanup job via cron

## Tech stack

| Layer | Tech |
|---|---|
| Backend | Node.js, Express, TypeScript |
| AI | Google Gemini 2.5 Flash (`@google/genai`) |
| Database | Firebase Firestore + Realtime Database |
| Frontend | React 19, Vite, Tailwind CSS v4, shadcn/ui, Framer Motion |
| Process manager | PM2 |

## Project structure

```
WhatsMyTask/
├── backend/
│   ├── src/
│   │   ├── index.ts          # Express server + routes
│   │   ├── gemini.ts         # AI calls, rate limiter, pre-filter, prompt
│   │   ├── buffer.ts         # Per-sender debounce buffer (60s)
│   │   ├── firestore.ts      # Task CRUD
│   │   ├── firebase.ts       # RTDB message storage
│   │   ├── filter.ts         # Input validation + sanitization
│   │   ├── eod.ts            # End-of-day report
│   │   ├── jobs.ts           # Cron jobs (weekly RTDB cleanup)
│   │   └── config.ts         # Env vars
│   ├── ecosystem.config.cjs  # PM2 config
│   ├── firestore.rules
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── App.tsx
    │   ├── components/       # TaskList, FiltersPanel, StatsView, etc.
    │   └── lib/              # Firebase client, constants
    └── .env.example
```

## Setup

### Prerequisites

- Node.js 20+
- A [Firebase](https://firebase.google.com/) project with Firestore and Realtime Database enabled
- A [Gemini API key](https://aistudio.google.com/app/apikey) (free tier: 25 RPD)
- Android phone with [Automate](https://llamalab.com/automate/) installed

### Backend

```bash
cd backend
npm install
cp .env.example .env
# Fill in .env with your Firebase and Gemini credentials
npm run dev
```

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
# Fill in .env — for local dev, set VITE_API_URL=http://localhost:3001
npm run dev
```

### Production (PM2)

```bash
# Build both
cd frontend && npm run build
cd ../backend && npm run build

# Start with PM2
cd backend && pm2 start ecosystem.config.cjs
```

### Android Automate

Create a flow that:
1. Triggers on incoming WhatsApp notification
2. Sends a POST request to `http://<your-local-ip>:3001/messages` with:
   ```json
   { "text": "...", "sender": "...", "timestamp": 1234567890 }
   ```

## Environment variables

### `backend/.env`

| Variable | Description |
|---|---|
| `FIREBASE_API_KEY` | Firebase project API key |
| `FIREBASE_AUTH_DOMAIN` | `<project>.firebaseapp.com` |
| `FIREBASE_DATABASE_URL` | Realtime Database URL |
| `FIREBASE_PROJECT_ID` | Firebase project ID |
| `FIREBASE_STORAGE_BUCKET` | Storage bucket |
| `FIREBASE_MESSAGING_SENDER_ID` | Messaging sender ID |
| `FIREBASE_APP_ID` | Firebase app ID |
| `GEMINI_API_KEY` | Google AI Studio API key |
| `INTERNAL_TOKEN` | Optional: if set, `/messages` requires `x-token` header |

### `frontend/.env`

Same Firebase vars prefixed with `VITE_`, plus `VITE_API_URL` (empty in prod if co-hosted).

## License

MIT
