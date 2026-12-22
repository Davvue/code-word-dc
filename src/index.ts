import "reflect-metadata";
import {
    Client,
    Events,
    GatewayIntentBits,
    MessageFlags,
    type AutocompleteInteraction,
    type Interaction,
} from "discord.js";
import { config as dotenvConfig } from "dotenv";
import { DEFAULT_DB_PATH, initDatabase } from "./db/dataSource.js";
import {
    discordRoleRemover,
    startRoleGrantExpiry,
} from "./rewards/expireRoleGrants.js";
import type { BotContext } from "./types/BotContext.js";
import { loadCommands } from "./utils/loadCommands.js";

dotenvConfig();

const client = new Client({
    intents: [GatewayIntentBits.Guilds],
});

const dbPath = process.env.DB_PATH ?? DEFAULT_DB_PATH;
const db = await initDatabase(dbPath);
console.log(`Database ready at ${dbPath}`);

const context: BotContext = { db };

const commands = await loadCommands();

client.on(Events.InteractionCreate, (interaction) => {
    void handleInteraction(interaction);
});

async function handleInteraction(interaction: Interaction): Promise<void> {
    if (interaction.isAutocomplete()) {
        await handleAutocomplete(interaction);
        return;
    }
    if (!interaction.isChatInputCommand()) return;

    const command = commands.get(interaction.commandName);
    if (command == null) {
        console.warn(`No handler for command "${interaction.commandName}".`);
        await interaction.reply({
            content: `Oops! This command doesn't exist`,
            flags: MessageFlags.Ephemeral,
        });
        return;
    }

    try {
        await command.execute(interaction, context);
    } catch (error) {
        console.error(`Error running /${interaction.commandName}:`, error);
        const reply = {
            content: "Something went wrong running that command.",
            flags: MessageFlags.Ephemeral,
        } as const;
        if (interaction.replied || interaction.deferred) {
            await interaction.followUp(reply);
        } else {
            await interaction.reply(reply);
        }
    }
}

async function handleAutocomplete(
    interaction: AutocompleteInteraction
): Promise<void> {
    const command = commands.get(interaction.commandName);
    try {
        await command?.autocomplete?.(interaction, context);
    } catch (error) {
        console.error(
            `Error autocompleting /${interaction.commandName}:`,
            error
        );
    }
    // Discord expects an answer within 3 seconds; fall back to no choices
    if (!interaction.responded) {
        await interaction.respond([]).catch(() => undefined);
    }
}

let stopRoleGrantExpiry: (() => Promise<void>) | undefined;

client.once(Events.ClientReady, (readyClient) => {
    console.log(
        `Successfully started! Logged in as ${readyClient.user.username}`
    );
    void registerCommands(readyClient);
    // Also catches up on grants that expired while the bot was offline
    stopRoleGrantExpiry = startRoleGrantExpiry(
        db,
        discordRoleRemover(readyClient)
    );
});

// Overwrites the bot's global commands with the ones in src/commands.
// Global commands can take a while to show up in the Discord client.
async function registerCommands(readyClient: Client<true>): Promise<void> {
    try {
        const body = commands.map((command) => command.data.toJSON());
        await readyClient.application.commands.set(body);
        console.log(`Registered ${String(body.length)} global command(s).`);
    } catch (error) {
        console.error("Failed to register commands:", error);
    }
}

async function shutdown(signal: string): Promise<void> {
    console.log(`Received ${signal}, shutting down...`);
    await stopRoleGrantExpiry?.();
    await client.destroy();
    await db.destroy();
    process.exit(0);
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => void shutdown(signal));
}

void client.login(process.env.DISCORD_TOKEN);
