import { RotateCcw } from "lucide-react";
import { useState } from "react";
import photoUrl from "../../assets/from-the-roof.svg";
import { useLang } from "../../i18n";
import { cx } from "../../lib/cx";
import { Button, Toggle } from "../ui/controls";
import { useT } from "../../i18n";
import { ChatScreen } from "./ChatScreen";
import { useCopy } from "./copy";
import { layla, line, maya, nour, omar, useLocalChat } from "./localChat";
import { oudRecording } from "./oud";
import { Body, Heading } from "./text";

/** Two leaves in an arched doorway. Behind them is a lit room, and Sami with a tray. */
function Door({ open }: { open: boolean }) {
  const leaf = (side: "left" | "right") => (
    <span
      className={cx("absolute inset-y-0 w-1/2 bg-[#1f4a63] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]", side === "left" ? "left-0 origin-left" : "right-0 origin-right")}
      style={{ transform: `perspective(900px) rotateY(${open ? (side === "left" ? -78 : 78) : 0}deg)` }}
    >
      {["top-[38%] h-[24%]", "top-[67%] h-[27%]"].map((panel) => <span key={panel} className={cx("absolute inset-x-[16%] rounded-sm bg-[#17394f]", panel)} />)}
      <span className={cx("absolute top-[60%] size-3 rounded-full bg-lamp", side === "left" ? "right-2" : "left-2")} />
    </span>
  );
  return (
    <div aria-hidden className="mx-6 rounded-t-full bg-[#2b4160] p-4 pb-0" dir="ltr">
      <div className="relative aspect-3/4 overflow-hidden rounded-t-full bg-[#f0a93b]">
        <svg viewBox="0 0 300 400" className="absolute inset-0 size-full">
          <path d="M0 330h300v70H0Z" fill="#c97f14" />
          <g fill="#12233a">
            <circle cx="150" cy="172" r="33" />
            <path d="M92 400V282c0-42 24-66 58-66s58 24 58 66v118Z" />
            <path d="M92 290l-22 34 26 18h108l26-18-22-34-20 26H112Z" />
          </g>
          <path d="M84 322h132l-9 15H93Z" fill="#f6f9fc" />
          <path d="M98 322c4-22 100-22 104 0Z" fill="#a8480f" />
        </svg>
        {leaf("left")}
        {leaf("right")}
      </div>
    </div>
  );
}

/** A request at the door: nothing opens until you say so. */
export function Consent() {
  const copy = useCopy();
  const t = useT();
  const [answer, setAnswer] = useState<"yes" | "no" | null>(null);
  const open = answer === "yes";
  return (
    <section className="bg-linear-to-b from-[#12233a] to-canvas to-60%">
      <div className="mx-auto grid max-w-6xl items-center gap-x-16 gap-y-12 px-5 pt-24 pb-24 sm:px-8 lg:grid-cols-[1fr_22rem] lg:pt-32 lg:pb-36">
        <div>
          <Heading>{copy.consentTitle}</Heading>
          <Body className="mt-5">{copy.consentBody}</Body>
        </div>
        <div className="mx-auto w-full max-w-sm">
          <Door open={open} />
          <div aria-live="polite" className="rounded-b-3xl bg-raised p-4 sm:min-h-29">
            {answer ? (
              <>
                {open && <p className="animate-arrive mb-3 w-fit rounded-2xl rounded-es-md bg-lamp px-4 py-2.5 text-[0.95rem] text-lamp-ink">{copy.samiSays}</p>}
                <p className="leading-relaxed">{open ? copy.consentYes : copy.consentNo}</p>
                <Button variant="quiet" icon={RotateCcw} onClick={() => setAnswer(null)} className="-ms-3 mt-1">{copy.again}</Button>
              </>
            ) : (
              <>
                <p className="text-center font-medium">{copy.consentAsk}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button onClick={() => setAnswer("yes")}>{t("accept")}</Button>
                  <Button variant="soft" onClick={() => setAnswer("no")}>{t("decline")}</Button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function eveningLines() {
  const plan = line(nour, "الشاي على ليلى، والمكان عندي. الباب مفتوح من الثامنة 🏮", { ago: 190 });
  const ask = line(maya, "Is there a seat with a view?", { ago: 44 });
  return [
    plan,
    line(omar, "وصلت قبلكم، وهذا المنظر من عندي", {
      ago: 48,
      attachments: [{ id: "roof", kind: "image", name: "from-the-roof.svg", mime: "image/svg+xml", size: 16_839, width: 900, height: 600, localUrl: photoUrl }],
      reactions: [{ emoji: "😮", userIds: ["maya", "nour"] }],
    }),
    ask,
    line(nour, "كل المقاعد تطل على المدينة", { ago: 42, replyTo: ask, reactions: [{ emoji: "❤️", userIds: ["maya"] }] }),
    line(omar, "", { ago: 12, attachments: [oudRecording()] }),
    line(layla, "أسمعكم من الشارع! دقيقة وأصعد", { ago: 2 }),
  ];
}

/** The real interface, large and in daylight colours. */
export function Evening() {
  const copy = useCopy();
  const lang = useLang();
  const [start] = useState(eveningLines);
  const chat = useLocalChat([layla, omar, nour, maya], () => start, { name: lang === "ar" ? "سهرة الخميس" : "Thursday night", pinned: [start[0].id] });
  return (
    <section className="mx-auto grid max-w-[88rem] gap-x-14 gap-y-10 px-5 pb-28 sm:px-8 lg:grid-cols-[minmax(0,1.9fr)_minmax(17rem,1fr)] lg:px-12 lg:pb-40">
      <div className="lg:order-2 lg:self-end lg:pb-6">
        <Heading>{copy.groupTitle}</Heading>
        <Body className="mt-5">{copy.groupBody}</Body>
        <Body className="mt-3">{copy.groupVoice}</Body>
      </div>
      <ChatScreen chat={chat} viewer={layla} lang={lang} theme="light" label={copy.groupTitle} className="h-[min(46rem,88svh)] min-h-120 rounded-3xl" />
    </section>
  );
}

const regretLines = (en: boolean) => [
  line(maya, "What time tonight?", { ago: 3 }),
  line(layla, en ? "At nine, on the roof" : "الساعة تسعة، على السطح", { ago: 1 }),
];

/** One message, two screens, and the buttons that change it. */
export function Regret() {
  const copy = useCopy();
  const en = useLang() === "en";
  const chat = useLocalChat([layla, maya], () => regretLines(en));
  const target = chat.messages.at(-1)!;
  const gone = Boolean(target.deletedAt);
  const hidden = target.hiddenFor.length > 0;
  const screen = "h-76 rounded-3xl";
  return (
    <section className="bg-surface">
      <div className="mx-auto max-w-6xl px-5 py-24 sm:px-8 lg:py-32">
        <div className="grid items-end gap-x-16 gap-y-5 lg:grid-cols-2">
          <Heading>{copy.regretTitle}</Heading>
          <Body>{copy.regretBody}</Body>
        </div>
        <div className="mt-12 grid items-center gap-5 md:grid-cols-[1fr_auto_1fr]">
          <figure>
            <ChatScreen chat={chat} viewer={layla} lang={en ? "en" : "ar"} theme="light" canWrite={false} label={copy.yourScreen} className={screen} />
            <figcaption className="mt-3 text-center text-sm text-ink-2">{copy.yourScreen}</figcaption>
          </figure>
          <div className="grid gap-2 max-md:order-first md:w-52 md:pb-8">
            <Button variant="soft" disabled={gone || hidden || Boolean(target.editedAt)} onClick={() => chat.edit(target.id, en ? "At half past eight, on the roof" : "الساعة ثمانية ونصف، على السطح")}>{copy.doEdit}</Button>
            <Button variant="soft" disabled={gone || hidden} onClick={() => chat.removeForAll(target.id)}>{copy.doDeleteAll}</Button>
            <Button variant="soft" disabled={hidden} onClick={() => chat.hide(target.id, "layla")}>{copy.doDeleteMe}</Button>
            <Button variant="quiet" icon={RotateCcw} onClick={() => chat.restart(regretLines(en))}>{copy.doReset}</Button>
          </div>
          <figure>
            <ChatScreen chat={chat} viewer={maya} lang="en" theme="dark" canWrite={false} label={copy.screenOf.replace("{name}", "Maya")} className={cx(screen, "border border-line")} />
            <figcaption className="mt-3 text-center text-sm text-ink-2">{copy.screenOf.replace("{name}", "Maya")}</figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}

/** Two switches that rewrite the sentence, for both people at once. */
export function Privacy() {
  const copy = useCopy();
  const t = useT();
  const [presence, setPresence] = useState(true);
  const [read, setRead] = useState(true);
  return (
    <section className="mx-auto max-w-6xl px-5 py-28 sm:px-8 lg:py-40">
      <h2 className="text-[clamp(1.35rem,2.2vw,1.75rem)] font-semibold text-balance">{copy.privacyTitle}</h2>
      <p aria-live="polite" className="mt-6 min-h-[7.8em] font-display sm:min-h-[5.2em] lg:min-h-[3.9em] text-[clamp(2.3rem,5.6vw,5rem)] leading-[1.3] text-balance">
        <span className={cx("transition-colors duration-300", presence ? "text-lamp" : "text-ink-3")}>{presence ? copy.bothOnline : copy.noneOnline}</span>{" "}
        <span className={cx("transition-colors duration-300", read ? "text-lamp" : "text-ink-3")}>{read ? copy.bothRead : copy.noneRead}</span>
      </p>
      <div className="mt-8 grid max-w-3xl gap-x-14 border-t border-line pt-3 sm:grid-cols-2">
        <Toggle label={t("showPresence")} checked={presence} onChange={setPresence} />
        <Toggle label={t("showRead")} checked={read} onChange={setRead} />
      </div>
    </section>
  );
}
