import { MessageCircle, Settings, Users, WifiOff, type LucideIcon } from "lucide-react";
import { lazy, Suspense } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { Mark } from "../components/brand/Logo";
import { Avatar } from "../components/ui/Avatar";
import { cx } from "../lib/cx";
import { localeOf, useLang, useT } from "../i18n";
import { useLeaveDemo, useMe } from "../queries/auth";
import { useConversations } from "../queries/conversations";
import { useFriends } from "../queries/friends";
import { useCall } from "../realtime/call";
import { useRealtime, useUnreadTitle } from "../realtime/useRealtime";
import { useConnection } from "../stores/session";

const CallLayer = lazy(() => import("../components/call/CallLayer"));

export default function AppShell() {
  const t = useT();
  const me = useMe();
  const { pathname } = useLocation();
  const { data: conversations } = useConversations();
  const { data: friends } = useFriends();
  const online = useConnection((state) => state.online);
  const inCall = useCall((state) => state.call !== null);
  useRealtime(me);
  useUnreadTitle(conversations, t("appName"));

  const unread = (conversations ?? []).filter((c) => c.unread > 0 && !c.muted).length;
  const inChat = pathname.startsWith("/c/");

  return (
    <div className="flex h-dvh flex-col overflow-hidden md:flex-row">
      <nav
        aria-label={t("appName")}
        className={cx(
          "z-20 order-last flex shrink-0 border-line bg-surface max-md:pb-safe max-md:border-t md:order-first md:w-19 md:flex-col md:items-center md:border-e md:py-4",
          inChat && "max-md:hidden",
        )}
      >
        <Mark className="mb-5 size-10 max-md:hidden" />
        <Tab to="/" icon={MessageCircle} label={t("chats")} count={unread} active={pathname === "/" || inChat} />
        <Tab to="/friends" icon={Users} label={t("friends")} count={friends?.incoming.length ?? 0} />
        <Tab to="/settings" icon={Settings} label={t("settings")} />
        <NavLink to="/settings" aria-label={t("profile")} title={me.fullName} className="mt-auto rounded-full max-md:hidden">
          <Avatar user={me} size="sm" />
        </NavLink>
      </nav>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Suspense>{inCall && <CallLayer />}</Suspense>
        {me.demoEndsAt && <DemoNotice endsAt={me.demoEndsAt} className={inChat ? "max-md:hidden" : undefined} />}
        {!online && (
          <p role="status" className="flex items-center justify-center gap-2 bg-lamp px-4 py-1.5 text-sm font-medium text-lamp-ink">
            <WifiOff className="size-4" aria-hidden /> {t("reconnecting")}
          </p>
        )}
        <div className="flex min-h-0 flex-1">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

function DemoNotice({ endsAt, className }: { endsAt: string; className?: string }) {
  const t = useT();
  const lang = useLang();
  const leave = useLeaveDemo();
  const when = new Date(endsAt).toLocaleString(localeOf(lang), { weekday: "long", hour: "numeric", minute: "2-digit" });
  return (
    <p className={cx("flex items-center justify-between gap-4 border-b border-line bg-brand-soft px-4 py-1 text-sm md:px-5", className)}>
      <span>{t("demoNotice", { when })}</span>
      <button type="button" disabled={leave.isPending} onClick={() => leave.mutate()} className="min-h-10 shrink-0 font-medium text-lamp-text underline underline-offset-4">
        {t("demoLeave")}
      </button>
    </p>
  );
}

interface TabProps {
  to: string;
  icon: LucideIcon;
  label: string;
  count?: number;
  active?: boolean;
}

function Tab({ to, icon: Icon, label, count = 0, active }: TabProps) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        cx(
          "relative flex flex-1 flex-col items-center gap-1 py-2.5 text-[0.7rem] transition-colors md:mb-1 md:w-full md:flex-none md:py-3",
          (active ?? isActive) ? "font-medium text-ink" : "text-ink-3 hover:text-ink",
        )
      }
    >
      {({ isActive }) => (
        <>
          <span className={cx("relative grid h-8 w-14 place-items-center rounded-full transition-colors", (active ?? isActive) && "bg-brand-soft")}>
            <Icon className="size-5.5" aria-hidden />
            {count > 0 && (
              <span className="absolute -top-1 end-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-lamp px-1 text-[0.7rem] font-semibold text-lamp-ink">
                {count > 99 ? "99+" : count}
              </span>
            )}
          </span>
          {label}
        </>
      )}
    </NavLink>
  );
}
