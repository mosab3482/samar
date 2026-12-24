<div align="center">

# Samar · سمر

Private chat for friends, in Arabic and English.<br/>
*Samar* is the Arabic word for the talk that keeps friends up at night.

[![CI](https://github.com/mosab3482/samar/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/mosab3482/samar/actions/workflows/ci.yml)

**[Open Samar](https://samar-chat.vercel.app)** · the free server sleeps when nobody uses it, so the first visit can take a minute

<img src="docs/images/welcome.png" alt="The introduction page: two phones on a city roof at dusk, joined by a string of lamps" width="900" />

</div>

The two phones on the introduction page work. Write on one and the message reaches the other, each in its own
language and direction. One click on **Try it now** then opens the real app with a private copy of sample
chats, where the friends read your messages, type and answer. No sign-up is needed.

## What it does

| | |
|---|---|
| **Messages** | Reply, edit, delete for yourself or everyone, react, pin, forward and search. Sent and read marks. Failed messages wait for a retry. |
| **Media** | Photos, files up to 10 MB, and voice messages with a waveform you can seek in |
| **Calls** | Voice and video between two friends, straight from browser to browser. Mute, turn the camera on or off, keep chatting during the call. |
| **Statuses** | A text or a photo that friends see for 24 hours. See who viewed it, answer in the chat, hide it from chosen friends. |
| **Groups** | Admins, roles, adding and removing people. New members see messages from the moment they joined. |
| **Friends** | Nobody can write to you before you accept. Find people by their exact username or a six-digit Connect ID, send a friend's card in a chat, share an invite link, block anyone. |
| **Privacy** | Hide your last seen or your read marks. It works both ways: what you hide, you cannot see of others. You can also choose not to be found by username. |
| **Look** | Eight colour themes, each light and dark. Eight drawn scenes, six patterns or your own photo behind the messages, for all chats or for one. |
| **Interface** | Arabic (right to left) and English, three text sizes, keyboard and touch, phone to desktop |

<img src="docs/images/group.png" alt="A group chat in Arabic with a photo, a reaction and the details panel" width="900" />

<img src="docs/images/phones.png" alt="The app on a phone: the chat list with statuses, a group over a drawn sea, a photo status, and a voice call under glowing lamps" width="900" />

<img src="docs/images/themes.png" alt="The same chat in four themes: pomegranate with waves, lavender with a starry sky, sea with an oasis, and palm with city windows" width="900" />

## How it is built

```mermaid
flowchart LR
    UI["React 19 · TypeScript<br/>TanStack Query · Tailwind 4"]
    UI -- "every change: REST + cookie" --> API["Express 5<br/>zod · rate limits · origin check"]
    API --> S["Services<br/>one access check for every conversation"]
    S --> DB[("MongoDB<br/>data and files (GridFS)")]
    S --> IO["Socket.IO<br/>one room per user"]
    IO -- "results, live" --> UI
    UI -. "typing, read, call signals" .-> IO
    UI <== "calls: WebRTC, browser to browser" ==> UI2["A friend's browser"]
    IO <--> R[("Redis<br/>presence")]
```

Every change goes through REST, where it is validated, limited and easy to test. Socket.IO carries the
results back to everyone concerned, plus a few short-lived signals: typing, read, and what two browsers need to
start a call.

### Problems worth a look

**A retry must not send twice.** The browser gives each message its own id before sending. A unique index on
sender and id means that two copies of the same retry can arrive at once and still store one message.
→ [`services/messages.js`](backend/services/messages.js)

**Ids must not leak anything.** One function loads conversations on behalf of a person, and it checks
membership in the same query. Someone else's conversation and one that never existed give the same 404.
→ [`services/conversationAccess.js`](backend/services/conversationAccess.js)

**Arabic with English inside.** `أرسل plan-v2.pdf إلى Omar قبل 9:00!` keeps its order because each part is
isolated. The side a message starts from depends on the script most of its words are in, where browsers look only at
the first letter. Long names are shortened at the end of their own language.
→ [`lib/text.ts`](frontend/src/lib/text.ts)

**The chat list should not slow down with every chat.** It used to run two queries for each conversation. Now one
aggregation finds the last message and the unread count for all of them. With 200 chats and 30,000 messages the
whole list takes about 130 ms. The old queries alone took 367 ms (median of 15 runs on a development machine,
MongoDB in Docker).
→ [`services/conversations.js`](backend/services/conversations.js)

**A call should survive a bad moment.** Sound and picture do not pass through the server, so losing the connection to it
does not end the talk. The browser has 15 seconds to come back and take up its place in the call. If the path between the
two browsers breaks, the caller looks for a new one. Only the caller ever makes an offer, so the two can never
interrupt each other's negotiation.
→ [`realtime/calls.js`](backend/realtime/calls.js), [`realtime/call.ts`](frontend/src/realtime/call.ts)

**Old accounts keep working.** The project began as YoyaChat, with another data model and an index that made
groups impossible. A migration runs at startup, can be repeated safely, and keeps unread counts exact.
→ [`utils/migrate.js`](backend/utils/migrate.js)

**A demo that strangers can use.** Each visitor gets five accounts of their own, cut off from real people and from
other visitors. Everything in them is erased after 24 hours, uploads included.
→ [`services/demo.js`](backend/services/demo.js)

The reasons behind these choices are in [docs/design.md](docs/design.md).

### Security

- The session is an HTTP-only cookie with a version number. Changing the password or signing out everywhere ends
  every older session, open sockets included.
- Requests that change something, and WebSocket connections, are refused when they come from another site.
- File types are read from the bytes. Only real images and recordings open in the browser; the rest download.
- Photos are drawn again before they are sent, which removes the location that cameras store in them.
- Sign-in, registration, looking for people, calling and sending all have limits.
- An account is created only after the code sent to its address comes back. A code lasts ten minutes and five guesses, is
  stored as a hash, and works only in the browser that asked for it.
- Asking for a new password gives the same answer whether or not the account exists. Replacing it ends every session.
- Someone who blocked you, or who does not want to be found by username, looks the same as a name nobody has.
- A photo you choose as a background stays in your browser. It is never uploaded.

## Run it

You need Node.js 22.12 or newer, and Docker.

```bash
git clone https://github.com/mosab3482/samar.git
cd samar/backend
docker compose up -d --wait      # MongoDB and Redis
cp .env.example .env             # then put a long random string in JWT_SECRET
npm install
npm run seed                     # optional: five sample people and their chats
npm start                        # http://localhost:4000
```

In a second terminal:

```bash
cd samar/frontend
npm install
npm run dev                      # http://localhost:5173
```

The sample people sign in as `layla`, `omar`, `nour`, `maya` and `sami`. Their password is in
[`backend/utils/seedData.js`](backend/utils/seedData.js). Open two browsers to talk to yourself.

### Settings

| `backend/.env` | |
|---|---|
| `CLIENT_ORIGIN` | Where the site runs. Several addresses are separated by commas. Mails take their pictures from the first. **Required** |
| `MONGO_URL` | MongoDB connection. **Required** |
| `JWT_SECRET` | Signs the sessions. The server will not start in production with the example value. **Required** |
| `REDIS_URI` | Redis connection. Without it, presence is kept in memory. |
| `DEMO_MODE` | `true` adds the "Try it now" button |
| `SMTP_URL`, `MAIL_FROM` | The mail server and the address mails come from. The name shown is always the app's. With both, new accounts confirm their email and forgotten passwords can be replaced. Without them, signing up works at once. |
| `STUN_URLS` | Tells browsers their public address for calls. Uses Cloudflare's public server unless you set another. |
| `TURN_URLS`, `TURN_SECRET` | A relay for calls between networks that allow no direct path, such as coturn with `use-auth-secret`. A hosted service with a fixed login uses `TURN_USERNAME` and `TURN_PASSWORD` instead. |
| `TRUST_PROXY` | Number of proxies in front of the server, so that limits count each visitor and not the proxy. Render has `3`, and a site on Vercel that passes `/api` on adds one. |
| `COOKIE_CROSS_SITE` | `false` when the site and the API share one domain in production |

**Site and API on different hosts.** Safari and private windows drop cookies from another domain, so signing in has to
go through the site's own address. [`frontend/vercel.json`](frontend/vercel.json) does that for the public site: Vercel
passes `/api` on to Render. Vercel does not pass on WebSockets, so live events go straight to Render with a ticket that
lasts a minute. For such a setup, change the address in that file, build the frontend with `VITE_SOCKET_URL` set to the
address of the API, and give the API `COOKIE_CROSS_SITE=false` and `TRUST_PROXY=4`.

Browsers allow the camera and microphone only on `localhost` or over HTTPS.

## Tests

```bash
cd backend
docker compose --profile test up -d --wait    # adds a throwaway in-memory MongoDB
npm test

cd ../frontend
npm test && npm run lint && npm run build
```

The backend tests start the real server with a real database and real sockets, then act as several people at once.
They cover who can see what, simultaneous requests, codes by email, live delivery, call signalling, file handling, limits, and the
migration of a YoyaChat database.

## API

All paths start with `/api`. Except for `/health` and the first two rows, they need a signed-in user.

| | |
|---|---|
| `/auth` | `POST /register`, `/login`, `/logout`, `/demo` · `GET /options` |
| `/auth` (codes by email) | `POST /register/verify`, `/register/resend`, `/password/forgot`, `/password/reset` |
| `/auth` (signed in) | `GET /me` · `POST /password`, `/logout-all`, `/socket-ticket` |
| `/users` | `PATCH /me` · `PUT /me/status-audience` · `PUT` `DELETE /me/avatar` · `POST /me/connect-code` · `GET /blocked` · `POST` `DELETE /:id/block` |
| `/friends` | `GET /` · `GET /find` · `POST /requests` · `POST /requests/:id/accept` · `DELETE /requests/:id` · `DELETE /:userId` |
| `/conversations` | `GET /` · `PATCH /:id/settings` · `GET` `POST /:id/messages` · `GET /:id/media` · `GET /:id/pins` · `PUT` `DELETE /:id/pins/:messageId` |
| `/conversations` (groups) | `POST /groups` · `PATCH /:id` · `PUT /:id/avatar` · `POST /:id/members` · `PATCH` `DELETE /:id/members/:userId` · `POST /:id/leave` |
| `/messages` | `PATCH` `DELETE /:id` · `PUT` `DELETE /:id/reaction` · `POST /:id/forward` |
| `/statuses` | `GET /` · `POST /` · `DELETE /:id` · `POST /:id/view` · `GET /:id/viewers` · `POST /:id/reply` |
| `/calls` | `GET /servers` |
| `/files` | `GET /:id`, with byte ranges |
| `/search` | `GET /?q=` |

Errors have a stable `code`, such as `NOT_FRIENDS` or `RATE_LIMITED`, which the interface translates.

| Live event | Meaning |
|---|---|
| `message:new` `message:updated` `message:hidden` | A message arrived, changed, or was hidden on another of your devices |
| `conversation:upsert` `conversation:removed` | A conversation appeared or changed, or you are no longer in it |
| `conversation:read` `conversation:pins` | Someone read up to a time, or the pins changed |
| `friend:request` `presence` `typing` | A request arrived, a friend came or went, someone is writing |
| `call:incoming` `call:accepted` `call:signal` `call:ended` | A call is ringing, was answered, is connecting, or is over |
| `sync` | Something else changed: fetch these lists again |

The browser sends `typing`, `conversation:read` and, for calls, `call:start`, `call:accept`, `call:signal`, `call:end`
and `call:resume`.

## Known limits

- Messages are encrypted on the way, not end to end. The server can read them.
- Calls are between two people. On some networks they connect only through a TURN server, which you have to provide.
  Friends in a direct call can learn each other's IP address, as in most calling apps.
- Live events, calls and rate limits live in one server process. Running several needs the Socket.IO Redis adapter and a
  shared store for the rest.
- Search reads through the text of your own chats. A large archive would need a text index.
- The email of an account cannot be changed.

## Layout

```
backend/
  routes/        HTTP only: read the request, call a service, answer
  services/      the rules: access, messages, groups, statuses, files, presence, mail, the demo
  realtime/      Socket.IO: sign-in, typing, read, delivery, calls
  models/  middlewares/  config/  utils/  test/
frontend/src/
  pages/         one file per screen
  components/    chat, calls, statuses, backgrounds, friends, groups, the introduction page, shared controls
  queries/       everything that talks to the API
  realtime/      applies live events to what is on screen, and runs calls
  i18n/  lib/  stores/
frontend/scripts/  `npm run mail-art` draws the pictures in the mails from the site's own roofs
docs/design.md   decisions and the reasons for them
```

## Author

Backend by [Mosab Mohammed Alawad](https://github.com/mosab3482) · [LinkedIn](https://www.linkedin.com/in/mosab3482/)
