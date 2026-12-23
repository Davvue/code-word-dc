/**
 * Minimal leveled logger. Writes one line per entry, e.g.
 *
 *   2026-12-23T12:00:00.000Z INFO  [redeem] Redeemed code word guild=1 user=2
 *
 * Context values are quoted when needed, so user input can't break a line
 * or fake an entry. An `error` in the context is printed with its stack.
 */

export const LOG_LEVELS = ["debug", "info", "warn", "error", "silent"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];
type EntryLevel = Exclude<LogLevel, "silent">;

export type LogContext = Record<string, unknown>;

export interface Logger {
    debug(message: string, context?: LogContext): void;
    info(message: string, context?: LogContext): void;
    warn(message: string, context?: LogContext): void;
    error(message: string, context?: LogContext): void;
}

export interface LogEntry {
    time: Date;
    level: EntryLevel;
    scope: string;
    message: string;
    context: LogContext;
}

const SEVERITY: Record<LogLevel, number> = {
    debug: 10,
    info: 20,
    warn: 30,
    error: 40,
    silent: Infinity,
};

// Tests stay quiet unless they ask for output
let minLevel: LogLevel = process.env.NODE_ENV === "test" ? "silent" : "info";

export function setLogLevel(level: LogLevel): void {
    minLevel = level;
}

export function isLogLevel(value: string): value is LogLevel {
    return (LOG_LEVELS as readonly string[]).includes(value);
}

/** Creates a logger whose entries are tagged with `scope`, e.g. "redeem". */
export function createLogger(scope: string): Logger {
    const log =
        (level: EntryLevel) =>
        (message: string, context: LogContext = {}): void => {
            if (SEVERITY[level] < SEVERITY[minLevel]) return;
            const line = formatLogEntry({
                time: new Date(),
                level,
                scope,
                message,
                context,
            });
            if (level === "error" || level === "warn") {
                console.error(line);
            } else {
                console.log(line);
            }
        };

    return {
        debug: log("debug"),
        info: log("info"),
        warn: log("warn"),
        error: log("error"),
    };
}

export function formatLogEntry({
    time,
    level,
    scope,
    message,
    context,
}: LogEntry): string {
    const { error, ...rest } = context;
    const fields = Object.entries(rest)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => `${key}=${formatValue(value)}`);
    if (error !== undefined) {
        fields.push(`error=${formatValue(errorMessage(error))}`);
    }

    const head = [
        time.toISOString(),
        level.toUpperCase().padEnd(5),
        `[${scope}]`,
        message,
        ...fields,
    ].join(" ");

    const stack = error instanceof Error ? error.stack : undefined;
    return stack === undefined ? head : `${head}\n${indent(stack)}`;
}

/** Plain words stay as they are; anything else is JSON-quoted. */
function formatValue(value: unknown): string {
    if (value instanceof Date) return value.toISOString();
    if (typeof value === "string") {
        return /^[\w.:/@#-]+$/.test(value) ? value : JSON.stringify(value);
    }
    if (
        typeof value === "number" ||
        typeof value === "boolean" ||
        typeof value === "bigint" ||
        value === null
    ) {
        return String(value);
    }
    try {
        return JSON.stringify(value);
    } catch {
        return '"[unserializable]"'; // e.g. circular references
    }
}

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

function indent(text: string): string {
    return text
        .split("\n")
        .map((line) => `    ${line}`)
        .join("\n");
}
