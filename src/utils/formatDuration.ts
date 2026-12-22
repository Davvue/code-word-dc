/** Formats minutes as e.g. "1 hour", "2 hours 30 minutes" or "45 minutes". */
export function formatDuration(totalMinutes: number): string {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    const parts = [
        hours > 0 && plural(hours, "hour"),
        (minutes > 0 || hours === 0) && plural(minutes, "minute"),
    ].filter((part) => part !== false);
    return parts.join(" ");
}

function plural(count: number, unit: string): string {
    return `${String(count)} ${unit}${count === 1 ? "" : "s"}`;
}
