import { useT } from "../../i18n";

/** Someone at a lit window, inside a speech bubble. */
export function Mark({ className, onNight = false }: { className?: string; onNight?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <path
        fill={onNight ? "#f5f9fd" : "#1b3a63"}
        d="M32 4c13.8 0 25 10.6 25 23.8v23.4c0 3.8-3 6.8-6.8 6.8H32C18.200 58 7 47.100 7 33.700v-5.900C7 14.600 18.200 4 32 4Z"
      />
      <path fill={onNight ? "#c97f14" : "#f0a93b"} d="M46 46.500H18a14 14 0 0 1 28 0Z" />
      <circle cx="32" cy="22.500" r="6" fill={onNight ? "#c97f14" : "#f0a93b"} />
    </svg>
  );
}

export function Wordmark({ onNight = false }: { onNight?: boolean }) {
  const t = useT();
  return (
    <span className="flex items-center gap-2.5">
      <Mark className="size-9" onNight={onNight} />
      <span className="text-2xl leading-none font-semibold">{t("appName")}</span>
    </span>
  );
}
