export const studentZone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

export function prettyStudyDate(day: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(day + "T00:00:00Z"));
}
