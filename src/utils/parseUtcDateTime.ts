const PATTERN =
    /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})(?:[ T](?<hour>\d{2}):(?<minute>\d{2})(?::(?<second>\d{2}))?)?\s*(?:Z|UTC)?$/i;

/**
 * Parses "YYYY-MM-DD", "YYYY-MM-DD HH:mm" or "YYYY-MM-DD HH:mm:ss" (a "T"
 * instead of the space and a trailing "Z"/"UTC" are fine too) as UTC.
 * A date without a time means the start of that day. Returns null if the
 * input isn't in that format or isn't a real date (e.g. February 30).
 */
export function parseUtcDateTime(input: string): Date | null {
    const groups = PATTERN.exec(input.trim())?.groups;
    if (groups === undefined) return null;

    // Groups for a left-out time are undefined
    const part = (name: string): number => Number(groups[name] ?? 0);
    const [year, month, day, hour, minute, second] = [
        part("year"),
        part("month"),
        part("day"),
        part("hour"),
        part("minute"),
        part("second"),
    ];

    const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
    // Date.UTC silently rolls over (Feb 30 → Mar 2, 25:00 → next day)
    const roundTrips =
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day &&
        date.getUTCHours() === hour &&
        date.getUTCMinutes() === minute &&
        date.getUTCSeconds() === second;
    return roundTrips ? date : null;
}
