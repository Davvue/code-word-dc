import {
    type ChatInputCommandInteraction,
    DiscordAPIError,
    InteractionContextType,
    MessageFlags,
    RESTJSONErrorCodes,
    SlashCommandBuilder,
    time,
    TimestampStyles,
} from "discord.js";
import {
    redeem,
    type GrantedReward,
    type RedeemFailure,
} from "../rewards/redeem.js";
import type { BotContext } from "../types/BotContext.js";
import { AttemptLimiter } from "../utils/attemptLimiter.js";
import { formatDuration } from "../utils/format.js";
import { createLogger } from "../utils/logger.js";

const logger = createLogger("redeem");

const PHRASE_OPTION = "phrase";
/**
 * Longer than any stored phrase, so input with extra whitespace (which is
 * ignored when matching) still gets through.
 */
const MAX_INPUT_LENGTH = 255;

/**
 * Wrong guesses allowed per user and server. Generated phrases come from a
 * small word list, so this keeps them from being guessed by trying them
 * all. Only failed redeems count; typos now and then are fine.
 */
const failedRedeems = new AttemptLimiter({
    maxAttempts: 5,
    windowMs: 5 * 60_000,
});

export const data = new SlashCommandBuilder()
    .setName("redeem")
    .setDescription("Redeem a code word from stream")
    .setContexts(InteractionContextType.Guild)
    .addStringOption((option) =>
        option
            .setName(PHRASE_OPTION)
            .setDescription("The code word from stream")
            .setRequired(true)
            .setMaxLength(MAX_INPUT_LENGTH)
    );

export async function execute(
    interaction: ChatInputCommandInteraction,
    { db }: BotContext
): Promise<void> {
    if (!interaction.inCachedGuild()) {
        await interaction.reply({
            content: "Code words can only be redeemed in a server.",
            flags: MessageFlags.Ephemeral,
        });
        return;
    }

    const attempt = failedRedeems.attempt(
        `${interaction.guildId}:${interaction.user.id}`
    );
    if (!attempt.allowed) {
        // Many wrong guesses in a row may mean someone is guessing phrases
        logger.warn("Redeem rate limited", {
            guild: interaction.guildId,
            user: interaction.user.id,
            retryAt: attempt.retryAt,
        });
        await interaction.reply({
            content:
                "Too many wrong code words. You can try again " +
                `${time(attempt.retryAt, TimestampStyles.RelativeTime)}.`,
            flags: MessageFlags.Ephemeral,
        });
        return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const { member } = interaction;

    try {
        const result = await redeem(
            db,
            {
                guildId: interaction.guildId,
                userId: interaction.user.id,
                phrase: interaction.options.getString(PHRASE_OPTION, true),
            },
            // Once `Reward` has more types, switch on `granted.type` here
            async (granted) => {
                await member.roles.add(granted.roleId, "Redeemed a code word");
            }
        );
        const who = { guild: interaction.guildId, user: interaction.user.id };
        if (result.ok) {
            // Only wrong guesses count towards the limit
            attempt.refund();
            logger.info("Redeemed code word", {
                ...who,
                role: result.granted.roleId,
                minutes: result.granted.durationMinutes,
                expiresAt: result.granted.expiresAt,
            });
        } else {
            // The phrase they typed isn't logged: it's arbitrary user input
            logger.info("Redeem refused", { ...who, reason: result.reason });
        }

        await interaction.editReply({
            content: result.ok
                ? successMessage(result.granted)
                : failureMessages[result.reason],
            allowedMentions: { parse: [] },
        });
    } catch (error) {
        attempt.refund(); // our fault, not a wrong guess
        if (
            error instanceof DiscordAPIError &&
            error.code === RESTJSONErrorCodes.MissingPermissions
        ) {
            logger.error("Missing permission to grant reward role", {
                guild: interaction.guildId,
                user: interaction.user.id,
                error,
            });
            await interaction.editReply(
                "I couldn't give you the role. Please let a moderator know, " +
                    "your code word hasn't been used up."
            );
            return;
        }
        throw error;
    }
}

function successMessage(granted: GrantedReward): string {
    return (
        `You got <@&${granted.roleId}> for ` +
        `**${formatDuration(granted.durationMinutes)}**! ` +
        `It's active until ${time(granted.expiresAt, TimestampStyles.ShortTime)} ` +
        `(${time(granted.expiresAt, TimestampStyles.RelativeTime)}).`
    );
}

const failureMessages: Record<RedeemFailure, string> = {
    unknown: "That code word doesn't exist. Check the spelling and try again.",
    expired: "That code word has expired.",
    exhausted:
        "That code word has already been redeemed the maximum number of times.",
    "already-redeemed": "You've already redeemed that code word.",
    "empty-pool":
        "That code word isn't set up correctly yet. Please let a moderator know.",
};
