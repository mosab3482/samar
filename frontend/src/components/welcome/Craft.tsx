import { useEffect, useState } from "react";
import { cx } from "../../lib/cx";
import { directionOf } from "../../lib/text";
import { Button, Choice } from "../ui/controls";
import { useCopy } from "./copy";
import { reducedMotion } from "./localChat";
import { Body, Heading } from "./text";

const SENTENCES = [
  "الموعد 8:30 PM عند Maya (الطابق 3).",
  "أرسل plan-v2.pdf إلى Omar قبل 9:00!",
  "«Stay» تعني ابقَ، و«see you» تعني أراك.",
];

/** The same sentences, with and without direction handling. */
export function Mixed() {
  const copy = useCopy();
  const [mode, setMode] = useState<"on" | "off">("on");
  return (
    <section data-theme="light" className="bg-[#eeb359] text-[#20160a]">
      <div className="mx-auto grid max-w-6xl gap-x-16 gap-y-10 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1.35fr] lg:py-32">
        <div>
          <Heading className="text-[clamp(2.2rem,3.8vw,3.4rem)]!">{copy.mixedTitle}</Heading>
          <Body className="mt-5 text-[#3a2806]!">{copy.mixedBody}</Body>
          <div className="mt-7 max-w-sm">
            <Choice hideLabel label={copy.mixedLabel} value={mode} onChange={setMode} options={[{ value: "on", label: copy.mixedOn }, { value: "off", label: copy.mixedOff }]} />
          </div>
        </div>
        <div lang="ar" className="flex flex-col items-start justify-center gap-3 text-[clamp(1.15rem,2.2vw,1.6rem)] leading-relaxed">
          {SENTENCES.map((sentence) => (
            <p
              key={sentence}
              dir={mode === "on" ? directionOf(sentence) : "ltr"}
              className={cx("w-fit rounded-2xl px-5 py-3.5", mode === "on" ? "bg-mine text-mine-ink" : "bg-[#f6d199] text-[#3a2806]")}
            >
              {sentence}
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}

const FILES = ["queries/messages.ts", "utils/schemas.js", "conversationAccess.js", "services/messages.js", "realtime/hub.js", "services/conversations.js"];
const STEP = 620;

/** The stops of one message, hung on the same string of lamps. */
export function Path() {
  const copy = useCopy();
  const last = FILES.length - 1;
  const [at, setAt] = useState(last);
  const moving = at < last;

  useEffect(() => {
    if (!moving) return;
    const timer = setTimeout(() => setAt(at + 1), reducedMotion() ? 0 : STEP);
    return () => clearTimeout(timer);
  }, [at, moving]);

  return (
    <section className="mx-auto max-w-[88rem] px-5 pt-28 pb-24 sm:px-8 lg:px-12 lg:pt-40">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <div>
          <Heading>{copy.pathTitle}</Heading>
          <Body className="mt-4">{copy.pathBody}</Body>
        </div>
        <Button disabled={moving} onClick={() => setAt(-1)} className="h-12 px-5">{copy.pathSend}</Button>
      </div>
      <div className="relative mt-14 lg:mt-20">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-x-0 top-0 hidden h-16 w-full overflow-visible lg:block" aria-hidden>
          <path d="M0 0Q50 150 100 0" fill="none" stroke="var(--line)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
        <ol className="grid gap-x-6 max-lg:border-s-2 max-lg:border-line lg:grid-cols-6">
          {copy.path.map(([name, text], i) => {
            const s = (i + 0.5) / FILES.length;
            const lit = i <= at;
            return (
              <li key={FILES[i]} style={{ "--hang": `${4 * 0.75 * 4 * s * (1 - s)}rem` } as React.CSSProperties} className="relative pb-8 max-lg:ps-7 lg:pt-(--hang) lg:text-center">
                <span aria-hidden className="mx-auto hidden h-3 w-px bg-line lg:block" />
                <span
                  aria-hidden
                  className={cx("block h-7 w-5 rounded-t-md rounded-b-full transition-colors duration-300 max-lg:absolute max-lg:-start-[11px] max-lg:top-0.5 lg:mx-auto", lit ? "bg-lamp" : "bg-[#2b4160]", i === at && moving && "bg-[#fff3d6]!")}
                />
                <h3 className="text-lg font-semibold lg:mt-4">{name}</h3>
                <p className="mt-1.5 max-w-[34ch] text-[0.95rem] leading-relaxed text-ink-2 lg:mx-auto">{text}</p>
                <code className="mt-2 inline-block text-[0.8rem] text-ink-3 ltr-isolate">{FILES[i]}</code>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

const ANSWERS = [
  { request: "GET /api/conversations/64b0…0000/messages", status: "404 Not Found", body: '{\n  "code": "NOT_FOUND",\n  "message": "Conversation not found"\n}', test: "messages.test.js", name: "an outsider can do nothing with a conversation id" },
  { request: "GET /api/files/6b2b…4e10", status: "200 OK", body: "Content-Type: application/octet-stream\nContent-Disposition: attachment; filename=holiday.png\nX-Content-Type-Options: nosniff\nContent-Security-Policy: default-src 'none'; sandbox", test: "files.test.js", name: "a page dressed up as a picture is downloaded, never shown" },
  { request: "POST /api/auth/login", status: "429 Too Many Requests", body: '{\n  "code": "RATE_LIMITED",\n  "message": "Too many attempts. Try again later."\n}', test: "rateLimit.test.js", name: "guessing a password is cut off" },
  { request: 'POST /api/friends/requests  {"connectCode": {"$gt": ""}}', status: "400 Bad Request", body: '{\n  "code": "VALIDATION",\n  "message": "Some fields are not valid",\n  "fields": { "connectCode": "Invalid input: expected string, received object" }\n}', test: "friends.test.js", name: "a Connect ID must be a code, not a query" },
  { request: "POST /api/auth/logout  Origin: https://other-site.example", status: "403 Forbidden", body: '{\n  "code": "BAD_ORIGIN",\n  "message": "This request came from another site"\n}', test: "auth.test.js", name: "writes from another site are refused" },
];

/** What the server answers when someone misbehaves. */
export function Abuse() {
  const copy = useCopy();
  const [chosen, setChosen] = useState(0);
  const answer = ANSWERS[chosen];
  return (
    <section className="bg-surface">
      <div className="mx-auto max-w-6xl px-5 py-24 sm:px-8 lg:py-32">
        <Heading>{copy.abuseTitle}</Heading>
        <Body className="mt-5">{copy.abuseBody}</Body>
        <div className="mt-12 grid gap-x-12 gap-y-6 lg:grid-cols-[1fr_1.25fr]">
          <div role="group" aria-label={copy.abuseTitle} className="self-start divide-y divide-line border-y border-line">
            {copy.abuse.map(([attempt], i) => (
              <button
                key={ANSWERS[i].test + i}
                type="button"
                aria-pressed={i === chosen}
                onClick={() => setChosen(i)}
                className={cx("block min-h-14 w-full py-3 text-start text-[1.05rem] transition-colors", i === chosen ? "font-semibold text-lamp" : "text-ink-2 hover:text-ink")}
              >
                {attempt}
              </button>
            ))}
          </div>
          <div aria-live="polite" className="flex min-w-0 flex-col rounded-3xl bg-canvas p-5 sm:p-7">
            <pre dir="ltr" className="overflow-x-auto font-mono text-[0.85rem] leading-relaxed whitespace-pre-wrap text-ink-2 [overflow-wrap:anywhere] lg:min-h-46">
              {answer.request}{"\n"}
              <span className="font-semibold text-lamp">{answer.status}</span>{"\n\n"}
              <span className="text-ink">{answer.body}</span>
            </pre>
            <p className="mt-5 leading-relaxed">{copy.abuse[chosen][1]}</p>
            <p className="mt-4 text-sm text-ink-3">{copy.testedIn}</p>
            <p dir="ltr" className="mt-1 font-mono text-[0.8rem] leading-relaxed text-ink-2">{answer.test}: {answer.name}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
