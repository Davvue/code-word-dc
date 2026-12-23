import {
    MessageFlags,
    type AutocompleteInteraction,
    type ChatInputCommandInteraction,
    type Collection,
    type Interaction,
} from "discord.js";
import type { BotContext } from "./types/BotContext.js";
import type { Command } from "./types/Command.js";
import { createLogger } from "./utils/logger.js";

type Commands = Collection<string, Command>;

const logger = createLogger("interactions");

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
    const subcommand = interaction.options.getSubcommand(false);
    const logContext = {
        command: `/${[interaction.commandName, subcommand].filter(Boolean).join(" ")}`,
        guild: interaction.guildId,
        user: interaction.user.id,
    };

    const command = commands.get(interaction.commandName);
    if (command === undefined) {
        logger.warn("Unknown command", logContext);
        await replyWithError(interaction, "Oops! This command doesn't exist.");
        return;
    }

    const started = performance.now();
    const elapsed = () => Math.round(performance.now() - started);
    try {
        await command.execute(interaction, context);
        logger.info("Command ran", { ...logContext, ms: elapsed() });
    } catch (error) {
        logger.error("Command failed", { ...logContext, ms: elapsed(), error });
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
        logger.error("Autocomplete failed", {
            command: `/${interaction.commandName}`,
            option: interaction.options.getFocused(true).name,
            guild: interaction.guildId,
            error,
        });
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
        logger.warn("Failed to send error reply", { error });
    }
}
