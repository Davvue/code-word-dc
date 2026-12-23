import { DEFAULT_DB_PATH } from "./db/dataSource.js";
import { isLogLevel, LOG_LEVELS, type LogLevel } from "./utils/logger.js";

export interface Config {
    /** Bot token from the Discord developer portal. */
    readonly discordToken: string;
    /** Path of the SQLite database file. */
    readonly dbPath: string;
    /** Least severe log entries to print. */
    readonly logLevel: LogLevel;
}

/**
 * Reads the configuration from environment variables. Throws if a required
 * one is missing, so the bot fails at startup with a clear message instead
 * of later at login.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
    const discordToken = env.DISCORD_TOKEN?.trim() ?? "";
    if (discordToken === "") {
        throw new Error(
            "DISCORD_TOKEN is not set. Add it to the environment or a .env file."
        );
    }

    const logLevel = resolveLogLevel(env);
    return {
        discordToken,
        dbPath: resolveDbPath(env),
        logLevel,
    };
}

/** DB_PATH, or the default if it's unset or empty. */
export function resolveDbPath(env: NodeJS.ProcessEnv = process.env): string {
    const dbPath = env.DB_PATH?.trim() ?? "";
    return dbPath === "" ? DEFAULT_DB_PATH : dbPath;
}

/** LOG_LEVEL, or "info" if it's unset or empty. Throws on unknown levels. */
function resolveLogLevel(env: NodeJS.ProcessEnv): LogLevel {
    const level = env.LOG_LEVEL?.trim().toLowerCase() ?? "";
    if (level === "") return "info";
    if (!isLogLevel(level)) {
        throw new Error(
            `LOG_LEVEL "${level}" is invalid. Use one of: ${LOG_LEVELS.join(", ")}.`
        );
    }
    return level;
}
