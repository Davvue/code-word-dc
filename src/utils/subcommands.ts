import type { ChatInputCommandInteraction } from "discord.js";
import type { BotContext } from "../types/BotContext.js";

export type SubcommandHandler<I extends ChatInputCommandInteraction> = (
    interaction: I,
    context: BotContext
) => Promise<void>;

/**
 * Runs the handler for the interaction's subcommand. `handlers` must have an
 * entry for every subcommand the command declares; an unknown one throws.
 */
export async function runSubcommand<I extends ChatInputCommandInteraction>(
    interaction: I,
    context: BotContext,
    handlers: Record<string, SubcommandHandler<I>>
): Promise<void> {
    const subcommand = interaction.options.getSubcommand(true);
    const handler = Object.hasOwn(handlers, subcommand)
        ? handlers[subcommand]
        : undefined;
    if (handler === undefined) {
        throw new Error(
            `Unknown subcommand /${interaction.commandName} ${subcommand}`
        );
    }
    await handler(interaction, context);
}
