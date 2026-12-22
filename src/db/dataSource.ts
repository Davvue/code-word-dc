import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DataSource } from "typeorm";
import { entities } from "./entities/index.js";
import { migrations } from "./migrations/index.js";

export const DEFAULT_DB_PATH = "data/bot.sqlite";

/**
 * Builds (but doesn't open) a DataSource for the SQLite database at `path`,
 * or ":memory:". The parent directory is created if it doesn't exist.
 */
export function createDataSource(path: string): DataSource {
    if (path !== ":memory:") {
        mkdirSync(dirname(path), { recursive: true });
    }

    return new DataSource({
        type: "better-sqlite3",
        database: path,
        entities,
        migrations,
        synchronize: false,
        // Apply any pending migrations when the DataSource is initialized
        migrationsRun: true,
    });
}

/** Opens the database and brings its schema up to date. */
export async function initDatabase(path: string): Promise<DataSource> {
    return createDataSource(path).initialize();
}
