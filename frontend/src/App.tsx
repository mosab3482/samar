import { Direction } from "radix-ui";
import { lazy, Suspense, useEffect } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router";
import { Toaster } from "sonner";
import { Button, Empty, Spinner } from "./components/ui/controls";
import { useT } from "./i18n";
import { rememberSession, useSession, wasSignedIn } from "./queries/auth";
import { usePrefs } from "./stores/prefs";

const WelcomePage = lazy(() => import("./pages/WelcomePage"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const AppShell = lazy(() => import("./pages/AppShell"));
const ChatsPage = lazy(() => import("./pages/ChatsPage"));
const FriendsPage = lazy(() => import("./pages/FriendsPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));

export default function App() {
  const { lang, theme } = usePrefs();
  const dir = lang === "ar" ? "rtl" : "ltr";
  return (
    <Direction.Provider dir={dir}>
      <Suspense fallback={<Spinner className="h-dvh" />}>
        <Pages />
      </Suspense>
      <Toaster
        dir={dir}
        theme={theme}
        position="top-center"
        toastOptions={{ style: { fontFamily: "inherit", background: "var(--raised)", color: "var(--ink)", borderColor: "var(--line)", borderRadius: "1rem" }, actionButtonStyle: { height: "2rem", paddingInline: "0.75rem", borderRadius: "0.6rem", background: "var(--brand-soft)", color: "var(--ink)", fontWeight: 600 } }}
      />
    </Direction.Provider>
  );
}

function Pages() {
  const t = useT();
  const { data: me, isPending, isError, refetch, isFetching } = useSession();
  const location = useLocation();

  useEffect(() => {
    if (me !== undefined) rememberSession(me !== null);
  }, [me]);

  // The introduction and the sign-in form need no server, so a first visit never waits for one that is still
  // waking up. They share one branch with "signed out": otherwise the answer would lose what was typed so far.
  const isPublic = location.pathname === "/" || location.pathname === "/auth";
  const signedOut = me === null || (me === undefined && isPublic && !wasSignedIn());
  if (signedOut) {
    return (
      <Routes>
        <Route index element={<WelcomePage />} />
        {/* A new visit starts afresh, for example with the sign-up form already chosen. */}
        <Route path="/auth" element={<AuthPage key={location.key} />} />
        {/* Remembers where the visitor was going, such as an invite link. */}
        <Route path="*" element={<Navigate to="/auth" replace state={{ from: location.pathname + location.search }} />} />
      </Routes>
    );
  }
  if (isPending) return <Spinner className="h-dvh" />;
  if (isError || !me) {
    return (
      <div className="grid h-dvh place-items-center">
        <Empty title={t("offlineTitle")} body={t("offlineBody")}>
          <Button onClick={() => refetch()} busy={isFetching}>{t("retry")}</Button>
        </Empty>
      </div>
    );
  }
  const from = (location.state as { from?: string } | null)?.from;
  return (
    <Routes>
      <Route path="/auth" element={<Navigate to={from ?? "/"} replace />} />
      <Route element={<AppShell />}>
        <Route index element={<ChatsPage />} />
        <Route path="/c/:conversationId" element={<ChatsPage />} />
        <Route path="/friends" element={<FriendsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route
          path="*"
          element={
            <div className="grid flex-1 place-items-center">
              <Empty title={t("notFoundTitle")}>
                <Link to="/" className="font-medium text-lamp-text underline underline-offset-4">{t("goHome")}</Link>
              </Empty>
            </div>
          }
        />
      </Route>
    </Routes>
  );
}
