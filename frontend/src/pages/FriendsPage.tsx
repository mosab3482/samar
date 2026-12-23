import { Check, Copy, Link as LinkIcon, LoaderCircle, MessageCircle, RefreshCw, Search, Share2, X } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { ShareFriendDialog } from "../components/chat/SendToDialog";
import { PersonActions } from "../components/friends/PersonActions";
import { Avatar } from "../components/ui/Avatar";
import { Button, Empty, Field, IconButton, Spinner } from "../components/ui/controls";
import { Confirm } from "../components/ui/overlays";
import { useT } from "../i18n";
import { errorText } from "../lib/api";
import { copyText, shareLink } from "../lib/media";
import { personQuery, type PersonQuery } from "../lib/text";
import { lastSeenText } from "../lib/time";
import { useMe, useRenewCode } from "../queries/auth";
import { useConversations } from "../queries/conversations";
import { useAcceptRequest, useDropRequest, useFindPerson, useFriends } from "../queries/friends";
import { usePrefs } from "../stores/prefs";
import type { PublicUser } from "../types";
import { Cut } from "../components/ui/Cut";

const fail = (error: unknown) => toast.error(errorText(error));

export default function FriendsPage() {
  const t = useT();
  const { data, isPending } = useFriends();
  return (
    <main className="relative min-w-0 flex-1 overflow-y-auto bg-surface">
      <div className="mx-auto grid w-full max-w-5xl gap-x-14 gap-y-8 px-5 py-6 md:px-10 md:py-9 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <h1 className="text-2xl font-semibold lg:col-span-2">{t("friends")}</h1>
        <div className="space-y-8">
          <AddFriend />
          <MyCard />
        </div>
        {isPending || !data ? <Spinner className="py-16" /> : (
          <div className="space-y-8">
            <Requests incoming={data.incoming} outgoing={data.outgoing} />
            <FriendList />
          </div>
        )}
      </div>
    </main>
  );
}

function AddFriend() {
  const t = useT();
  const [params] = useSearchParams();
  // An invite link fills the name in and shows whose it is. Sending the request stays a choice.
  const [text, setText] = useState(() => (params.has("add") ? `@${params.get("add")}` : (params.get("code") ?? "")));
  const [wanted, setWanted] = useState<PersonQuery | null>(() => personQuery(text));
  const { data, error, isFetching } = useFindPerson(wanted);
  const typed = personQuery(text);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setWanted(typed);
  };
  return (
    <section aria-label={t("findFriend")}>
      <form onSubmit={submit} className="relative">
        <Field
          label={t("findFriend")}
          hint={t("findFriendHint")}
          error={error ? errorText(error) : undefined}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setWanted(null);
          }}
          maxLength={200}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          dir="ltr"
          className="[&_input]:pe-14 rtl:[&_input]:ps-14 rtl:[&_input]:pe-3.5 [&_input]:text-start"
        />
        <button type="submit" disabled={!typed || isFetching} aria-label={t("search")} title={t("search")} className="absolute end-1 top-8 grid size-10 place-items-center rounded-lg bg-brand text-brand-ink transition-colors hover:bg-brand-strong disabled:opacity-45">
          {isFetching ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Search className="size-5" aria-hidden />}
        </button>
      </form>
      <div aria-live="polite">
        {data && wanted && (
          <div className="animate-pop mt-3 flex items-center gap-3 rounded-2xl bg-canvas p-3">
            <Avatar user={data.user} />
            <span className="min-w-0 flex-1">
              <Cut className="font-medium">{data.user.fullName}</Cut>
              <span className="block w-fit max-w-full truncate text-[0.83rem] text-ink-3 ltr-isolate">@{data.user.username}</span>
              {data.user.bio && <Cut className="text-[0.83rem] text-ink-2">{data.user.bio}</Cut>}
            </span>
            {data.relation === "blocked" ? <span className="text-sm text-ink-3">{t("blockedByMe")}</span> : <PersonActions user={data.user} person={wanted} />}
          </div>
        )}
      </div>
    </section>
  );
}

function MyCard() {
  const t = useT();
  const me = useMe();
  const { mutate: renew } = useRenewCode();
  const [asking, setAsking] = useState(false);
  const copy = async (text: string) => {
    if (await copyText(text)) toast.success(t("copied"));
  };
  const link = `${window.location.origin}/friends?${me.privacy.findable ? `add=${me.username}` : `code=${me.connectCode}`}`;
  const invite = async () => {
    if (!(await shareLink(t("inviteText"), link))) await copy(link);
  };
  return (
    <section
      aria-label={t("myCard")}
      className="rounded-3xl bg-mine p-5 text-mine-ink dark:bg-raised dark:text-ink [&_button]:bg-mine-well [&_button]:text-inherit [&_button:hover]:brightness-115 dark:[&_button]:bg-brand-soft"
    >
      <h2 className="text-sm text-mine-dim dark:text-ink-2">{t("myCard")}</h2>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-[1.7rem] leading-tight font-semibold ltr-isolate">@{me.username}</p>
        <IconButton icon={Copy} label={t("copyUsername")} onClick={() => copy(`@${me.username}`)} />
      </div>
      <p className="mt-2 text-[0.83rem] leading-relaxed text-mine-dim dark:text-ink-2">{t("myCardHint")}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button icon={Share2} onClick={invite}>{t("shareInvite")}</Button>
        <Button icon={LinkIcon} onClick={() => copy(link)}>{t("copyInvite")}</Button>
      </div>
      <div className="mt-5 flex items-center gap-2 border-t border-current/20 pt-3">
        <p className="min-w-0 flex-1">
          <span className="block text-xs text-mine-dim dark:text-ink-2">{t("connectId")}</span>
          <span className="block w-fit text-lg font-medium tracking-[0.14em] tabular-nums ltr-isolate">{me.connectCode}</span>
        </p>
        <IconButton icon={Copy} label={`${t("copy")}: ${t("connectId")}`} onClick={() => copy(me.connectCode)} />
        <IconButton icon={RefreshCw} label={t("renewCode")} onClick={() => setAsking(true)} />
      </div>
      <Confirm open={asking} onClose={() => setAsking(false)} title={t("renewTitle")} body={t("renewBody")} actions={[{ label: t("renewCode"), danger: false, onSelect: () => renew(undefined, { onError: fail }) }]} />
    </section>
  );
}

function Person({ user, online, detail, children }: { user: PublicUser; online?: boolean; detail: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <Avatar user={user} online={online} />
      <span className="min-w-0 flex-1">
        <Cut className="font-medium">{user.fullName}</Cut>
        <Cut className="text-[0.83rem] text-ink-3">{detail}</Cut>
      </span>
      {children}
    </li>
  );
}

type RequestLists = Pick<NonNullable<ReturnType<typeof useFriends>["data"]>, "incoming" | "outgoing">;

function Requests({ incoming, outgoing }: RequestLists) {
  const t = useT();
  const { mutate: accept, isPending } = useAcceptRequest();
  const { mutate: drop } = useDropRequest();
  if (!incoming.length && !outgoing.length) return null;
  return (
    <div className="space-y-6">
      {incoming.length > 0 && (
        <section>
          <h2 className="text-sm font-medium text-ink-2">{t("incoming")}</h2>
          <ul>
            {incoming.map(({ id, user }) => (
              <Person key={id} user={user} detail={`@${user.username}`}>
                <Button icon={Check} disabled={isPending} onClick={() => accept(id, { onSuccess: () => toast.success(t("nowFriends")), onError: fail })}>{t("accept")}</Button>
                <IconButton icon={X} label={`${t("decline")}: ${user.fullName}`} onClick={() => drop(id, { onError: fail })} />
              </Person>
            ))}
          </ul>
        </section>
      )}
      {outgoing.length > 0 && (
        <section>
          <h2 className="text-sm font-medium text-ink-2">{t("outgoing")}</h2>
          <ul>
            {outgoing.map(({ id, user }) => (
              <Person key={id} user={user} detail={`@${user.username}`}>
                <Button variant="quiet" onClick={() => drop(id, { onError: fail })}>{t("withdraw")}</Button>
              </Person>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function FriendList() {
  const t = useT();
  const navigate = useNavigate();
  const lang = usePrefs((state) => state.lang);
  const { data } = useFriends();
  const { data: conversations } = useConversations();
  const [sharing, setSharing] = useState<PublicUser | null>(null);
  const friends = (data?.friends ?? []).toSorted((a, b) => Number(b.online) - Number(a.online) || a.fullName.localeCompare(b.fullName, lang));
  if (!friends.length) return <Empty title={t("noFriendsTitle")} body={t("noFriendsBody")} />;
  return (
    <section>
      <h2 className="text-sm font-medium text-ink-2">{t("friends")} <span className="font-normal text-ink-3">{friends.length}</span></h2>
      <ul>
        {friends.map((friend) => {
          const chat = conversations?.find((c) => c.peer?.id === friend.id);
          const detail = friend.online ? t("online") : friend.lastSeenAt ? lastSeenText(friend.lastSeenAt, lang) : `@${friend.username}`;
          return (
            <Person key={friend.id} user={friend} online={friend.online} detail={detail}>
              {chat && <IconButton icon={MessageCircle} label={`${t("message")}: ${friend.fullName}`} onClick={() => navigate(`/c/${chat.id}`)} />}
              <IconButton icon={Share2} label={`${t("shareFriend")}: ${friend.fullName}`} onClick={() => setSharing(friend)} />
            </Person>
          );
        })}
      </ul>
      <ShareFriendDialog person={sharing} onClose={() => setSharing(null)} />
    </section>
  );
}
