const list = (value) => (value ?? "").split(",").map((item) => item.trim()).filter(Boolean);

/** Settings are read when used, so tests can change them before starting the app. */
export const env = {
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
  get allowedOrigins() {
    return list(process.env.CLIENT_ORIGIN).map((origin) => origin.replace(/\/$/, ""));
  },
  /** Where people open the app. Mails take their pictures from here. */
  get siteUrl() {
    return this.allowedOrigins[0];
  },
  get jwtSecret() {
    return process.env.JWT_SECRET;
  },
  get presenceGraceMs() {
    return Number(process.env.PRESENCE_GRACE_MS ?? 5000);
  },
  /** Lets visitors try the app in a private copy of the sample conversations. */
  get demoMode() {
    return process.env.DEMO_MODE === "true";
  },
  get demoPaceMs() {
    return Number(process.env.DEMO_PACE_MS ?? 900);
  },
  /** How long a call rings before it counts as missed. */
  get ringMs() {
    return Number(process.env.RING_MS ?? 40_000);
  },
  /** How long someone in a call may be disconnected before the call ends. */
  get callGraceMs() {
    return Number(process.env.CALL_GRACE_MS ?? 15_000);
  },
  get stunUrls() {
    return list(process.env.STUN_URLS ?? "stun:stun.cloudflare.com:3478");
  },
  get turnUrls() {
    return list(process.env.TURN_URLS);
  },
  get turnSecret() {
    return process.env.TURN_SECRET;
  },
  get turnUsername() {
    return process.env.TURN_USERNAME;
  },
  get turnPassword() {
    return process.env.TURN_PASSWORD;
  },
  get smtpUrl() {
    return process.env.SMTP_URL;
  },
  /** The address alone. A name in front of it is dropped, because the mails carry the name of the app. */
  get mailFrom() {
    return process.env.MAIL_FROM?.match(/<([^<>]*)>\s*$/)?.[1] ?? process.env.MAIL_FROM;
  },
  /** With mail, new accounts confirm their address and forgotten passwords can be replaced. */
  get mailOn() {
    return Boolean(this.smtpUrl && this.mailFrom);
  },
  /** Needed when the site and the API live on different domains (for example Vercel and Render). */
  get crossSiteCookie() {
    const { COOKIE_CROSS_SITE } = process.env;
    return COOKIE_CROSS_SITE ? COOKIE_CROSS_SITE === "true" : this.isProduction;
  },
};

const EXAMPLE_SECRET = "change_me_to_a_long_random_string";

export function assertConfigured() {
  const missing = ["MONGO_URL", "JWT_SECRET", "CLIENT_ORIGIN"].filter((key) => !process.env[key]);
  if (missing.length) throw new Error(`Missing settings: ${missing.join(", ")}. See .env.example.`);
  if (env.isProduction && env.jwtSecret === EXAMPLE_SECRET) {
    throw new Error("JWT_SECRET still has the example value. Set a long random string.");
  }
}
