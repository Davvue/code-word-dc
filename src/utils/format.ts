/** Formats a count with its noun, e.g. "1 reward" or "3 rewards". */
export function plural(count: number, noun: string): string {
    return `${String(count)} ${noun}${count === 1 ? "" : "s"}`;
}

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

/** Formats a chance from 0 to 1, e.g. 0.8 → "80%", 1/3 → "33.3%". */
export function formatPercent(chance: number): string {
    return `${String(Number((chance * 100).toFixed(1)))}%`;
}

/** Cuts `text` to at most `max` characters, ending in "…" if shortened. */
export function truncate(text: string, max: number): string {
    return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}
