import { useEffect, useRef, useState, type FormEvent, type ReactNode, type Ref } from "react";
import { toast } from "sonner";
import { useT, type Key } from "../../i18n";
import { errorOf, errorText } from "../../lib/api";
import type { PendingCode } from "../../lib/pendingCode";
import { codeIn } from "../../lib/text";
import { duration } from "../../lib/time";
import { useConfirmEmail, useForgotPassword, useResendCode, useResetPassword } from "../../queries/auth";
import { usePrefs } from "../../stores/prefs";
import { Button, Field } from "../ui/controls";

const LINK = "min-h-10 rounded-lg px-1 text-sm font-medium text-lamp-text underline-offset-4 hover:underline";
const RESEND_AFTER = 60_000;
/** Errors that belong to the code itself, shown at its field. */
const CODE_ERRORS = ["CODE_WRONG", "CODE_EXPIRED"];

const isAboutCode = (error: unknown) => CODE_ERRORS.includes(errorOf(error).code ?? "");

export const FormError = ({ error }: { error: unknown }) =>
  error ? <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-3 text-sm text-danger">{errorText(error)}</p> : null;

interface StepProps {
  pending: PendingCode;
  onSent: (pending: PendingCode) => void;
  onBack: () => void;
}

/** The last step of signing up: the code that was sent to the new address. */
export function ConfirmEmail({ pending, onSent, onBack, onTaken }: StepProps & { onTaken: (code: string) => void }) {
  const t = useT();
  const lang = usePrefs((prefs) => prefs.lang);
  const confirm = useConfirmEmail();
  const resend = useResendCode();
  const [code, setCode] = useState("");
  const [incomplete, setIncomplete] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const send = (value: string) =>
    confirm.mutate({ id: pending.id, code: value }, {
      onError: (error) => {
        const { code: reason = "" } = errorOf(error);
        if (reason === "EMAIL_TAKEN" || reason === "USERNAME_TAKEN") onTaken(reason);
        input.current?.focus();
      },
    });
  const type = (value: string) => {
    setCode(value);
    setIncomplete(false);
    confirm.reset();
    if (value.length === 6 && value !== code) send(value);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (code.length === 6) return send(code);
    setIncomplete(true);
    input.current?.focus();
  };
  const again = () =>
    resend.mutate({ id: pending.id, lang }, {
      onSuccess: (id) => {
        onSent({ ...pending, id, sentAt: Date.now() });
        type("");
        input.current?.focus();
      },
    });

  const wrong = isAboutCode(confirm.error) ? errorText(confirm.error) : undefined;
  return (
    <Step title="confirmTitle" body={<Sentence text={t("confirmBody")} to={pending.to} />}>
      <form onSubmit={submit} noValidate className="mt-7 space-y-4">
        <CodeField ref={input} value={code} onChange={type} error={incomplete ? t("invalidCode") : wrong} />
        <FormError error={wrong ? null : confirm.error} />
        <Button type="submit" busy={confirm.isPending} className="h-12 w-full text-[0.95rem]">{t("confirmCode")}</Button>
      </form>
      <Resend key={pending.sentAt} sentAt={pending.sentAt} busy={resend.isPending} sent={resend.isSuccess} error={resend.error} onSend={again} />
      <Back onClick={onBack}>{t("otherEmail")}</Back>
    </Step>
  );
}

/** Asks whose password was forgotten. */
export function ForgotPassword({ initial, onSent, onBack }: Omit<StepProps, "pending"> & { initial: string }) {
  const t = useT();
  const lang = usePrefs((prefs) => prefs.lang);
  const forgot = useForgotPassword();
  const [empty, setEmpty] = useState(false);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const field = event.currentTarget.elements.namedItem("identifier") as HTMLInputElement;
    const to = field.value.trim();
    setEmpty(!to);
    if (!to) return field.focus();
    forgot.mutate({ identifier: to, lang }, { onSuccess: (id) => onSent({ purpose: "reset", id, to, sentAt: Date.now() }) });
  };

  return (
    <Step title="forgotTitle" body={t("forgotBody")}>
      <form onSubmit={submit} noValidate className="mt-7 space-y-4">
        <Field name="identifier" label={t("emailOrUsername")} defaultValue={initial} autoFocus autoComplete="username" autoCapitalize="none" dir="ltr" className="[&_input]:rtl:text-right" error={empty ? t("required") : undefined} />
        <FormError error={forgot.error} />
        <Button type="submit" busy={forgot.isPending} className="h-12 w-full text-[0.95rem]">{t("sendCode")}</Button>
      </form>
      <Back onClick={onBack}>{t("backToSignIn")}</Back>
    </Step>
  );
}

/** Takes the code and the new password together, then signs in. */
export function ResetPassword({ pending, onSent, onBack }: StepProps) {
  const t = useT();
  const lang = usePrefs((prefs) => prefs.lang);
  const reset = useResetPassword();
  const forgot = useForgotPassword();
  const [code, setCode] = useState("");
  const [errors, setErrors] = useState<{ code?: Key; newPassword?: Key }>({});
  const input = useRef<HTMLInputElement>(null);

  const type = (value: string) => {
    setCode(value);
    setErrors({ ...errors, code: undefined });
    reset.reset();
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const field = event.currentTarget.elements.namedItem("newPassword") as HTMLInputElement;
    const tooShort = field.value.length < 8;
    setErrors({ code: code.length < 6 ? "invalidCode" : undefined, newPassword: tooShort ? "invalidPassword" : undefined });
    if (code.length < 6) return input.current?.focus();
    if (tooShort) return field.focus();
    reset.mutateAsync({ id: pending.id, code, newPassword: field.value }).then(
      () => toast.success(t("resetDone")),
      () => input.current?.focus(),
    );
  };
  const again = () =>
    forgot.mutate({ identifier: pending.to, lang }, {
      onSuccess: (id) => {
        onSent({ ...pending, id, sentAt: Date.now() });
        type("");
        input.current?.focus();
      },
    });

  const wrong = isAboutCode(reset.error) ? errorText(reset.error) : undefined;
  return (
    <Step title="resetTitle" body={<Sentence text={t("resetBody")} to={pending.to} />}>
      <form onSubmit={submit} noValidate className="mt-7 space-y-4">
        <CodeField ref={input} value={code} onChange={type} error={errors.code ? t(errors.code) : wrong} />
        {/* Tells password managers whose password this is. */}
        <input type="text" name="username" autoComplete="username" value={pending.to} readOnly hidden />
        <Field name="newPassword" type="password" label={t("newPassword")} hint={t("passwordHint")} autoComplete="new-password" maxLength={72} error={errors.newPassword && t(errors.newPassword)} />
        <FormError error={wrong ? null : reset.error} />
        <Button type="submit" busy={reset.isPending} className="h-12 w-full text-[0.95rem]">{t("resetSubmit")}</Button>
      </form>
      <Resend key={pending.sentAt} sentAt={pending.sentAt} busy={forgot.isPending} sent={forgot.isSuccess} error={forgot.error} onSend={again} />
      <Back onClick={onBack}>{t("backToSignIn")}</Back>
    </Step>
  );
}

const Step = ({ title, body, children }: { title: Key; body: ReactNode; children: ReactNode }) => {
  const t = useT();
  return (
    <>
      <h1 className="text-[1.7rem] leading-tight font-semibold">{t(title)}</h1>
      <p className="mt-2.5 leading-relaxed text-ink-2">{body}</p>
      {children}
    </>
  );
};

/** A sentence around an address, which keeps its own direction and may break anywhere. */
function Sentence({ text, to }: { text: string; to: string }) {
  const [before, after] = text.split("{to}");
  return <>{before}<bdi className="font-medium break-words text-ink">{to}</bdi>{after}</>;
}

function CodeField({ value, onChange, error, ref }: { value: string; onChange: (code: string) => void; error?: string; ref: Ref<HTMLInputElement> }) {
  const t = useT();
  return (
    <Field
      ref={ref}
      name="code"
      label={t("code")}
      hint={t("codeHint")}
      error={error}
      value={value}
      onChange={(event) => onChange(codeIn(event.target.value))}
      inputMode="numeric"
      autoComplete="one-time-code"
      autoFocus
      dir="ltr"
      className="[&_input]:h-14 [&_input]:ps-[calc(0.875rem+0.35em)] [&_input]:text-center [&_input]:text-2xl [&_input]:tracking-[0.35em] [&_input]:tabular-nums"
    />
  );
}

interface ResendProps {
  sentAt: number;
  busy: boolean;
  sent: boolean;
  error: unknown;
  onSend: () => void;
}

function Resend({ sentAt, busy, sent, error, onSend }: ResendProps) {
  const t = useT();
  const [now, setNow] = useState(() => Date.now());
  const left = Math.ceil((sentAt + RESEND_AFTER - now) / 1000);
  const waiting = left > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting]);

  return (
    <div className="mt-5 space-y-2 text-center text-sm">
      <p role="status" className="text-ink-2 empty:hidden">{sent ? t("codeResent") : null}</p>
      <FormError error={error} />
      {waiting ? (
        <p className="flex min-h-10 items-center justify-center text-ink-3 tabular-nums">{t("codeResendIn", { time: duration(left) })}</p>
      ) : (
        <button type="button" disabled={busy} onClick={onSend} className={`${LINK} disabled:opacity-60`}>{t("codeResend")}</button>
      )}
    </div>
  );
}

const Back = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <p className="mt-1 text-center">
    <button type="button" onClick={onClick} className={LINK}>{children}</button>
  </p>
);
