import { useEffect, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { useLang } from "../../i18n";
import { cx } from "../../lib/cx";
import { errorText } from "../../lib/api";
import { useOptions, useStartDemo } from "../../queries/auth";
import { Button } from "../ui/controls";
import { useCopy } from "./copy";

/** The way in: a trial when the server offers one, and an account. */
export function Actions({ className }: { className?: string }) {
  const copy = useCopy();
  const lang = useLang();
  const { data: options } = useOptions();
  const demo = useStartDemo();
  const [slow, setSlow] = useState(false);
  const { isPending } = demo;

  // Free hosting puts an idle server to sleep, so the first request can take a while.
  useEffect(() => {
    if (!isPending) return;
    const timer = setTimeout(() => setSlow(true), 2500);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [isPending]);

  const offered = options?.demo !== false;
  return (
    <div className={className}>
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2.5">
        {offered && (
          <Button busy={isPending} onClick={() => demo.mutate(lang, { onError: (error) => toast.error(errorText(error)) })} className="h-13 px-6 text-base font-semibold">
            {slow ? copy.waking : copy.tryIt}
          </Button>
        )}
        <Link
          to="/auth"
          state={{ mode: "signUp" }}
          className={cx(
            "inline-flex h-13 items-center justify-center rounded-xl px-5 text-base font-medium transition-colors",
            offered ? "bg-[#0b1524]/55 text-[#f5f9fd] hover:bg-[#0b1524]/80" : "bg-brand text-brand-ink hover:bg-brand-strong",
          )}
        >
          {copy.signUp}
        </Link>
      </div>
      {offered && <p className="mt-3 text-center text-sm text-[#e4ebf2]">{copy.tryNote}</p>}
    </div>
  );
}
