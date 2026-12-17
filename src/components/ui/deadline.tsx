// Keep an explicit zone on the server and client, including before hydration.
const formatter = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "short", timeZone: "UTC",
});

export function Deadline({ date }: { date: string }) {
  const target = new Date(date);
  if (!Number.isFinite(target.getTime())) return <span>Unavailable</span>;
  return <time dateTime={target.toISOString()} className="tabular-nums">{formatter.format(target)} UTC</time>;
}
