import { readdir } from "node:fs/promises";
import { Collection } from "discord.js";
import { isCommand, type Command } from "../types/Command.js";
import { createLogger } from "./logger.js";

const logger = createLogger("commands");

const commandsDir = new URL("../commands/", import.meta.url);

function isCommandFile(file: string): boolean {
    return (
        (file.endsWith(".js") || file.endsWith(".ts")) &&
        !file.endsWith(".d.ts") &&
        !file.includes(".test.")
    );
}

/**
 * Imports every module in src/commands and returns them keyed by command name.
 * Each module must export `data` (a SlashCommandBuilder) and `execute`.
 */
export async function loadCommands(): Promise<Collection<string, Command>> {
    const commands = new Collection<string, Command>();

    let files;
    try {
        files = (await readdir(commandsDir)).filter(isCommandFile);
    } catch (error) {
        logger.error("Failed to read commands directory", { error });
        return commands;
    }

    for (const file of files) {
        const mod: unknown = await import(new URL(file, commandsDir).href);

        if (!isCommand(mod)) {
            logger.warn('Skipping file without "data" or "execute" export', {
                file,
            });
            continue;
        }
        if (commands.has(mod.data.name)) {
            throw new Error(
                `Duplicate command name "${mod.data.name}" in ${file}.`
            );
        }

        commands.set(mod.data.name, mod);
    }

    return commands;
}
