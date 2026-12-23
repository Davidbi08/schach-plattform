const ONLINE_WINDOW_MS = 2 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export function formatLastSeen(value: string | null | undefined, now = Date.now()) {
  if (!value) return "Zuletzt online: noch nicht erfasst";

  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return "Zuletzt online: nicht verfügbar";

  const elapsed = Math.max(0, now - timestamp);
  if (elapsed < ONLINE_WINDOW_MS) return "Gerade online";
  if (elapsed < HOUR_MS) return `Zuletzt online vor ${Math.floor(elapsed / MINUTE_MS)} Min.`;
  if (elapsed < DAY_MS) return `Zuletzt online vor ${Math.floor(elapsed / HOUR_MS)} Std.`;

  return `Zuletzt online am ${new Intl.DateTimeFormat("de-DE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(timestamp)}`;
}
