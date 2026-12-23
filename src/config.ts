import { DEFAULT_DB_PATH } from "./db/dataSource.js";

export interface Config {
    /** Bot token from the Discord developer portal. */
    readonly discordToken: string;
    /** Path of the SQLite database file. */
    readonly dbPath: string;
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

    return {
        discordToken,
        dbPath: resolveDbPath(env),
    };
}

/** DB_PATH, or the default if it's unset or empty. */
export function resolveDbPath(env: NodeJS.ProcessEnv = process.env): string {
    const dbPath = env.DB_PATH?.trim() ?? "";
    return dbPath === "" ? DEFAULT_DB_PATH : dbPath;
}
