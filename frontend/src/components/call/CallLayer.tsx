import { ChevronDown, Mic, MicOff, Phone, PhoneOff, SwitchCamera, Video, VideoOff, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useT, type Key } from "../../i18n";
import { cx } from "../../lib/cx";
import { duration } from "../../lib/time";
import { acceptCall, endCall, flipCamera, minimiseCall, toggleCamera, toggleMicrophone, useCall, type CallState } from "../../realtime/call";
import { Avatar } from "../ui/Avatar";
import { Cut } from "../ui/Cut";
import { SCENES } from "../wallpaper/scenes";
import { LampString } from "./LampString";

/** Everything a call shows, from the first ring to the end. The sound stays on whichever of it is open. */
export default function CallLayer() {
  const call = useCall((state) => state.call);
  if (!call) return null;
  return (
    <>
      {call.phase === "incoming" ? <Incoming call={call} /> : call.minimised ? <Bar call={call} /> : <Screen call={call} />}
      {call.remote && <Sound stream={call.remote} />}
    </>
  );
}

const attach = (stream: MediaStream) => (element: HTMLMediaElement | null) => {
  if (element && element.srcObject !== stream) element.srcObject = stream;
};

const Sound = ({ stream }: { stream: MediaStream }) => <audio ref={attach(stream)} autoPlay hidden />;

const WAITING: Record<Exclude<CallState["phase"], "live">, Key> = {
  incoming: "callIncomingVoice", ringing: "callRinging", connecting: "callConnecting", reconnecting: "callReconnecting",
};

/** What is going on, or how long the two have been talking. */
function Progress({ call }: { call: CallState }) {
  const t = useT();
  const { phase, since } = call;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!since) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [since]);
  if (phase !== "live" || !since) return <span role="status">{t(WAITING[phase === "live" ? "connecting" : phase])}</span>;
  return <bdi className="tabular-nums">{duration(Math.max(0, Math.round((now - since) / 1000)))}</bdi>;
}

interface ControlProps {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  tone?: "glass" | "off" | "end" | "answer";
  /** Words below the button, where there is room to be clear. */
  caption?: string;
  className?: string;
}

const TONES = {
  glass: "bg-white/15 text-white hover:bg-white/25",
  off: "bg-white text-[#12233a] hover:bg-white/85",
  end: "bg-[#c93a30] text-white hover:bg-[#b12f26]",
  answer: "bg-[#1b8257] text-white hover:bg-[#166e49]",
};

function Control({ icon: Icon, label, onClick, tone = "glass", caption, className }: ControlProps) {
  return (
    <span className={cx("flex flex-col items-center gap-1.5", className)}>
      <button type="button" onClick={onClick} aria-label={label} title={label} className={cx("grid size-14 place-items-center rounded-full transition-colors", TONES[tone])}>
        <Icon className="size-6" aria-hidden />
      </button>
      {caption && <span aria-hidden className="text-xs text-white/85">{caption}</span>}
    </span>
  );
}

function Incoming({ call }: { call: CallState }) {
  const t = useT();
  const { peer, kind } = call;
  const says = t(kind === "video" ? "callIncomingVideo" : "callIncomingVoice");
  return (
    <div role="dialog" aria-label={`${peer.fullName} ${says}`} className="animate-arrive pointer-events-auto fixed inset-x-3 top-3 z-60 overflow-hidden rounded-3xl bg-[#0f1f36] text-white shadow-pop ring-1 ring-white/10 sm:start-auto sm:end-4 sm:w-96">
      <div className="absolute inset-x-6 top-0 flex justify-center"><LampString stream={null} lit /></div>
      <div className="relative flex items-center gap-3.5 px-5 pt-20">
        <Avatar user={peer} />
        <div role="alert" className="min-w-0 flex-1">
          <Cut className="text-lg leading-snug font-semibold">{peer.fullName}</Cut>
          <p className="text-sm text-white/80">{says}</p>
        </div>
      </div>
      <div className="relative flex justify-around px-3 pt-5 pb-5">
        <Control icon={PhoneOff} tone="end" label={t("callDecline")} caption={t("callDecline")} onClick={endCall} />
        {kind === "video" && <Control icon={Phone} label={t("callAnswerVoice")} caption={t("callAnswerVoice")} onClick={() => void acceptCall(false)} />}
        <Control icon={kind === "video" ? Video : Phone} tone="answer" label={t("callAnswer")} caption={t("callAnswer")} onClick={() => void acceptCall(kind === "video")} />
      </div>
    </div>
  );
}

/** While the call goes on, the rest of the app stays usable. */
function Bar({ call }: { call: CallState }) {
  const t = useT();
  return (
    <div className="flex shrink-0 items-center gap-1 bg-[#176b48] ps-4 pe-2 text-sm text-white">
      <button type="button" onClick={() => minimiseCall(false)} aria-label={t("callReturn")} title={t("callReturn")} className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-start">
        <Phone className="size-4 shrink-0" aria-hidden />
        <Cut className="font-medium">{call.peer.fullName}</Cut>
        <span className="shrink-0"><Progress call={call} /></span>
      </button>
      <button type="button" onClick={toggleMicrophone} aria-label={t(call.mine.audio ? "callMute" : "callUnmute")} title={t(call.mine.audio ? "callMute" : "callUnmute")} className="grid size-11 place-items-center rounded-full hover:bg-white/15">
        {call.mine.audio ? <Mic className="size-5" aria-hidden /> : <MicOff className="size-5" aria-hidden />}
      </button>
      <button type="button" onClick={endCall} aria-label={t("callEnd")} title={t("callEnd")} className="grid size-11 place-items-center rounded-full hover:bg-white/15">
        <PhoneOff className="size-5" aria-hidden />
      </button>
    </div>
  );
}

const { Picture: Roof } = SCENES.roof;

function Screen({ call }: { call: CallState }) {
  const t = useT();
  const { peer, phase, mine, theirs, camera, remote, facingMe } = call;
  const screen = useRef<HTMLDivElement>(null);
  const watching = Boolean(remote && theirs.video && call.since);
  const cameras = useCameras(mine.video);
  useAwake();

  // Full screen means the keyboard belongs here, until the call is put aside.
  useEffect(() => {
    const before = document.activeElement;
    screen.current?.focus();
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);

  return (
    <div
      ref={screen}
      role="dialog"
      aria-modal
      aria-label={t(call.kind === "video" ? "videoCall" : "voiceCall")}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape") minimiseCall(true);
        if (event.key === "Tab") keepInside(event, screen.current!);
      }}
      className="animate-fade pointer-events-auto fixed inset-0 z-60 flex flex-col overflow-hidden bg-[#0b1524] text-white outline-none"
    >
      {watching ? (
        <video ref={attach(remote!)} autoPlay playsInline muted className="absolute inset-0 size-full object-contain max-md:object-cover" />
      ) : (
        <div aria-hidden className="absolute inset-0"><Roof /><div className="absolute inset-0 bg-linear-to-b from-[#0b1524]/30 via-[#0b1524]/45 to-[#0b1524]/90" /></div>
      )}

      <header className={cx("relative flex items-center gap-3 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-8", watching && "bg-linear-to-b from-black/65 to-transparent")}>
        <button type="button" onClick={() => minimiseCall(true)} aria-label={t("callMinimise")} title={t("callMinimise")} className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20">
          <ChevronDown className="size-6" aria-hidden />
        </button>
        {watching && (
          <div className="min-w-0">
            <Cut className="font-semibold">{peer.fullName}</Cut>
            <p className="text-sm text-white/85"><Progress call={call} /></p>
          </div>
        )}
      </header>

      {!watching && (
        <div className="relative flex min-h-0 flex-1 flex-col items-center gap-4 px-6 text-center short:gap-2">
          <LampString stream={remote} lit={phase === "live"} />
          <span className="mt-[4vh] scale-125 short:hidden"><Avatar user={peer} size="lg" /></span>
          <h2 dir="auto" className="mt-5 max-w-full text-3xl font-semibold text-balance [overflow-wrap:anywhere]">{peer.fullName}</h2>
          <p className="text-lg text-white/85"><Progress call={call} /></p>
        </div>
      )}

      {phase === "live" && !theirs.audio && (
        <p role="status" className="relative mx-auto mb-3 flex items-center gap-2 rounded-full bg-black/45 px-4 py-2 text-sm">
          <MicOff className="size-4" aria-hidden /> {t("callPeerMuted", { name: peer.fullName })}
        </p>
      )}
      {camera && (
        <video ref={attach(camera)} autoPlay playsInline muted aria-hidden className={cx("absolute end-4 bottom-40 max-h-[34vh] w-28 rounded-2xl bg-black object-cover shadow-pop ring-2 ring-white/25 sm:w-56", facingMe && "-scale-x-100")} />
      )}

      <footer className={cx("relative flex justify-center gap-4 px-4 pt-6 pb-[max(2rem,env(safe-area-inset-bottom))] max-sm:gap-3", watching && "mt-auto bg-linear-to-t from-black/70 to-transparent")}>
        <Control icon={mine.audio ? Mic : MicOff} tone={mine.audio ? "glass" : "off"} label={t(mine.audio ? "callMute" : "callUnmute")} onClick={toggleMicrophone} />
        <Control icon={mine.video ? VideoOff : Video} label={t(mine.video ? "callCameraOff" : "callCameraOn")} onClick={() => void toggleCamera()} />
        {mine.video && cameras > 1 && <Control icon={SwitchCamera} label={t("callFlip")} onClick={() => void flipCamera()} />}
        <Control icon={PhoneOff} tone="end" label={t("callEnd")} onClick={endCall} />
      </footer>
    </div>
  );
}

function keepInside(event: { shiftKey: boolean; preventDefault: () => void }, root: HTMLElement) {
  const buttons = [...root.querySelectorAll("button")];
  const edge = event.shiftKey ? buttons[0] : buttons.at(-1);
  if (document.activeElement !== edge && document.activeElement !== root) return;
  event.preventDefault();
  (event.shiftKey ? buttons.at(-1) : buttons[0])?.focus();
}

/** Counted again once the camera is on, because browsers do not tell before that. */
function useCameras(on: boolean): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let wanted = true;
    void navigator.mediaDevices?.enumerateDevices().then((devices) => {
      if (wanted) setCount(devices.filter(({ kind }) => kind === "videoinput").length);
    });
    return () => {
      wanted = false;
    };
  }, [on]);
  return count;
}

/** A phone that goes to sleep would take the camera and the microphone with it. */
function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let over = false;
    navigator.wakeLock?.request("screen").then(
      (held) => {
        lock = held;
        if (over) void held.release();
      },
      () => {},
    );
    return () => {
      over = true;
      void lock?.release();
    };
  }, []);
}
