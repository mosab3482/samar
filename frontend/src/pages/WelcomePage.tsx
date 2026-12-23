import { useEffect } from "react";
import { Wordmark } from "../components/brand/Logo";
import { Rooftops } from "../components/brand/Rooftops";
import { Actions } from "../components/welcome/Actions";
import { useCopy } from "../components/welcome/copy";
import { Abuse, Mixed, Path } from "../components/welcome/Craft";
import { Consent, Evening, Privacy, Regret } from "../components/welcome/Friends";
import { Opening } from "../components/welcome/Opening";
import { Heading } from "../components/welcome/text";
import { useLang, useT } from "../i18n";

const DAWN = "linear-gradient(#0b1524 0%, #17345a 22%, #2f5a84 42%, #87a3b8 58%, #f0cfae 72%)";
const SOURCE = "https://github.com/mosab3482/yoyachat";

/** One night, from dusk to dawn, told with the app's own parts. */
export default function WelcomePage() {
  const t = useT();
  const copy = useCopy();
  const lang = useLang();
  useEffect(() => {
    document.title = `${t("appName")} | ${t("tagline")}`;
  }, [t]);
  return (
    <div data-theme="dark" className="bg-canvas text-ink">
      <Opening />
      <Consent />
      <Evening key={`evening-${lang}`} />
      <Regret key={`regret-${lang}`} />
      <Privacy />
      <Mixed />
      <Path />
      <Abuse />
      <section className="relative isolate flex min-h-svh flex-col overflow-hidden text-center text-[#f5f9fd]" style={{ background: DAWN }}>
        <div className="px-5 pt-28 lg:pt-36">
          <Heading className="text-[clamp(2.8rem,7.4vw,7rem)]!">{copy.closeTitle}</Heading>
          <p className="mx-auto mt-5 max-w-[42ch] text-[1.08rem] leading-relaxed text-balance">{copy.closeBody}</p>
          <Actions className="mt-8" />
        </div>
        <Rooftops time="dawn" className="mt-auto h-60 w-full lg:aspect-900/330 lg:h-auto" />
        <footer className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 bg-[#2c4766] px-5 py-6 text-sm sm:px-8 lg:px-12">
          <Wordmark onNight />
          <p>
            {copy.author}{" "}
            <a href="https://github.com/mosab3482" className="font-medium underline underline-offset-4"><bdi>Mosab Mohammed Alawad</bdi></a>
          </p>
          <a href={SOURCE} className="min-h-11 content-center font-medium underline underline-offset-4">{copy.source}</a>
        </footer>
      </section>
    </div>
  );
}
