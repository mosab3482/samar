import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { codeMail } from "./codeMail.js";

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
  const { name, ...content } = codeMail({ code, purpose, lang, site: env.siteUrl });
  const mail = {
    from: { name, address: env.mailFrom },
    to: { name: "", address: to }, // as an object it is one address, whatever it contains
    ...content,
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
