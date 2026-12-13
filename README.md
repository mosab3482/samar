<div align="center">

# 💬 YoyaChat

**Real-time chat with friend Connect IDs, live presence, typing indicators and unread badges.**

[**Live demo →**](https://yoyachat.vercel.app)

![Node.js](https://img.shields.io/badge/Node.js-339933?logo=nodedotjs&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-010101?logo=socketdotio&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?logo=mongodb&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-DC382D?logo=redis&logoColor=white)
![React](https://img.shields.io/badge/React_19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)


[![CI](https://github.com/mosab3482/yoyachat/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/mosab3482/yoyachat/actions/workflows/ci.yml)
</div>

> **My contribution:** I designed and built the **backend** (REST API, Socket.IO real-time layer, Redis presence, authentication) and fixed the frontend ↔ backend integration. The React frontend was pre-built.

## Features

- **Real-time messaging** over Socket.IO
- **Secure auth** — signup/login with bcrypt-hashed passwords and a JWT stored in an **HTTP-only cookie**; the same token authenticates the WebSocket handshake
- **Connect IDs** — add friends with a unique 6-digit code instead of searching by email (privacy-friendly)
- **Online / offline presence** backed by Redis
- **Typing indicators** and **unread-message badges**
- Persistent conversations and message history in MongoDB

## Architecture

```mermaid
flowchart LR
    subgraph Client
      UI[React + Vite<br/>Zustand · React Query]
    end
    UI -- REST + cookie --> API[Express API]
    UI -- WebSocket --> IO[Socket.IO server]
    API --> DB[(MongoDB<br/>users · friendships<br/>conversations · messages)]
    IO --> DB
    IO <--> R[(Redis<br/>presence & socket sessions)]
```

**Why Redis?** Socket IDs and online status are ephemeral and read on every connect/disconnect. Keeping them in Redis keeps presence fast and consistent without writing transient state to MongoDB.

## Tech Stack

| Layer | Tools |
|---|---|
| Backend | Node.js, Express 5, Socket.IO, Mongoose, Redis, JWT, bcrypt |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS, Zustand, TanStack Query |
| Infra | Docker Compose (MongoDB + Redis) |

## Getting Started

**Prerequisites:** Node.js 20+, Docker.

```bash
git clone https://github.com/mosab3482/yoyachat.git
cd yoyachat
```

**1. Start MongoDB and Redis**

```bash
cd backend
docker compose up -d
```

**2. Configure and run the backend**

```bash
cp .env.example .env     # set a strong JWT_SECRET
npm install
npm start                # http://localhost:4000
```

**3. Run the frontend**

```bash
cd ../frontend
cp .env.example .env
npm install
npm run dev              # http://localhost:5173
```

### Environment variables (`backend/.env`)

| Variable | Example | Description |
|---|---|---|
| `PORT` | `4000` | API port |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed CORS / WebSocket origin |
| `MONGO_URL` | `mongodb://127.0.0.1:27017/myChatApp` | MongoDB connection |
| `REDIS_URI` | `redis://127.0.0.1:6379` | Redis connection |
| `JWT_SECRET` | *(long random string)* | JWT signing secret |
| `NODE_ENV` | `development` | Environment |

## API

REST (all under `/api`, cookie-authenticated except register/login):

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Log in (sets HTTP-only cookie) |
| POST | `/api/auth/logout` | Log out |
| GET | `/api/auth/me` | Current user |
| GET | `/api/conversations` | My conversations |
| GET | `/api/conversations/check-connect-code` | Validate a friend's Connect ID |
| GET | `/api/conversations/:conversationId/messages` | Message history |

Socket.IO events (`backend/socket/`):

| Client → server | Purpose |
|---|---|
| `conversation:request` | Send a friend request by Connect ID |
| `conversation:send-message` | Send a message |
| `conversation:typing` | Typing indicator |
| `conversation:mark-as-read` | Reset unread counter |

| Server → client | Purpose |
|---|---|
| `conversation:accept` | New conversation created |
| `conversation:new-message` / `conversation:update-conversation` | Live message + conversation preview |
| `conversation:update-unread-counts` | Unread badges |
| `conversation:update-typing` | Friend is typing |
| `conversation:online-status` | Friend came online / went offline |

## Project Structure

```
.
├── backend/
│   ├── controllers/ routes/ models/ middlewares/
│   ├── socket/            # auth middleware, conversation events, helpers
│   ├── services/RedisService.js
│   └── docker-compose.yaml
└── frontend/              # React + Vite app (pre-built)
```

## Tests

```bash
cd backend
npm install
npm test
```

Tests cover the JWT cookie middleware (missing, tampered, expired and orphaned tokens) and Connect ID generation. CI also builds the frontend.

## Author

Backend by [Mosab Mohammed Alawad](https://github.com/mosab3482) · [LinkedIn](https://www.linkedin.com/in/mosab3482/)
