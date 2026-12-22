import type { DataSource } from "typeorm";

/** Shared services handed to every command's `execute`. */
export interface BotContext {
    readonly db: DataSource;
}
