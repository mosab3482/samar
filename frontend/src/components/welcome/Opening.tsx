import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { useLang } from "../../i18n";
import { cx } from "../../lib/cx";
import { usePrefs } from "../../stores/prefs";
import { Wordmark } from "../brand/Logo";
import { Rooftops } from "../brand/Rooftops";
import { Actions } from "./Actions";
import { ChatScreen } from "./ChatScreen";
import { useCopy } from "./copy";
import { Lamps } from "./Lamps";
import { layla, line, maya, reducedMotion, useLocalChat, type LocalChat } from "./localChat";

const DUSK = "linear-gradient(#16335a 0%, #2c5480 38%, #6f8ca3 60%, #dcb48f 76%, #f3a953 90%)";

const HEIGHT = "lg:h-[min(35rem,calc(100svh-15rem))] lg:min-h-96";

const START = () => [
  line(maya, "Are we still on for tonight?", { ago: 4 }),
  line(layla, "أكيد. السطح جاهز والشاي على النار", { ago: 3 }),
  line(maya, "I know “الشاي”! On my way 😄", { ago: 1 }),
];
const SCENE = [
  [layla, "كلمة الليلة: سمر", 1300],
  [maya, "What does it mean?", 1100],
  [layla, "حديث الأصدقاء في الليل", 1500],
] as const;

/** Plays the scene once. It stops as soon as the visitor starts writing. */
function useScene({ send, write }: LocalChat) {
  const stop = useRef(() => {});
  useEffect(() => {
    let timer = 0;
    let step = 0;
    const pace = (ms: number) => (reducedMotion() ? 0 : ms);
    const next = () => {
      const [who, text, ms] = SCENE[step];
      write(who.id, true);
      timer = window.setTimeout(() => {
        send(who, text);
        if (++step < SCENE.length) timer = window.setTimeout(next, pace(1500));
      }, pace(ms));
    };
    timer = window.setTimeout(next, pace(1700));
    stop.current = () => {
      clearTimeout(timer);
      SCENE.forEach(([who]) => write(who.id, false));
    };
    return () => clearTimeout(timer);
  }, [send, write]);
  return stop;
}

export function Opening() {
  const copy = useCopy();
  const lang = useLang();
  const { set } = usePrefs();
  const chat = useLocalChat([layla, maya], START);
  const stop = useScene(chat);
  const stopped = useRef(false);
  const touch = () => {
    if (stopped.current) return;
    stopped.current = true;
    stop.current();
  };

  // The screen in the visitor's language comes first.
  const screens = [
    { viewer: layla, lang: "ar", theme: "light" },
    { viewer: maya, lang: "en", theme: "dark" },
  ] as const;
  const [first, second] = lang === "ar" ? screens : [screens[1], screens[0]];
  const leftmost = lang === "ar" ? second : first;
  const pass = chat.crossing && { key: chat.crossing.key, leftward: chat.crossing.from !== leftmost.viewer.id };

  const building = (screen: (typeof screens)[number], className: string) => (
    <ChatScreen
      chat={chat}
      viewer={screen.viewer}
      lang={screen.lang}
      theme={screen.theme}
      label={copy.screenOf.replace("{name}", screen.viewer.fullName)}
      onTouch={touch}
      className={cx("rounded-t-3xl border-x-8 border-t-8 border-[#0b1524]", HEIGHT, className)}
    />
  );

  return (
    <div className="relative isolate flex min-h-svh flex-col overflow-hidden text-[#f5f9fd]" style={{ background: DUSK }}>
      <Rooftops time="dusk" lamps={false} className="absolute inset-x-0 bottom-0 -z-10 h-52 w-full lg:aspect-900/330 lg:h-auto" />
      <header className="flex items-center justify-between gap-3 px-5 pt-4 sm:px-8 lg:px-12">
        <Wordmark onNight />
        <nav className="flex items-center gap-1 text-[0.95rem] font-medium">
          <button
            type="button"
            lang={lang === "ar" ? "en" : "ar"}
            onClick={() => set({ lang: lang === "ar" ? "en" : "ar" })}
            className="min-h-11 rounded-xl px-3 hover:bg-[#0b1524]/35"
          >
            {lang === "ar" ? "English" : "العربية"}
          </button>
          <Link to="/auth" className="grid min-h-11 place-items-center rounded-xl px-3 hover:bg-[#0b1524]/35">{copy.signIn}</Link>
        </nav>
      </header>

      <main className="mx-auto grid w-full max-w-[88rem] flex-1 px-5 sm:px-8 lg:grid-cols-[minmax(15rem,21rem)_1fr_minmax(15rem,21rem)] lg:grid-rows-[auto_1fr] lg:px-12">
        <h1 className="pt-8 text-center font-display text-[clamp(3.1rem,9.2vw,8.6rem)] leading-[1.08] text-balance sm:pt-10 lg:col-span-3 lg:pt-4">
          {copy.title}
        </h1>
        <div className="relative z-1 pt-3 text-center lg:col-start-2 lg:row-start-2 lg:px-6 lg:pt-5">
          <p className="mx-auto max-w-[33ch] text-[1.08rem] leading-relaxed text-balance">{copy.intro}</p>
          <Actions className="mt-6" />
        </div>
        {/* As tall as the screens, so the string always hangs from their tops. */}
        <div aria-hidden className={cx("pointer-events-none relative hidden self-end lg:order-2 lg:col-start-2 lg:row-start-2 lg:block", HEIGHT)}>
          <Lamps count={11} pass={pass} className="absolute -inset-x-1 top-5 h-[clamp(7.5rem,20svh,12rem)]" />
        </div>
        {building(first, "z-1 mt-10 h-88 w-[92%] rounded-b-3xl border-b-8 sm:w-4/5 lg:col-start-1 lg:row-start-2 lg:mt-6 lg:w-auto lg:self-end lg:rounded-b-none lg:border-b-0")}
        <Lamps count={7} pass={pass} className="relative z-2 mx-[8%] h-9 sm:mx-[20%] lg:hidden" />
        {building(second, "z-1 mt-4 h-88 w-[92%] justify-self-end sm:w-4/5 lg:justify-self-stretch lg:col-start-3 lg:row-start-2 lg:mt-6 lg:w-auto lg:self-end")}
      </main>
    </div>
  );
}
