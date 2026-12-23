import {
    MessageFlags,
    type AutocompleteInteraction,
    type ChatInputCommandInteraction,
    type Collection,
    type Interaction,
} from "discord.js";
import type { BotContext } from "./types/BotContext.js";
import type { Command } from "./types/Command.js";

type Commands = Collection<string, Command>;

/**
 * Routes slash commands and autocomplete requests to their command module.
 * Never throws: errors are logged and, where possible, reported to the user.
 */
export async function handleInteraction(
    interaction: Interaction,
    commands: Commands,
    context: BotContext
): Promise<void> {
    if (interaction.isAutocomplete()) {
        await handleAutocomplete(interaction, commands, context);
    } else if (interaction.isChatInputCommand()) {
        await handleCommand(interaction, commands, context);
    }
}

async function handleCommand(
    interaction: ChatInputCommandInteraction,
    commands: Commands,
    context: BotContext
): Promise<void> {
    const command = commands.get(interaction.commandName);
    if (command === undefined) {
        console.warn(`No handler for command "${interaction.commandName}".`);
        await replyWithError(interaction, "Oops! This command doesn't exist.");
        return;
    }

    try {
        await command.execute(interaction, context);
    } catch (error) {
        console.error(`Error running /${interaction.commandName}:`, error);
        await replyWithError(
            interaction,
            "Something went wrong running that command."
        );
    }
}

async function handleAutocomplete(
    interaction: AutocompleteInteraction,
    commands: Commands,
    context: BotContext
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

/** Sends an ephemeral error, whether or not the command already replied. */
async function replyWithError(
    interaction: ChatInputCommandInteraction,
    content: string
): Promise<void> {
    const reply = { content, flags: MessageFlags.Ephemeral } as const;
    try {
        if (interaction.replied || interaction.deferred) {
            await interaction.followUp(reply);
        } else {
            await interaction.reply(reply);
        }
    } catch (error) {
        // e.g. the interaction token expired; nothing more we can do
        console.error("Failed to send error reply:", error);
    }
}
