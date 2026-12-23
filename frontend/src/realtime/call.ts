import type { Socket } from "socket.io-client";
import { toast } from "sonner";
import { create } from "zustand";
import { t, type Key } from "../i18n";
import { api, errorText } from "../lib/api";
import type { CallKind, Conversation, PublicUser } from "../types";
import { notifyCall } from "./notify";
import { ring } from "./ringtone";
import { ask } from "./socket";

/**
 * One call at a time with one friend. The server introduces the two browsers (see realtime/calls.js there),
 * and then sound and picture go directly between them.
 *
 * Whoever calls makes every offer, the first one and the ones that repair a connection, so two offers can
 * never cross. Both a sound and a picture line are agreed on at the start, even in a voice call. Turning a
 * camera on later only fills a line that is already there.
 */

type Phase = "incoming" | "ringing" | "connecting" | "live" | "reconnecting";
interface Media { audio: boolean; video: boolean }

export interface CallState {
  conversationId: string;
  kind: CallKind;
  peer: PublicUser;
  incoming: boolean;
  phase: Phase;
  /** When the two could first hear each other. */
  since: number | null;
  mine: Media;
  theirs: Media;
  camera: MediaStream | null;
  remote: MediaStream | null;
  /** Whether my camera looks at me, and is therefore shown like a mirror. */
  facingMe: boolean;
  minimised: boolean;
}

export const useCall = create<{ call: CallState | null }>(() => ({ call: null }));

interface Session {
  id: string | null;
  caller: boolean;
  servers: Promise<RTCIceServer[]>;
  mic: MediaStreamTrack | null;
  camera: MediaStreamTrack | null;
  pc: RTCPeerConnection | null;
  lines: Partial<Record<"audio" | "video", RTCRtpSender>>;
  /** Signals are handled one after another, in the order they came. */
  signals: Promise<unknown>;
  found: RTCIceCandidate[];
  timer?: ReturnType<typeof setTimeout>;
  repair?: ReturnType<typeof setTimeout>;
  notice?: () => void;
}

interface Signal {
  callId: string;
  description?: RTCSessionDescriptionInit;
  candidates?: RTCIceCandidateInit[];
  media?: Media;
}

/** How long two browsers may look for a way to each other. */
const PATIENCE = 25_000;
const VIDEO: MediaTrackConstraints = { width: { ideal: 1280 }, height: { ideal: 720 } };

let session: Session | null = null;

const update = (change: Partial<CallState>) => useCall.setState(({ call }) => ({ call: call && { ...call, ...change } }));
const isCurrent = (one: Session) => session === one;
const current = () => useCall.getState().call;

function begin(caller: boolean, id: string | null, call: Pick<CallState, "conversationId" | "kind" | "peer">) {
  const servers = api.get<{ iceServers: RTCIceServer[] }>("/calls/servers").then(({ data }) => data.iceServers, () => []);
  session = { id, caller, servers, mic: null, camera: null, pc: null, lines: {}, signals: Promise.resolve(), found: [] };
  useCall.setState({
    call: {
      ...call, incoming: !caller, phase: caller ? "connecting" : "incoming", since: null,
      mine: { audio: true, video: call.kind === "video" }, theirs: { audio: true, video: false },
      camera: null, remote: null, facingMe: true, minimised: false,
    },
  });
  return session;
}

/** Puts everything away. What the server has to know is said by whoever calls this. */
function clear() {
  if (!session) return;
  const { mic, camera, pc, timer, repair, notice } = session;
  session = null;
  clearTimeout(timer);
  clearTimeout(repair);
  notice?.();
  ring(null);
  mic?.stop();
  camera?.stop();
  pc?.close();
  useCall.setState({ call: null });
}

/** Microphone and, if wanted, camera. Without a camera the call goes on as a voice call. */
async function openDevices(of: Session, video: boolean) {
  const open = (wanted: MediaStreamConstraints) => navigator.mediaDevices.getUserMedia(wanted);
  let stream: MediaStream;
  try {
    stream = await open({ audio: true, video: video && { ...VIDEO, facingMode: "user" } });
  } catch (error) {
    if (!video) throw error;
    stream = await open({ audio: true });
    toast(t("callNoCamera"));
  }
  if (session !== of) return stream.getTracks().forEach((track) => track.stop());
  of.mic = stream.getAudioTracks()[0];
  setCamera(of, stream.getVideoTracks()[0] ?? null);
}

function setCamera(of: Session, track: MediaStreamTrack | null) {
  if (of.camera !== track) of.camera?.stop();
  of.camera = track;
  void of.lines.video?.replaceTrack(track);
  const { mine } = current()!;
  update({ camera: track && new MediaStream([track]), mine: { ...mine, video: Boolean(track) } });
}

const tell = (data: Omit<Signal, "callId">) => {
  if (session?.id && session.pc) ask("call:signal", { callId: session.id, ...data }).catch(() => {});
};
const tellMedia = () => tell({ media: current()!.mine });

export async function startCall(conversation: Conversation, kind: CallKind) {
  if (session || !conversation.peer) return update({ minimised: false });
  const mine = begin(true, null, { conversationId: conversation.id, kind, peer: conversation.peer });
  try {
    await openDevices(mine, kind === "video");
  } catch {
    if (session === mine) clear();
    return void toast.error(t("callMicDenied"));
  }
  if (!isCurrent(mine)) return;
  try {
    const { callId } = await ask<{ callId: string }>("call:start", { conversationId: conversation.id, kind });
    mine.id = callId;
    // Hung up before the server had answered.
    if (!isCurrent(mine)) return void ask("call:end", { callId }).catch(() => {});
    // The friend may have been quicker than the server's answer.
    if (!mine.pc && current()?.phase === "connecting") {
      update({ phase: "ringing" });
      ring("outgoing");
    }
  } catch (error) {
    if (!isCurrent(mine)) return;
    clear();
    toast.error(errorText(error));
  }
}

export async function acceptCall(video: boolean) {
  const mine = session;
  if (!mine || current()?.phase !== "incoming") return;
  ring(null);
  update({ phase: "connecting" });
  try {
    await openDevices(mine, video);
  } catch {
    if (session === mine) update({ phase: "incoming" });
    return void toast.error(t("callMicDenied"));
  }
  if (!isCurrent(mine)) return;
  try {
    await ask("call:accept", { callId: mine.id });
    if (session === mine) await connect(mine);
  } catch (error) {
    if (!isCurrent(mine)) return;
    clear();
    toast.error(errorText(error));
  }
}

/** Declines, cancels or hangs up, whichever it is at this moment. */
export function endCall() {
  if (session?.id) ask("call:end", { callId: session.id }).catch(() => {});
  clear();
}

export const minimiseCall = (minimised: boolean) => update({ minimised });

export function toggleMicrophone() {
  const call = current();
  if (!session?.mic || !call) return;
  session.mic.enabled = !call.mine.audio;
  update({ mine: { ...call.mine, audio: !call.mine.audio } });
  tellMedia();
}

/** Off means off: the camera is let go, so its light goes out. */
export async function toggleCamera() {
  const mine = session;
  if (!mine) return;
  if (mine.camera) setCamera(mine, null);
  else if (!(await openCamera(mine, current()!.facingMe))) return;
  tellMedia();
}

export async function flipCamera() {
  const mine = session;
  const call = current();
  if (!mine?.camera || !call) return;
  // Phones open one camera at a time.
  mine.camera.stop();
  if (!(await openCamera(mine, !call.facingMe)) && session === mine) setCamera(mine, null);
  tellMedia();
}

async function openCamera(of: Session, facingMe: boolean) {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { ...VIDEO, facingMode: facingMe ? "user" : "environment" } });
    const [track] = stream.getVideoTracks();
    if (session !== of) return track.stop();
    setCamera(of, track);
    update({ facingMe });
    return true;
  } catch {
    if (session === of) toast.error(t("callNoCamera"));
  }
}

async function connect(of: Session) {
  const iceServers = await of.servers;
  if (!isCurrent(of)) return;
  const pc = new RTCPeerConnection({ iceServers });
  of.pc = pc;
  waitForConnection(of);

  let sending: ReturnType<typeof setTimeout> | undefined;
  pc.onicecandidate = ({ candidate }) => {
    if (!candidate) return;
    of.found.push(candidate);
    sending ??= setTimeout(() => {
      sending = undefined;
      if (session === of) tell({ candidates: of.found.splice(0, 60) });
    }, 80);
  };
  pc.ontrack = ({ track }) => update({ remote: new MediaStream([...(current()?.remote?.getTracks() ?? []), track]) });
  pc.onconnectionstatechange = () => {
    if (!isCurrent(of)) return;
    clearTimeout(of.repair);
    if (pc.connectionState === "connected") {
      clearTimeout(of.timer);
      of.timer = undefined;
      update({ phase: "live", since: current()?.since ?? Date.now() });
    } else if (pc.connectionState === "disconnected" || pc.connectionState === "failed") {
      if (current()?.since) update({ phase: "reconnecting" });
      waitForConnection(of);
      // Short gaps close by themselves. Otherwise the caller looks for another way.
      if (of.caller) of.repair = setTimeout(() => void offer(of, true), pc.connectionState === "failed" ? 0 : 3000);
    }
  };

  if (!of.caller) return;
  of.lines.audio = pc.addTransceiver(of.mic!).sender;
  of.lines.video = pc.addTransceiver(of.camera ?? "video").sender;
  await offer(of, false);
}

function waitForConnection(of: Session) {
  of.timer ??= setTimeout(() => {
    if (!isCurrent(of)) return;
    toast.error(t(current()?.since ? "callEndedLost" : "callUnreachable"));
    endCall();
  }, PATIENCE);
}

async function offer(of: Session, iceRestart: boolean) {
  if (session !== of || !of.pc) return;
  await of.pc.setLocalDescription(await of.pc.createOffer({ iceRestart }));
  if (session === of) tell({ description: of.pc.localDescription!.toJSON(), media: current()!.mine });
}

async function receive(of: Session, { description, candidates, media }: Signal) {
  const { pc } = of;
  if (session !== of || !pc) return;
  if (media) update({ theirs: media });
  if (description) {
    await pc.setRemoteDescription(description);
    if (description.type === "offer") {
      if (!of.lines.audio) {
        for (const line of pc.getTransceivers()) {
          const kind = line.receiver.track.kind as "audio" | "video";
          line.direction = "sendrecv";
          of.lines[kind] = line.sender;
          await line.sender.replaceTrack(kind === "audio" ? of.mic : of.camera);
        }
      }
      await pc.setLocalDescription();
      if (session === of) tell({ description: pc.localDescription!.toJSON(), media: current()!.mine });
    }
  }
  for (const candidate of candidates ?? []) await pc.addIceCandidate(candidate);
}

const FAREWELLS: Partial<Record<string, Key>> = {
  busy: "callEndedBusy", "no-answer": "callEndedNoAnswer", declined: "callEndedDeclined", lost: "callEndedLost", elsewhere: "callEndedElsewhere",
};
/** Only the caller has to be told why nobody answered. */
const FOR_CALLER = ["busy", "no-answer", "declined"];

/** The friend picked up. */
function answer(of: Session) {
  if (of.pc) return;
  ring(null);
  update({ phase: "connecting" });
  void connect(of);
}

interface Invitation { callId: string; conversationId: string; kind: CallKind; from: PublicUser }

export function attachCalls(socket: Socket) {
  socket.on("call:incoming", ({ callId, conversationId, kind, from }: Invitation) => {
    if (session?.id === callId) return;
    clear();
    const mine = begin(false, callId, { conversationId, kind, peer: from });
    ring("incoming");
    mine.notice = notifyCall(from, kind);
  });
  socket.on("call:accepted", ({ callId }: { callId: string }) => {
    if (session?.id === callId) answer(session);
  });
  socket.on("call:signal", (signal: Signal) => {
    const mine = session;
    if (mine?.id !== signal.callId) return;
    // One that comes too late, for example after a repair, may not fit any more. The next one will.
    mine.signals = mine.signals.then(() => receive(mine, signal)).catch(() => {});
  });
  socket.on("call:ended", ({ callId, reason }: { callId: string; reason: string }) => {
    const call = current();
    if (!call || session?.id !== callId) return;
    clear();
    const farewell = FAREWELLS[reason];
    if (farewell && !(call.incoming && FOR_CALLER.includes(reason))) toast(t(farewell, { name: call.peer.fullName }));
  });

  // The two browsers may still hear each other while the line to the server was down.
  socket.on("connect", () => {
    const mine = session;
    if (!mine?.id) return;
    // The server invites again if it still rings.
    if (current()?.phase === "incoming") return clear();
    ask<{ answered: boolean }>("call:resume", { callId: mine.id }).then(
      ({ answered }) => {
        if (!isCurrent(mine)) return;
        if (!mine.pc) return answered && mine.caller ? answer(mine) : undefined;
        if (mine.pc.connectionState === "connected") tellMedia();
        else if (mine.caller) void offer(mine, true);
      },
      () => {
        if (!isCurrent(mine)) return;
        clear();
        toast(t("callEndedLost"));
      },
    );
  });
  window.addEventListener("pagehide", endCall);
  return () => {
    window.removeEventListener("pagehide", endCall);
    endCall();
  };
}
