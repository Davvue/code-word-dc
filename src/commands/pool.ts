import {
    type AutocompleteInteraction,
    type ChatInputCommandInteraction,
    type Guild,
    InteractionContextType,
    MessageFlags,
    PermissionFlagsBits,
    type Role,
    SlashCommandBuilder,
} from "discord.js";
import { suggestPoolNames } from "../rewards/codeWords.js";
import {
    addOption,
    chanceOf,
    createPool,
    deletePool,
    getPool,
    listPools,
    MAX_POOL_NAME_LENGTH,
    MAX_WEIGHT,
    removeOption,
    type PoolFailure,
    type PoolSummary,
} from "../rewards/rewardPools.js";
import type { BotContext } from "../types/BotContext.js";
import { fitLines } from "../utils/fitLines.js";
import { formatDuration } from "../utils/formatDuration.js";

enum SubCommands {
    CREATE = "create",
    DELETE = "delete",
    LIST = "list",
    SHOW = "show",
    ADD_OPTION = "add-option",
    REMOVE_OPTION = "remove-option",
}

// Discord only allows lowercase option names
enum Options {
    NAME = "name",
    POOL = "pool",
    WEIGHT = "weight",
    MINUTES = "minutes",
    ROLE = "role",
    OPTION = "option",
}

/** One year; longer boosters are almost certainly a typo. */
const MAX_MINUTES = 365 * 24 * 60;
/** Discord limits autocomplete choice names to 100 characters. */
const MAX_CHOICE_NAME = 100;

export const data = new SlashCommandBuilder()
    .setName("pool")
    .setDescription("Manage reward pools")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((b) =>
        b
            .setName(SubCommands.CREATE)
            .setDescription("Create a new reward pool")
            .addStringOption((o) =>
                o
                    .setName(Options.NAME)
                    .setDescription("Name of the pool, e.g. XP booster")
                    .setRequired(true)
                    .setMaxLength(MAX_POOL_NAME_LENGTH)
            )
    )
    .addSubcommand((b) =>
        b
            .setName(SubCommands.DELETE)
            .setDescription("Delete a reward pool that no code word uses")
            .addStringOption((o) => poolOption(o))
    )
    .addSubcommand((b) =>
        b.setName(SubCommands.LIST).setDescription("List all reward pools")
    )
    .addSubcommand((b) =>
        b
            .setName(SubCommands.SHOW)
            .setDescription("Show a pool's rewards and their chances")
            .addStringOption((o) => poolOption(o))
    )
    .addSubcommand((b) =>
        b
            .setName(SubCommands.ADD_OPTION)
            .setDescription("Add a timed role reward to a pool")
            .addStringOption((o) => poolOption(o))
            .addIntegerOption((o) =>
                o
                    .setName(Options.WEIGHT)
                    .setDescription(
                        "Relative chance, e.g. 80 / 15 / 5 (doesn't need to add up to 100)"
                    )
                    .setRequired(true)
                    .setMinValue(1)
                    .setMaxValue(MAX_WEIGHT)
            )
            .addIntegerOption((o) =>
                o
                    .setName(Options.MINUTES)
                    .setDescription("How long the role is kept, in minutes")
                    .setRequired(true)
                    .setMinValue(1)
                    .setMaxValue(MAX_MINUTES)
            )
            .addRoleOption((o) =>
                o
                    .setName(Options.ROLE)
                    .setDescription("The role to grant")
                    .setRequired(true)
            )
    )
    .addSubcommand((b) =>
        b
            .setName(SubCommands.REMOVE_OPTION)
            .setDescription("Remove a reward from a pool")
            .addStringOption((o) => poolOption(o))
            .addStringOption((o) =>
                o
                    .setName(Options.OPTION)
                    .setDescription("The reward to remove")
                    .setRequired(true)
                    .setAutocomplete(true)
            )
    );

function poolOption<
    T extends {
        setName(name: string): T;
        setDescription(description: string): T;
        setRequired(required: boolean): T;
        setAutocomplete(autocomplete: boolean): T;
    },
>(option: T): T {
    return option
        .setName(Options.POOL)
        .setDescription("The reward pool")
        .setRequired(true)
        .setAutocomplete(true);
}

type GuildInteraction = ChatInputCommandInteraction<"cached">;
type Handler = (
    interaction: GuildInteraction,
    context: BotContext
) => Promise<void>;

const handlers: Record<SubCommands, Handler> = {
    [SubCommands.CREATE]: createHandler,
    [SubCommands.DELETE]: deleteHandler,
    [SubCommands.LIST]: listHandler,
    [SubCommands.SHOW]: showHandler,
    [SubCommands.ADD_OPTION]: addOptionHandler,
    [SubCommands.REMOVE_OPTION]: removeOptionHandler,
};

function isSubCommand(value: string): value is SubCommands {
    return Object.values<string>(SubCommands).includes(value);
}

export async function execute(
    interaction: ChatInputCommandInteraction,
    context: BotContext
): Promise<void> {
    // Role checks need the cached guild (always there with the Guilds intent)
    if (!interaction.inCachedGuild()) return;

    const subcommand = interaction.options.getSubcommand(true);
    if (!isSubCommand(subcommand)) {
        throw new Error(`Unknown subcommand /pool ${subcommand}`);
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await handlers[subcommand](interaction, context);
}

export async function autocomplete(
    interaction: AutocompleteInteraction,
    { db }: BotContext
): Promise<void> {
    if (!interaction.inCachedGuild()) return;
    const focused = interaction.options.getFocused(true);

    if (focused.name === (Options.POOL as string)) {
        const names = await suggestPoolNames(
            db,
            interaction.guildId,
            focused.value
        );
        await interaction.respond(names.map((name) => ({ name, value: name })));
        return;
    }

    // Options of the pool picked in the same command
    const poolName = interaction.options.getString(Options.POOL) ?? "";
    const summary = await getPool(db, interaction.guildId, poolName);
    const query = focused.value.trim().toLowerCase();
    const choices = (summary?.options ?? [])
        .map((option) => ({
            name: truncate(
                [
                    formatDuration(option.reward.durationMinutes),
                    `weight ${String(option.weight)}`,
                    formatPercent(chanceOf(option, summary?.options ?? [])),
                    roleName(interaction.guild, option.reward.roleId),
                ].join(" · "),
                MAX_CHOICE_NAME
            ),
            value: option.id,
        }))
        .filter((choice) => choice.name.toLowerCase().includes(query))
        .slice(0, 25);
    await interaction.respond(choices);
}

async function createHandler(
    interaction: GuildInteraction,
    { db }: BotContext
): Promise<void> {
    const result = await createPool(
        db,
        interaction.guildId,
        interaction.options.getString(Options.NAME, true)
    );
    await interaction.editReply(
        result.ok
            ? `Created pool **${result.pool.name}**. ` +
                  "Add rewards with `/pool add-option`."
            : poolFailureMessages[result.reason]
    );
}

async function deleteHandler(
    interaction: GuildInteraction,
    { db }: BotContext
): Promise<void> {
    const name = interaction.options.getString(Options.POOL, true);
    const result = await deletePool(db, interaction.guildId, name);

    if (result.ok) {
        await interaction.editReply(`Deleted pool **${name}**.`);
    } else if (result.reason === "in-use") {
        await interaction.editReply(
            `**${name}** is still used by ${plural(result.codeWords, "code word")}. ` +
                "Delete those first with `/codeword delete`."
        );
    } else {
        await interaction.editReply(poolFailureMessages[result.reason]);
    }
}

async function listHandler(
    interaction: GuildInteraction,
    { db }: BotContext
): Promise<void> {
    const pools = await listPools(db, interaction.guildId);
    if (pools.length === 0) {
        await interaction.editReply(
            "There are no reward pools yet. Create one with `/pool create`."
        );
        return;
    }

    const lines = pools.map(
        ({ pool, options, codeWords }) =>
            `- **${pool.name}** · ${plural(options.length, "reward")} · ` +
            `used by ${plural(codeWords, "code word")}`
    );
    await interaction.editReply(fitLines(lines));
}

async function showHandler(
    interaction: GuildInteraction,
    { db }: BotContext
): Promise<void> {
    const summary = await getPool(
        db,
        interaction.guildId,
        interaction.options.getString(Options.POOL, true)
    );
    await interaction.editReply({
        content:
            summary === null
                ? poolFailureMessages["unknown-pool"]
                : formatPool(interaction.guild, summary),
        allowedMentions: { parse: [] },
    });
}

async function addOptionHandler(
    interaction: GuildInteraction,
    { db }: BotContext
): Promise<void> {
    const { options, guild } = interaction;
    const poolName = options.getString(Options.POOL, true);
    const role = options.getRole(Options.ROLE, true);

    const problem = checkRole(guild, role);
    if (problem !== null) {
        await interaction.editReply(problem);
        return;
    }

    const result = await addOption(db, interaction.guildId, poolName, {
        weight: options.getInteger(Options.WEIGHT, true),
        reward: {
            type: "timedRole",
            roleId: role.id,
            durationMinutes: options.getInteger(Options.MINUTES, true),
        },
    });
    if (!result.ok) {
        await interaction.editReply(poolFailureMessages[result.reason]);
        return;
    }

    const summary = await getPool(db, interaction.guildId, poolName);
    await interaction.editReply({
        content:
            "Added the reward.\n\n" +
            (summary === null ? "" : formatPool(guild, summary)),
        allowedMentions: { parse: [] },
    });
}

async function removeOptionHandler(
    interaction: GuildInteraction,
    { db }: BotContext
): Promise<void> {
    const poolName = interaction.options.getString(Options.POOL, true);
    const result = await removeOption(
        db,
        interaction.guildId,
        poolName,
        interaction.options.getString(Options.OPTION, true)
    );

    if (result === null) {
        await interaction.editReply(
            "There's no such reward in that pool. Pick one from the suggestions."
        );
        return;
    }
    if (result.remaining === 0) {
        await interaction.editReply(
            `Removed the reward. **${poolName}** is now empty, so code words ` +
                "using it can't be redeemed until you add a reward again."
        );
        return;
    }

    const summary = await getPool(db, interaction.guildId, poolName);
    await interaction.editReply({
        content:
            "Removed the reward.\n\n" +
            (summary === null ? "" : formatPool(interaction.guild, summary)),
        allowedMentions: { parse: [] },
    });
}

/**
 * Catches roles the bot can't hand out now, instead of when a viewer
 * redeems. Returns a message explaining the problem, or null if it's fine.
 */
function checkRole(guild: Guild, role: Role): string | null {
    if (role.id === guild.id) return "@everyone can't be used as a reward.";
    if (role.managed) {
        return `${role.name} is managed by an integration or bot and can't be assigned.`;
    }

    const me = guild.members.me;
    if (me === null)
        return "I couldn't check my own permissions. Please try again.";
    if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) {
        return "I need the **Manage Roles** permission to hand out roles.";
    }
    if (me.roles.highest.comparePositionTo(role) <= 0) {
        return (
            `My role is below **${role.name}**, so I can't assign it. ` +
            `Move **${me.roles.highest.name}** above it in Server Settings → Roles.`
        );
    }
    return null;
}

function formatPool(guild: Guild, { pool, options, codeWords }: PoolSummary) {
    const header = `**${pool.name}** · used by ${plural(codeWords, "code word")}`;
    if (options.length === 0) {
        return `${header}\nNo rewards yet. Add one with \`/pool add-option\`.`;
    }

    const lines = options.map((option) => {
        const { roleId, durationMinutes } = option.reward;
        const role = guild.roles.cache.has(roleId)
            ? `<@&${roleId}>`
            : "⚠️ deleted role";
        return (
            `- **${formatDuration(durationMinutes)}** · ${role} · ` +
            `weight ${String(option.weight)} · ` +
            `**${formatPercent(chanceOf(option, options))}**`
        );
    });
    return fitLines([header, ...lines]);
}

const poolFailureMessages: Record<PoolFailure, string> = {
    "unknown-pool":
        "There's no reward pool with that name. Pick one from the suggestions.",
    "empty-name": "The pool name can't be empty.",
    "name-too-long": `The pool name can be at most ${String(MAX_POOL_NAME_LENGTH)} characters long.`,
    "duplicate-name": "A pool with that name already exists.",
};

function roleName(guild: Guild, roleId: string): string {
    return guild.roles.cache.get(roleId)?.name ?? "deleted role";
}

/** 0.8 → "80%", 1/3 → "33.3%" */
function formatPercent(chance: number): string {
    return `${String(Number((chance * 100).toFixed(1)))}%`;
}

function plural(count: number, noun: string): string {
    return `${String(count)} ${noun}${count === 1 ? "" : "s"}`;
}

function truncate(text: string, max: number): string {
    return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}
