const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const dateTimeSeconds = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Kolkata" });

/** All times in the portal are shown in India Standard Time. */
export function formatDateTimeIST(value: Date | string | null | undefined): string {
  return value ? dateTime.format(new Date(value)) : "Never";
}

export function formatDateTimeSecondsIST(value: Date | string): string {
  return dateTimeSeconds.format(new Date(value));
}
