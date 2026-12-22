import { readdir } from "node:fs/promises";
import { Collection } from "discord.js";
import { isCommand, type Command } from "../types/command.js";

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
    } catch (err) {
        const message = err instanceof Error ? err.message : err;
        console.error("Failed to read commands directory", message);
        return commands;
    }

    for (const file of files) {
        const mod: unknown = await import(new URL(file, commandsDir).href);

        if (!isCommand(mod)) {
            console.warn(
                `[commands] Skipping ${file}: missing "data" or "execute" export.`
            );
            continue;
        }
        if (commands.has(mod.data.name)) {
            throw new Error(
                `[commands] Duplicate command name "${mod.data.name}" in ${file}.`
            );
        }

        commands.set(mod.data.name, mod);
    }

    return commands;
}
