import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { ConfirmEmail, ForgotPassword, FormError, ResetPassword } from "../components/auth/EmailCode";
import { Wordmark } from "../components/brand/Logo";
import { Rooftops } from "../components/brand/Rooftops";
import { cx } from "../lib/cx";
import { Button, Field } from "../components/ui/controls";
import { useT, type Key } from "../i18n";
import { errorOf } from "../lib/api";
import { keepPending, pendingCode, type PendingCode } from "../lib/pendingCode";
import { useLogin, useOptions, useRegister } from "../queries/auth";
import { usePrefs } from "../stores/prefs";

type Mode = "signIn" | "signUp";
type Errors = Partial<Record<string, Key>>;

const CHECKS: Record<string, [RegExp, Key]> = {
  fullName: [/^.{2,40}$/u, "invalidName"],
  username: [/^[a-z0-9_]{3,20}$/, "invalidUsername"],
  email: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "invalidEmail"],
  newPassword: [/^.{8,72}$/su, "invalidPassword"],
  identifier: [/./, "required"],
  password: [/./, "required"],
};

const FIELD_OF_CODE: Record<string, [string, Key]> = {
  EMAIL_TAKEN: ["email", "error.EMAIL_TAKEN"],
  USERNAME_TAKEN: ["username", "error.USERNAME_TAKEN"],
};

export default function AuthPage() {
  const t = useT();
  const { lang, set } = usePrefs();
  const { state } = useLocation();
  const [pending, setPending] = useState(() => pendingCode());
  const [mode, setMode] = useState<Mode>(
    pending?.purpose === "signup" ? "signUp" : ((state as { mode?: Mode } | null)?.mode ?? "signIn"),
  );
  /** What was typed as the name when "forgot password" was chosen. */
  const [forgotten, setForgotten] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const formRef = useRef<HTMLFormElement>(null);
  const { data: options } = useOptions();
  const login = useLogin();
  const register = useRegister();
  const action = mode === "signIn" ? login : register;
  const serverError = action.error && !FIELD_OF_CODE[errorOf(action.error).code ?? ""] ? action.error : null;

  const showsForm = !pending && forgotten === null;
  const formWasHidden = useRef(!showsForm);
  useEffect(() => {
    // Coming back from a step, go to the field that needs another answer.
    if (showsForm && formWasHidden.current) {
      formRef.current?.querySelector<HTMLInputElement>("[aria-invalid=true], [name=email], [name=identifier]")?.focus();
    }
    formWasHidden.current = !showsForm;
  }, [showsForm]);

  const wait = (next: PendingCode | null) => {
    keepPending(next);
    setPending(next);
  };
  const showTaken = (code = "") => {
    const [field, message] = FIELD_OF_CODE[code] ?? [];
    if (field && message) setErrors({ [field]: message });
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, String(value)]));
    for (const key of ["fullName", "username", "email", "identifier"]) if (key in values) values[key] = values[key].trim();
    if (values.username) values.username = values.username.toLowerCase();

    const found: Errors = {};
    for (const [key, value] of Object.entries(values)) {
      const [pattern, message] = CHECKS[key];
      if (!pattern.test(value)) found[key] = value ? message : "required";
    }
    setErrors(found);
    const firstBad = Object.keys(found)[0];
    if (firstBad) return (form.elements.namedItem(firstBad) as HTMLInputElement).focus();

    if (mode === "signIn") return login.mutate({ identifier: values.identifier, password: values.password });
    register.mutate(
      { fullName: values.fullName, username: values.username, email: values.email, password: values.newPassword, lang },
      {
        onSuccess: ({ verify }) => verify && wait({ purpose: "signup", id: verify.id, to: values.email, sentAt: Date.now() }),
        onError: (error) => showTaken(errorOf(error).code),
      },
    );
  };

  const note = (name: string) => (errors[name] ? t(errors[name]) : undefined);
  const switchMode = () => {
    setMode(mode === "signIn" ? "signUp" : "signIn");
    setErrors({});
    login.reset();
    register.reset();
  };

  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] bg-surface lg:grid-cols-[1.15fr_1fr] lg:grid-rows-1">
      <Scene />
      <main className="flex flex-col px-6 pt-5 pb-8 sm:px-10">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => set({ lang: lang === "ar" ? "en" : "ar" })}
            lang={lang === "ar" ? "en" : "ar"}
            className="min-h-10 rounded-xl px-3 text-sm font-medium text-ink-2 hover:bg-brand-soft hover:text-ink"
          >
            {lang === "ar" ? "English" : "العربية"}
          </button>
        </div>
        <div hidden={showsForm} className="mx-auto my-auto w-full max-w-sm py-6">
          {pending?.purpose === "signup" ? (
            <ConfirmEmail pending={pending} onSent={wait} onBack={() => wait(null)} onTaken={(code) => { wait(null); showTaken(code); }} />
          ) : pending ? (
            <ResetPassword pending={pending} onSent={wait} onBack={() => { wait(null); setForgotten(null); }} />
          ) : forgotten !== null && (
            <ForgotPassword initial={forgotten} onSent={wait} onBack={() => setForgotten(null)} />
          )}
        </div>
        {/* Stays in the page during the steps above, so going back finds everything as it was typed. */}
        <div hidden={!showsForm} className="mx-auto my-auto w-full max-w-sm py-6">
          <h1 className="text-[1.7rem] leading-tight font-semibold">{t(mode === "signIn" ? "signInTitle" : "signUpTitle")}</h1>
          <form ref={formRef} key={mode} onSubmit={submit} noValidate className="mt-7 space-y-4">
            {mode === "signIn" ? (
              <>
                <Field name="identifier" label={t("emailOrUsername")} autoComplete="username" autoCapitalize="none" dir="ltr" className="[&_input]:rtl:text-right" error={note("identifier")} />
                <Field name="password" type="password" label={t("password")} autoComplete="current-password" error={note("password")} />
                {options?.mail && (
                  <button type="button" onClick={() => setForgotten(String(new FormData(formRef.current!).get("identifier")).trim())} className="-mt-2 block min-h-10 rounded-lg px-1 text-sm font-medium text-lamp-text underline-offset-4 hover:underline">
                    {t("forgotPassword")}
                  </button>
                )}
              </>
            ) : (
              <>
                <Field name="fullName" label={t("fullName")} autoComplete="name" maxLength={40} error={note("fullName")} />
                <Field name="username" label={t("username")} hint={t("usernameHint")} autoComplete="username" autoCapitalize="none" dir="ltr" className="[&_input]:rtl:text-right" maxLength={20} error={note("username")} />
                <Field name="email" type="email" label={t("email")} autoComplete="email" dir="ltr" className="[&_input]:rtl:text-right" error={note("email")} />
                <Field name="newPassword" type="password" label={t("password")} hint={t("passwordHint")} autoComplete="new-password" error={note("newPassword")} />
              </>
            )}
            <FormError error={serverError} />
            <Button type="submit" busy={action.isPending} className="h-12 w-full text-[0.95rem]">
              {t(mode)}
            </Button>
          </form>
          <p className="mt-6 text-center text-sm text-ink-2">
            {t(mode === "signIn" ? "noAccount" : "haveAccount")}{" "}
            <button type="button" onClick={switchMode} className="min-h-10 rounded-lg px-1 font-medium text-lamp-text underline-offset-4 hover:underline">
              {t(mode === "signIn" ? "signUp" : "signIn")}
            </button>
          </p>
        </div>
      </main>
    </div>
  );
}

function Scene() {
  const t = useT();
  return (
    <section
      aria-label={t("sceneAlt")}
      className="relative flex min-h-60 flex-col overflow-hidden bg-[#0b1524] text-[#f5f9fd] lg:min-h-dvh"
    >
      <Rooftops className="absolute inset-x-0 bottom-0 h-36 w-full sm:h-44 lg:h-[46%]" />
      <div className="relative px-6 pt-6 lg:px-12 lg:pt-11">
        <Link to="/" className="inline-block rounded-xl"><Wordmark onNight /></Link>
        <p className="mt-3 max-w-[15ch] text-lg leading-snug text-[#c5d3e3] text-balance max-lg:max-w-none lg:mt-10 lg:font-display lg:text-[3.6rem] lg:leading-[1.2] lg:text-[#f5f9fd]">
          {t("tagline")}
        </p>
      </div>
      <div aria-hidden className="relative mt-9 hidden max-w-md flex-col gap-2 px-12 text-[0.95rem] lg:flex">
        <Line delay={500}>{t("sceneLine1")}</Line>
        <Line delay={1300} mine>{t("sceneLine2")}</Line>
        <Line delay={2000}>{t("sceneLine3")}</Line>
      </div>
    </section>
  );
}

function Line({ children, mine, delay }: { children: ReactNode; mine?: boolean; delay: number }) {
  return (
    <p
      style={{ animation: "pop-in 260ms ease-out backwards", animationDelay: `${delay}ms` }}
      className={cx(
        "w-fit rounded-2xl px-4 py-2.5",
        mine ? "self-end rounded-ee-md bg-[#e8b264] text-[#20160a]" : "rounded-es-md bg-[#1a2d48]",
      )}
    >
      {children}
    </p>
  );
}
