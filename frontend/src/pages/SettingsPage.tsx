import { LogOut, Trash2 } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Avatar } from "../components/ui/Avatar";
import { Button, Choice, Field, TextArea, Toggle } from "../components/ui/controls";
import { PicturePicker } from "../components/ui/PicturePicker";
import { useT, type Key } from "../i18n";
import { errorText } from "../lib/api";
import { useBlocked, useChangePassword, useLogout, useMe, useSetAvatar, useSignOutOthers, useUpdateProfile } from "../queries/auth";
import { useBlock } from "../queries/friends";
import { PalettePicker } from "../components/wallpaper/PalettePicker";
import { WallpaperPicker } from "../components/wallpaper/WallpaperPicker";
import { usePrefs, type Lang, type TextSize, type Theme } from "../stores/prefs";
import { Cut } from "../components/ui/Cut";

const fail = (error: unknown) => toast.error(errorText(error));

export default function SettingsPage() {
  const t = useT();
  return (
    <main className="relative min-w-0 flex-1 overflow-y-auto bg-surface">
      <div className="mx-auto w-full max-w-4xl px-5 py-6 md:px-10 md:py-9">
        <h1 className="text-2xl font-semibold">{t("settings")}</h1>
        <Section title="profile"><Profile /></Section>
        <Section title="appearance"><Appearance /></Section>
        <Section title="notifications"><Notifications /></Section>
        <Section title="privacy"><Privacy /></Section>
        <Section title="account"><Account /></Section>
      </div>
    </main>
  );
}

function Section({ title, children }: { title: Key; children: ReactNode }) {
  const t = useT();
  return (
    <section aria-label={t(title)} className="grid gap-x-10 gap-y-3 border-b border-line py-8 last:border-0 md:grid-cols-[11rem_minmax(0,1fr)]">
      <h2 className="font-semibold">{t(title)}</h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function Profile() {
  const t = useT();
  const me = useMe();
  const profile = useUpdateProfile();
  const avatar = useSetAvatar();
  const [fullName, setFullName] = useState(me.fullName);
  const [username, setUsername] = useState(me.username);
  const [bio, setBio] = useState(me.bio);
  const renamed = username !== me.username;
  const wrongName = renamed && !/^[a-z0-9_]{3,20}$/.test(username);
  const changed = fullName.trim() !== me.fullName || bio.trim() !== me.bio || renamed;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    profile.mutate({ fullName: fullName.trim(), bio: bio.trim(), ...(renamed && { username }) }, { onSuccess: () => toast.success(t("saved")), onError: fail });
  };
  return (
    <>
      <div className="mb-6 flex items-center gap-5">
        <PicturePicker label={t("changePicture")} busy={avatar.isPending} onPick={(picture) => avatar.mutate(picture, { onError: fail })}>
          <Avatar user={me} size="lg" />
        </PicturePicker>
        <div className="min-w-0">
          <p className="truncate font-medium ltr-isolate">@{me.username}</p>
          {!me.demoEndsAt && <p className="truncate text-sm text-ink-3 ltr-isolate">{me.email}</p>}
          {me.avatar && <Button variant="quiet" icon={Trash2} className="-ms-3 mt-1 min-h-9 px-3" onClick={() => avatar.mutate(null, { onError: fail })}>{t("removePicture")}</Button>}
        </div>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t("fullName")} value={fullName} onChange={(event) => setFullName(event.target.value)} minLength={2} maxLength={40} required dir="auto" />
        <Field label={t("username")} hint={t("usernameHint")} error={wrongName ? t("invalidUsername") : undefined} value={username} onChange={(event) => setUsername(event.target.value.trim().toLowerCase())} maxLength={20} required disabled={Boolean(me.demoEndsAt)} autoComplete="off" autoCapitalize="none" spellCheck={false} dir="ltr" className="[&_input]:disabled:opacity-60 rtl:[&_input]:text-right" />
        <TextArea label={t("bio")} value={bio} onChange={(event) => setBio(event.target.value)} maxLength={140} placeholder={t("bioPlaceholder")} dir="auto" />
        <Button type="submit" busy={profile.isPending} disabled={!changed || wrongName || fullName.trim().length < 2}>{t("save")}</Button>
      </form>
    </>
  );
}

function Appearance() {
  const t = useT();
  const { theme, lang, textSize, set } = usePrefs();
  return (
    <div className="space-y-8">
      <Choice<Theme> label={t("theme")} value={theme} onChange={(value) => set({ theme: value })} options={[{ value: "system", label: t("themeSystem") }, { value: "light", label: t("themeLight") }, { value: "dark", label: t("themeDark") }]} />
      <PalettePicker />
      <div>
        <h3 className="mb-3 text-[0.95rem]">{t("wallpaper")}</h3>
        <WallpaperPicker />
      </div>
      <Choice<Lang> label={t("language")} value={lang} onChange={(value) => set({ lang: value })} options={[{ value: "ar", label: "العربية" }, { value: "en", label: "English" }]} />
      <Choice<TextSize> label={t("textSize")} value={textSize} onChange={(value) => set({ textSize: value })} options={[{ value: "small", label: t("textSmall") }, { value: "normal", label: t("textNormal") }, { value: "large", label: t("textLarge") }]} />
    </div>
  );
}

function Notifications() {
  const t = useT();
  const { sound, notifications, enterSends, set } = usePrefs();
  const supported = "Notification" in window;
  const [denied, setDenied] = useState(supported && Notification.permission === "denied");
  const toggle = async (on: boolean) => {
    if (!on) return set({ notifications: false });
    const permission = await Notification.requestPermission();
    setDenied(permission === "denied");
    set({ notifications: permission === "granted" });
  };
  return (
    <div className="md:-mt-3 divide-y divide-line">
      <Toggle label={t("sound")} checked={sound} onChange={(on) => set({ sound: on })} />
      {supported && <Toggle label={t("desktopNotifications")} hint={t(denied ? "notificationsDenied" : "desktopNotificationsHint")} checked={notifications && !denied} disabled={denied} onChange={toggle} />}
      <Toggle label={t("enterSends")} hint={t("enterSendsHint")} checked={enterSends} onChange={(on) => set({ enterSends: on })} />
    </div>
  );
}

function Privacy() {
  const t = useT();
  const me = useMe();
  const { mutate, isPending } = useUpdateProfile();
  const { data: blocked } = useBlocked();
  const { mutate: block } = useBlock();
  const change = (privacy: Partial<typeof me.privacy>) => mutate({ privacy }, { onError: fail });
  return (
    <div className="md:-mt-3">
      <div className="divide-y divide-line">
        <Toggle label={t("showPresence")} hint={t("showPresenceHint")} checked={me.privacy.presence} disabled={isPending} onChange={(presence) => change({ presence })} />
        <Toggle label={t("showRead")} hint={t("showReadHint")} checked={me.privacy.readReceipts} disabled={isPending} onChange={(readReceipts) => change({ readReceipts })} />
        <Toggle label={t("findable")} hint={t("findableHint")} checked={me.privacy.findable} disabled={isPending} onChange={(findable) => change({ findable })} />
      </div>
      <h3 className="mt-4 text-[0.95rem]">{t("blockedPeople")}</h3>
      {!blocked?.length ? <p className="mt-1 text-sm text-ink-3">{t("nobodyBlocked")}</p> : (
        <ul className="mt-1">
          {blocked.map((user) => (
            <li key={user.id} className="flex items-center gap-3 py-2">
              <Avatar user={user} size="sm" />
              <span className="min-w-0 flex-1"><Cut>{user.fullName}</Cut></span>
              <Button variant="soft" onClick={() => block({ userId: user.id, on: false }, { onError: fail })}>{t("unblock")}</Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Account() {
  const t = useT();
  const { demoEndsAt } = useMe();
  const password = useChangePassword();
  const others = useSignOutOthers();
  const logout = useLogout();
  const [tooShort, setTooShort] = useState(false);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const { currentPassword, newPassword } = Object.fromEntries(new FormData(form)) as Record<string, string>;
    setTooShort(newPassword.length < 8);
    if (newPassword.length < 8) return;
    password.mutate({ currentPassword, newPassword }, {
      onSuccess: () => { form.reset(); toast.success(t("passwordChanged")); },
      onError: fail,
    });
  };
  return (
    <>
      {demoEndsAt ? <p className="leading-relaxed text-ink-2">{t("demoAccount")}</p> : <form onSubmit={submit} className="space-y-4">
        <Field name="currentPassword" type="password" label={t("currentPassword")} autoComplete="current-password" required />
        <Field name="newPassword" type="password" label={t("newPassword")} hint={t("passwordHint")} error={tooShort ? t("invalidPassword") : undefined} autoComplete="new-password" maxLength={72} required />
        <Button type="submit" busy={password.isPending}>{t("changePassword")}</Button>
      </form>}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-3">{t("signOutAllHint")}</p>
        <Button variant="soft" busy={others.isPending} onClick={() => others.mutate(undefined, { onSuccess: () => toast.success(t("signedOutAll")), onError: fail })}>{t("signOutAll")}</Button>
      </div>
      <Button variant="quiet" icon={LogOut} busy={logout.isPending} className="mt-5 -ms-4 text-danger! hover:bg-danger-soft" onClick={() => logout.mutate(undefined, { onError: fail })}>{t("signOut")}</Button>
    </>
  );
}
