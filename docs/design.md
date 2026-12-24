# Samar: design

Samar (سمر, talk among friends in the evening) is the product formerly called YoyaChat.
This page records what it is meant to do and the decisions behind it.

## Goals

- Private, real-time chat for friends, in Arabic and English, on phone and desktop.
- Only participants can read or change a conversation. Nobody becomes a contact without accepting.
- Accounts, friendships and messages created by YoyaChat keep working.
- Someone who has never heard of it can try it within a minute, without an account.

## Not in this phase

- Group calls (every browser would send its video to every other one, or a media server would have to do it).
- Changing the email of an account.

## Approach

Three ways were considered:

| Option | Trade-off |
|---|---|
| **Build on the current stack (chosen)** | Keeps data and hosting. Needs a careful migration of the conversation index. |
| Rewrite on another framework | Same features, more risk, existing deployment thrown away. |
| Restyle only | Fast, but leaves the access-control holes open. |

## Decisions

**One path for changes.** Every mutation is a REST call: validated with zod, rate limited, and covered by
integration tests. Socket.IO delivers the results and carries only short-lived signals (typing, read, call setup).

**Rooms.** Each user has one room, `user:<id>`. Events go to the rooms of the current participants, so
there is no membership to resynchronise when someone is added or removed.

**Access.** `services/conversationAccess.js` is the only place that loads a conversation for a request,
and it always checks membership. Anything else answers 404, so ids cannot be probed.

**Direct chats** need an accepted friendship and no block. **Groups** have admins. New members see messages
from the moment they joined.

**Read marks** come from one `readAt` time per member, not a flag on each message.
Hiding read marks or presence is mutual: whoever hides theirs cannot see other people's.

**Finding people** takes the whole username or the Connect ID. There is no list of suggestions, because one would let
anyone browse the members. Lookups are limited to 40 an hour. Whoever turns off "find me by username" cannot be passed on as a
contact card either.

**Statuses** go to friends only, less those the owner hides them from. They stop being served after 24 hours, and an hourly job
erases them with their photos. A list of viewers follows the rule for read marks: both sides have to share them. An answer is an
ordinary message in the chat, with a short copy of the status it was about, so it still makes sense after the status is gone.

**Calls** use WebRTC. The server introduces two friends and never carries sound or picture unless a TURN relay is
configured. Audio and video are both agreed on at the start, so turning the camera on later needs no new negotiation. Addresses are
exchanged only after the call is answered, so ringing someone does not reveal where they are. "Busy" is said only to people who
may see that person's presence. To everyone else the call just is not answered. Relay passwords are made for each person and
stop working after six hours. Demo visitors do not get one, because anybody can open a demo.

**Files** live in MongoDB GridFS, so they survive redeploys without another service. The type is detected from
the bytes. Only known image and audio types are shown inline; everything else downloads.
Photos are re-encoded in the browser, which also removes the location data cameras embed.

**Storage** has a limit of 500 MB for each person, 20 MB in the demo, because files share the database with everything
else.

**The chat list** needs the last message and unread count of every conversation. Both come from one aggregation
with two indexed lookups. Storing them on the conversation would be faster to read, but each member sees a different
last message once somebody deletes one for themselves or joins late.

**Presence** is a Redis sorted set of sockets with expiry times, refreshed every 30 s. If Redis is down,
presence falls back to the sockets connected to this process and chat keeps working.

**Sessions.** The JWT carries a version number. Changing the password or signing out everywhere raises it.
When live events connect to another domain than the page, browsers may hold the cookie back. The page then asks for a
ticket through its own domain and connects with it. A ticket lasts 60 seconds, opens a live connection and nothing else,
and the connection still ends when the session does.

**Codes by email** confirm a new address and replace a forgotten password. Until the right code comes back, a sign-up is kept
apart from the accounts, so nobody can hold a username or an address that is not theirs. Each request has a long random id that only the
asking browser knows. Without it, someone could sign up with your address and wait for you to type the code. Guesses and mails
are counted in the database, because a free host forgets what is in memory each time it sleeps. The mail repeats nothing the
visitor typed, or strangers could send their own words from this address. Recovery never says whether an account exists.
Signing up still does, as it did before, because a taken email needs a clear answer. A server without mail settings works as it
did, and the site does not offer recovery.

**Cross-site requests.** Writes and WebSocket handshakes from an origin outside `CLIENT_ORIGIN` are refused.

**The demo** (`DEMO_MODE=true`) creates five accounts for each visitor in a sandbox of their own. Friend requests across
sandboxes, or to a real person, answer as if the Connect ID did not exist. The four friends always appear online and
answer with a few prepared lines through the same services real people use. An hourly job erases sandboxes older than
24 hours. At most 200 exist at once, and one address can open six an hour.

**The introduction** needs no server. The API may be asleep on a free host, so a first visit shows the page at once and
the sign-in form never waits either. Its two chat screens are the app's own components with local data.

## Look

By day the speaker is night blue on a pale moonlit surface. By night the room is dark and your own words are
lamp-lit. Amber is reserved for one thing: a sign of life (your bubble at night, unread counts, read marks).
Readex Pro covers Arabic and Latin with one voice. Rakkas, drawn after Arabic poster lettering, is kept for the few
large headings on the introduction and sign-in pages. All spacing uses logical properties, so right-to-left is
the same layout and not a second one.

The introduction is one night on a city roof, from dusk to dawn. The two phones stand among the houses, and a string of
lamps carries each message between them. The same roofs appear wherever a screen would otherwise be empty.

The mails with codes are the same evening. A picture of the roofs ends in the wall of a house, the mail goes on in the colour
of that wall, and the code stands in six lit windows. Signing up shows dusk with friends waiting. A forgotten password
shows night, with a cushion keeping your place. The windows are inline text, so one double-click still copies the whole code.
Titles are part of the picture, because mail programs drop web fonts, and appear as words when pictures are blocked.
There is nothing to click, so a link in such a mail is never ours.

**Direction of text.** A message starts from the side of the script most of its words are in, not of its first letter. An
Arabic sentence often opens with a Latin name. Names inside sentences are isolated with `<bdi>`, and shortened text
loses its end in its own language, never its beginning.

**Themes and backgrounds.** A theme changes a small set of colour variables, so every screen follows without special cases.
Each of the eight was measured in light and dark for a text contrast of at least 4.5 to 1. The scenes are drawn in code, so
they are sharp at any size and add no downloads. The patterns take their colour from the theme. A photo of your own stays in the
browser's storage. The introduction keeps the original colours, because it is the face of the product.

**A call** hangs a string of lamps over the screen, and they glow with your friend's voice. The ringtone is
the same plucked oud string that the introduction plays.

**Motion** shows cause and effect: a message arriving, a lamp passing, a door opening. With reduced motion everything goes
straight to its result.
