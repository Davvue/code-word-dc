import "reflect-metadata";
import {
    Client,
    Events,
    GatewayIntentBits,
    RESTEvents,
    type Guild,
} from "discord.js";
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
import { createLogger, setLogLevel } from "./utils/logger.js";

const logger = createLogger("bot");

// Log crashes before exiting, including a bad config below
process.on("uncaughtException", (error) => {
    logger.error("Uncaught exception, exiting", { error });
    process.exit(1);
});
process.on("unhandledRejection", (error) => {
    logger.error("Unhandled promise rejection, exiting", { error });
    process.exit(1);
});

loadDotenv({ quiet: true });
const config = loadConfig();
setLogLevel(config.logLevel);

const db = await initDatabase(config.dbPath);
logger.info("Database ready", { path: config.dbPath });

const context: BotContext = { db };
const commands = await loadCommands();
logger.info("Commands loaded", { commands: [...commands.keys()].join(",") });

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
let stopRoleGrantExpiry: (() => Promise<void>) | undefined;

client.on(Events.InteractionCreate, (interaction) => {
    void handleInteraction(interaction, commands, context);
});

client.once(Events.ClientReady, (readyClient) => {
    logger.info("Logged in", {
        user: readyClient.user.tag,
        guilds: readyClient.guilds.cache.size,
    });
    void registerCommands(readyClient, [...commands.values()]);
    // Also catches up on grants that expired while the bot was offline
    stopRoleGrantExpiry = startRoleGrantExpiry(
        db,
        discordRoleRemover(readyClient)
    );
});

const guildContext = (guild: Guild) => ({
    guild: guild.id,
    name: guild.name,
    members: guild.memberCount,
});
client.on(Events.GuildCreate, (guild) => {
    logger.info("Joined server", guildContext(guild));
});
client.on(Events.GuildDelete, (guild) => {
    logger.info("Left server", guildContext(guild));
});

// Connection health
client.on(Events.Warn, (message) => {
    logger.warn("Discord client warning", { message });
});
client.on(Events.Error, (error) => {
    logger.error("Discord client error", { error });
});
client.on(Events.ShardDisconnect, (event, shard) => {
    logger.warn("Disconnected from Discord", { shard, code: event.code });
});
client.on(Events.ShardReconnecting, (shard) => {
    logger.info("Reconnecting to Discord", { shard });
});
client.on(Events.ShardResume, (shard, replayedEvents) => {
    logger.info("Reconnected to Discord", { shard, replayedEvents });
});
client.on(Events.ShardError, (error, shard) => {
    logger.error("Discord connection error", { shard, error });
});
client.rest.on(RESTEvents.RateLimited, (info) => {
    logger.warn("Rate limited by Discord", {
        route: info.route,
        method: info.method,
        retryAfterMs: info.retryAfter,
        global: info.global,
    });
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
        logger.info("Registered global commands", { count: body.length });
    } catch (error) {
        logger.error("Failed to register commands", { error });
    }
}

async function shutdown(signal: NodeJS.Signals): Promise<void> {
    logger.info("Shutting down", { signal });
    await stopRoleGrantExpiry?.();
    await client.destroy();
    await db.destroy();
    logger.info("Shut down cleanly");
    process.exit(0);
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => void shutdown(signal));
}

await client.login(config.discordToken);
