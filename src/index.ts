import {
    Client,
    Events,
    GatewayIntentBits,
    MessageFlags,
    type Interaction,
} from "discord.js";
import { config as dotenvConfig } from "dotenv";
import { loadCommands } from "./utils/loadCommands.js";

dotenvConfig();

const client = new Client({
    intents: [GatewayIntentBits.Guilds],
});

const commands = await loadCommands();

client.on(Events.InteractionCreate, (interaction) => {
    void handleInteraction(interaction);
});

async function handleInteraction(interaction: Interaction): Promise<void> {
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
        await command.execute(interaction);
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

client.once(Events.ClientReady, (readyClient) => {
    console.log(
        `Successfully started! Logged in as ${readyClient.user.username}`
    );
    void registerCommands(readyClient);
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

void client.login(process.env.DISCORD_TOKEN);
