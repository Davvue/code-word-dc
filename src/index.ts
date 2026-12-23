import "reflect-metadata";
import { Client, Events, GatewayIntentBits } from "discord.js";
import { config as loadDotenv } from "dotenv";
import { loadConfig } from "./config.js";
import { initDatabase } from "./db/dataSource.js";
import { handleInteraction } from "./interactions.js";
import {
    discordRoleRemover,
    startRoleGrantExpiry,
} from "./rewards/expireRoleGrants.js";
import type { BotContext } from "./types/BotContext.js";
import type { Command } from "./types/Command.js";
import { loadCommands } from "./utils/loadCommands.js";

loadDotenv();
const config = loadConfig();

const db = await initDatabase(config.dbPath);
console.log(`Database ready at ${config.dbPath}`);

const context: BotContext = { db };
const commands = await loadCommands();

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
let stopRoleGrantExpiry: (() => Promise<void>) | undefined;

client.on(Events.InteractionCreate, (interaction) => {
    void handleInteraction(interaction, commands, context);
});

client.once(Events.ClientReady, (readyClient) => {
    console.log(`Logged in as ${readyClient.user.username}`);
    void registerCommands(readyClient, [...commands.values()]);
    // Also catches up on grants that expired while the bot was offline
    stopRoleGrantExpiry = startRoleGrantExpiry(
        db,
        discordRoleRemover(readyClient)
    );
});

/**
 * Overwrites the bot's global commands with the ones in src/commands.
 * Global commands can take a while to show up in the Discord client.
 */
async function registerCommands(
    readyClient: Client<true>,
    toRegister: Command[]
): Promise<void> {
    try {
        const body = toRegister.map((command) => command.data.toJSON());
        await readyClient.application.commands.set(body);
        console.log(`Registered ${String(body.length)} global command(s).`);
    } catch (error) {
        console.error("Failed to register commands:", error);
    }
}

async function shutdown(signal: NodeJS.Signals): Promise<void> {
    console.log(`Received ${signal}, shutting down...`);
    await stopRoleGrantExpiry?.();
    await client.destroy();
    await db.destroy();
    process.exit(0);
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => void shutdown(signal));
}

await client.login(config.discordToken);
