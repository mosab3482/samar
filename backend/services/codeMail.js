import { CODE_MINUTES } from "./emailCodes.js";

// Nothing in these mails comes from the person who asked. Anyone can type someone else's address,
// so a name or a link repeated here would let strangers send their own words from ours.
const TEXT = {
  ar: {
    dir: "rtl",
    name: "سمر",
    subject: (code) => `رمزك في سمر: ${code}`,
    signup: ["السهرة بانتظارك", "اكتب هذا الرمز في سمر لتأكيد بريدك:", "إن لم تطلبه فتجاهل هذه الرسالة، ولن يُنشأ أي حساب."],
    reset: ["مكانك محفوظ", "اكتب هذا الرمز في سمر لتختار كلمة مرور جديدة:", "إن لم تطلبه فتجاهل هذه الرسالة، وتبقى كلمة مرورك كما هي."],
    limits: `يصلح الرمز ${CODE_MINUTES} دقائق ولمرة واحدة. لا تعطه لأحد.`,
  },
  en: {
    dir: "ltr",
    name: "Samar",
    subject: (code) => `Your Samar code: ${code}`,
    signup: ["The evening is waiting", "Enter this code in Samar to confirm your email:", "If you didn't ask for it, ignore this message and no account will be made."],
    reset: ["We kept your place", "Enter this code in Samar to choose a new password:", "If you didn't ask for it, ignore this message and your password stays the same."],
    limits: `The code works once, for ${CODE_MINUTES} minutes. Don't give it to anyone.`,
  },
};

/** The colours of the wall that the pictures end in. See frontend/scripts/mail-art.mjs. */
const WALL = {
  signup: { wall: "#12233a", lit: "#f7bd5e", quiet: "#a9bbd0" },
  reset: { wall: "#1a3454", lit: "#f0a93b", quiet: "#b3c7de" },
};

const FONTS = "'Segoe UI',Tahoma,Roboto,Arial,sans-serif";

/**
 * A picture of the roofs, then the wall of the same house, with the code in six lit windows. The windows are
 * plain inline text, so the code is still selected and copied as one number.
 * Mail programs drop most of CSS: what has to hold is in style attributes, and the style element only adds room.
 */
export function codeMail({ code, purpose, lang, site }) {
  const { dir, name, subject, limits, [purpose]: [title, intro, ignore] } = TEXT[lang];
  const { wall, lit, quiet } = WALL[purpose];
  const picture = (part, height, alt) =>
    `<img src="${site}/mail/${purpose}-${part}.jpg" width="600" height="${height}" alt="${alt}" style="display:block;width:100%;height:auto;border:0;color:#f5f9fd;font-family:${FONTS};font-size:28px;line-height:3;font-weight:700;text-align:center">`;
  const windows = [...code].map((digit) =>
    `<span class="w" style="margin:0 3px;padding:14px 11px 9px;background:${lit};color:#20160a;border-radius:26px 26px 4px 4px">${digit}</span>`);

  return {
    name,
    subject: subject(code),
    text: [intro, code, limits, ignore].join("\n\n"),
    html: `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${title}</title>
<style>
@media (min-width:480px) {
  .o { padding: 32px 16px !important; }
  .c { border-radius: 20px !important; }
  .t { padding: 12px 40px 28px !important; }
  .n { font-size: 40px !important; }
  .w { margin: 0 5px !important; padding: 20px 17px 13px !important; border-radius: 40px 40px 5px 5px !important; }
}
</style>
</head>
<body style="margin:0;padding:0;background:#0b1524">
<div style="display:none;max-height:0;overflow:hidden">${limits}</div>
<table role="presentation" lang="${lang}" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#0b1524" style="background:#0b1524">
<tr><td class="o" align="center" style="padding:0">
<table role="presentation" class="c" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${wall}" style="max-width:560px;background:${wall};border-radius:0;overflow:hidden">
<tr><td>${picture(lang, 404, title)}</td></tr>
<tr><td class="t" align="center" style="padding:8px 20px 24px;font-family:${FONTS};font-size:17px;line-height:1.7;color:#f5f9fd;text-wrap:balance">
<p style="margin:0">${intro}</p>
<p class="n" dir="ltr" style="margin:22px 0 24px;font-size:28px;line-height:2;font-weight:700;white-space:nowrap">${windows.join("")}</p>
<p style="margin:0">${limits}</p>
<p style="margin:14px 0 0;font-size:14px;color:${quiet}">${ignore}</p>
</td></tr>
<tr><td>${picture("foot", 62, "")}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`,
  };
}
