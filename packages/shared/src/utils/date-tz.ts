/**
 * Returns YYYY-MM-DD in the specified IANA timezone.
 */
export function getLocalDateString(date = new Date(), timeZone = 'Asia/Kolkata'): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

/**
 * Checks whether the current local hour falls inside quiet hours (supports wrap-around like 22 -> 8).
 */
export function isWithinQuietHours(
  date = new Date(),
  timeZone = 'Asia/Kolkata',
  quietStartHour = 22,
  quietEndHour = 8
): boolean {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    hour12: false,
  }).format(date);
  const hour = Number.parseInt(hourStr, 10) % 24;

  if (quietStartHour === quietEndHour) return false;
  if (quietStartHour < quietEndHour) {
    return hour >= quietStartHour && hour < quietEndHour;
  }
  return hour >= quietStartHour || hour < quietEndHour;
}
