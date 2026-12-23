import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { CODE_MINUTES } from "./emailCodes.js";

// Nothing in these mails comes from the person who asked. Anyone can type someone else's address,
// so a name or a link repeated here would let strangers send their own words from ours.
const TEXT = {
  ar: {
    dir: "rtl",
    subject: (code) => `رمزك في سمر: ${code}`,
    signup: ["اكتب هذا الرمز في سمر لتأكيد بريدك:", "إن لم تطلبه فتجاهل هذه الرسالة، ولن يُنشأ أي حساب."],
    reset: ["اكتب هذا الرمز في سمر لتختار كلمة مرور جديدة:", "إن لم تطلبه فتجاهل هذه الرسالة، وتبقى كلمة مرورك كما هي."],
    limits: `يصلح الرمز ${CODE_MINUTES} دقائق ولمرة واحدة. لا تعطه لأحد.`,
  },
  en: {
    dir: "ltr",
    subject: (code) => `Your Samar code: ${code}`,
    signup: ["Enter this code in Samar to confirm your email:", "If you didn't ask for it, ignore this message and no account will be made."],
    reset: ["Enter this code in Samar to choose a new password:", "If you didn't ask for it, ignore this message and your password stays the same."],
    limits: `The code works once, for ${CODE_MINUTES} minutes. Don't give it to anyone.`,
  },
};

let transport;
let openedFor;
function mailer() {
  if (openedFor !== env.smtpUrl) {
    transport = nodemailer.createTransport({
      url: env.smtpUrl,
      requireTLS: env.isProduction,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    openedFor = env.smtpUrl;
  }
  return transport;
}

export async function mailCode({ to, code, purpose, lang }) {
  const { dir, subject, limits, [purpose]: [intro, ignore] } = TEXT[lang];
  const mail = {
    from: env.mailFrom,
    to: { name: "", address: to }, // as an object it is one address, whatever it contains
    subject: subject(code),
    text: [intro, code, limits, ignore].join("\n\n"),
    html: `<!doctype html>
<html lang="${lang}" dir="${dir}">
<body style="margin:0;padding:32px 16px;background:#eef3f8;font-family:'Segoe UI',Tahoma,Arial,sans-serif;color:#13233a">
<div dir="${dir}" style="max-width:420px;margin:0 auto;padding:28px;background:#ffffff;border-radius:16px;font-size:16px;line-height:1.7">
<p style="margin:0 0 20px;font-size:20px;font-weight:600">${lang === "ar" ? "سمر" : "Samar"}</p>
<p style="margin:0">${intro}</p>
<p dir="ltr" style="margin:20px 0;padding:16px 16px 16px 24px;background:#0b1524;color:#e8b264;border-radius:12px;text-align:center;font-size:32px;font-weight:600;letter-spacing:8px">${code}</p>
<p style="margin:0 0 12px">${limits}</p>
<p style="margin:0;font-size:14px;color:#52647a">${ignore}</p>
</div>
</body>
</html>`,
  };
  try {
    await mailer().sendMail(mail);
  } catch (error) {
    // Mail servers repeat the address in their answers, and it does not belong in the log.
    throw new Error(error.message.replaceAll(to, "(address)"));
  }
}

/** Says in the log whether mail works, because a wrong key would otherwise show only when someone signs up. */
export async function reportMail() {
  if (!env.mailOn) {
    if (env.smtpUrl || env.mailFrom) console.warn("Mail is off. It needs both SMTP_URL and MAIL_FROM.");
    return;
  }
  try {
    await mailer().verify();
    console.log("Mail is ready");
  } catch (error) {
    console.error(`Mail does not work: ${error.message}`);
  }
}
