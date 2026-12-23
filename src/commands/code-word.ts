import {
    type AutocompleteInteraction,
    type ChatInputCommandInteraction,
    InteractionContextType,
    MessageFlags,
    PermissionFlagsBits,
    SlashCommandBuilder,
    time,
    TimestampStyles,
} from "discord.js";
import {
    createCodeWord,
    deleteCodeWord,
    listCodeWords,
    MAX_PHRASE_LENGTH,
    suggestPhrases,
    type CodeWordSummary,
    type CreateCodeWordFailure,
} from "../rewards/codeWords.js";
import { suggestPoolNames } from "../rewards/rewardPools.js";
import type { BotContext } from "../types/BotContext.js";
import { toChoices } from "../utils/autocomplete.js";
import { fitLines } from "../utils/fitLines.js";
import { parseUtcDateTime } from "../utils/parseUtcDateTime.js";
import { createLogger } from "../utils/logger.js";
import { runSubcommand, type SubcommandHandler } from "../utils/subcommands.js";

const logger = createLogger("code-word");

enum SubCommands {
    CREATE = "create",
    LIST = "list",
    DELETE = "delete",
}

// Discord only allows lowercase option names
enum Options {
    POOL = "pool",
    PHRASE = "phrase",
    MAX_REDEEMS = "max-redeems",
    VALID_UNTIL = "valid-until",
}

export const data = new SlashCommandBuilder()
    .setName("code-word")
    .setDescription("Manage server code words")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((b) =>
        b
            .setName(SubCommands.CREATE)
            .setDescription("Create a new code word")
            .addStringOption((o) =>
                o
                    .setName(Options.POOL)
                    .setDescription("The reward pool to draw rewards from")
                    .setRequired(true)
                    .setAutocomplete(true)
            )
            .addStringOption((o) =>
                o
                    .setName(Options.PHRASE)
                    .setDescription(
                        'A custom phrase. Leave empty to generate one, e.g. "legendary ninja ramen"'
                    )
                    .setMaxLength(MAX_PHRASE_LENGTH)
            )
            .addIntegerOption((o) =>
                o
                    .setName(Options.MAX_REDEEMS)
                    .setDescription("Limit redemptions to a given maximum")
                    .setMinValue(1)
            )
            .addStringOption((o) =>
                o
                    .setName(Options.VALID_UNTIL)
                    .setDescription(
                        "Expiration time in UTC, e.g. 2026-12-24 20:00"
                    )
            )
    )
    .addSubcommand((b) =>
        b.setName(SubCommands.LIST).setDescription("List existing code words")
    )
    .addSubcommand((b) =>
        b
            .setName(SubCommands.DELETE)
            .setDescription("Delete an existing code word")
            .addStringOption((o) =>
                o
                    .setName(Options.PHRASE)
                    .setDescription("The phrase to delete")
                    .setRequired(true)
                    .setMaxLength(MAX_PHRASE_LENGTH)
                    .setAutocomplete(true)
            )
    );

type GuildInteraction = ChatInputCommandInteraction<"cached" | "raw">;

const handlers: Record<SubCommands, SubcommandHandler<GuildInteraction>> = {
    [SubCommands.CREATE]: createHandler,
    [SubCommands.LIST]: listHandler,
    [SubCommands.DELETE]: deleteHandler,
};

export async function execute(
    interaction: ChatInputCommandInteraction,
    context: BotContext
): Promise<void> {
    if (!interaction.inGuild()) return; // setContexts keeps it guild-only

    // Replies are ephemeral: phrases must stay secret until shown on stream
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await runSubcommand(interaction, context, handlers);
}

export async function autocomplete(
    interaction: AutocompleteInteraction,
    { db }: BotContext
): Promise<void> {
    if (!interaction.inGuild()) return;

    const focused = interaction.options.getFocused(true);
    const suggestions =
        focused.name === (Options.POOL as string)
            ? await suggestPoolNames(db, interaction.guildId, focused.value)
            : await suggestPhrases(db, interaction.guildId, focused.value);

    await interaction.respond(toChoices(suggestions));
}

async function createHandler(
    interaction: GuildInteraction,
    { db }: BotContext
): Promise<void> {
    const { options } = interaction;

    const validUntilInput = options.getString(Options.VALID_UNTIL);
    const validUntil =
        validUntilInput === null ? null : parseUtcDateTime(validUntilInput);
    if (validUntilInput !== null && validUntil === null) {
        await interaction.editReply(
            `\`${validUntilInput}\` isn't a valid date. Use UTC in the format ` +
                "`YYYY-MM-DD HH:mm`, e.g. `2026-12-24 20:00`."
        );
        return;
    }

    const result = await createCodeWord(db, {
        guildId: interaction.guildId,
        poolName: options.getString(Options.POOL, true),
        phrase: options.getString(Options.PHRASE),
        maximumRedeems: options.getInteger(Options.MAX_REDEEMS),
        validUntil,
    });
    if (!result.ok) {
        await interaction.editReply(createFailureMessages[result.reason]);
        return;
    }

    const { codeWord } = result;
    logger.info("Code word created", {
        guild: interaction.guildId,
        user: interaction.user.id,
        phrase: codeWord.redeemPhrase,
        generated: options.getString(Options.PHRASE) === null,
        pool: codeWord.rewardPool.name,
        maxRedeems: codeWord.maximumRedeems,
        validUntil: codeWord.validUntil,
    });
    const details = [
        `pool **${codeWord.rewardPool.name}**`,
        codeWord.maximumRedeems == null
            ? "unlimited redeems"
            : `max ${String(codeWord.maximumRedeems)} redeems`,
        codeWord.validUntil == null
            ? "no expiry"
            : `valid until ${formatDate(codeWord.validUntil)}`,
    ];
    await interaction.editReply(
        `Created code word **${codeWord.redeemPhrase}**\n` + details.join(" · ")
    );
}

const createFailureMessages: Record<CreateCodeWordFailure, string> = {
    "unknown-pool":
        "There's no reward pool with that name. Pick one from the suggestions.",
    "empty-phrase": "The phrase can't be empty.",
    "phrase-too-long": `The phrase can be at most ${String(MAX_PHRASE_LENGTH)} characters long.`,
    "duplicate-phrase": "A code word with that phrase already exists.",
    "no-free-phrase":
        "Couldn't generate an unused phrase. Please try again or enter one.",
    "already-expired": "The expiration time is in the past.",
};

async function listHandler(
    interaction: GuildInteraction,
    { db }: BotContext
): Promise<void> {
    const summaries = await listCodeWords(db, interaction.guildId);
    if (summaries.length === 0) {
        await interaction.editReply(
            "There are no code words yet. Create one with `/code-word create`."
        );
        return;
    }

    const now = new Date();
    const lines = summaries.map((summary) => formatListLine(summary, now));
    await interaction.editReply(fitLines(lines));
}

function formatListLine(
    { codeWord, redeemed }: CodeWordSummary,
    now: Date
): string {
    const redeems =
        codeWord.maximumRedeems == null
            ? `${String(redeemed)} redeemed`
            : `${String(redeemed)}/${String(codeWord.maximumRedeems)} redeemed`;
    const expiry =
        codeWord.validUntil == null
            ? "no expiry"
            : codeWord.validUntil <= now
              ? `expired ${time(codeWord.validUntil, TimestampStyles.RelativeTime)}`
              : `valid until ${formatDate(codeWord.validUntil)}`;
    return `- **${codeWord.redeemPhrase}** · ${codeWord.rewardPool.name} · ${redeems} · ${expiry}`;
}

async function deleteHandler(
    interaction: GuildInteraction,
    { db }: BotContext
): Promise<void> {
    const phrase = interaction.options.getString(Options.PHRASE, true);
    const deleted = await deleteCodeWord(db, interaction.guildId, phrase);
    if (deleted) {
        logger.info("Code word deleted", {
            guild: interaction.guildId,
            user: interaction.user.id,
            phrase,
        });
    }
    await interaction.editReply(
        deleted
            ? `Deleted code word **${phrase}**. Active boosters it handed out keep running until they expire.`
            : "There's no code word with that phrase."
    );
}

/** Shows the date in each viewer's own timezone, plus a relative time. */
function formatDate(date: Date): string {
    return `${time(date, TimestampStyles.LongDateShortTime)} (${time(date, TimestampStyles.RelativeTime)})`;
}
