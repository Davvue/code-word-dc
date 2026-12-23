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
    suggestPoolNames,
    type PoolFailure,
    type PoolSummary,
} from "../rewards/rewardPools.js";
import {
    checkRewardRole,
    type RewardRoleProblem,
} from "../rewards/rewardRoles.js";
import type { BotContext } from "../types/BotContext.js";
import {
    MAX_CHOICE_LENGTH,
    MAX_CHOICES,
    toChoices,
} from "../utils/autocomplete.js";
import { fitLines } from "../utils/fitLines.js";
import {
    formatDuration,
    formatPercent,
    plural,
    truncate,
} from "../utils/format.js";
import { createLogger } from "../utils/logger.js";
import { runSubcommand, type SubcommandHandler } from "../utils/subcommands.js";

const logger = createLogger("pool");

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

const handlers: Record<SubCommands, SubcommandHandler<GuildInteraction>> = {
    [SubCommands.CREATE]: createHandler,
    [SubCommands.DELETE]: deleteHandler,
    [SubCommands.LIST]: listHandler,
    [SubCommands.SHOW]: showHandler,
    [SubCommands.ADD_OPTION]: addOptionHandler,
    [SubCommands.REMOVE_OPTION]: removeOptionHandler,
};

export async function execute(
    interaction: ChatInputCommandInteraction,
    context: BotContext
): Promise<void> {
    // Role checks need the cached guild (always there with the Guilds intent)
    if (!interaction.inCachedGuild()) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await runSubcommand(interaction, context, handlers);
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
        await interaction.respond(toChoices(names));
        return;
    }

    // Options of the pool picked in the same command
    const poolName = interaction.options.getString(Options.POOL) ?? "";
    const options = (await getPool(db, interaction.guildId, poolName))?.options;
    if (options === undefined) {
        await interaction.respond([]);
        return;
    }

    const query = focused.value.trim().toLowerCase();
    const choices = options
        .map((option) => ({
            name: truncate(
                [
                    formatDuration(option.reward.durationMinutes),
                    `weight ${String(option.weight)}`,
                    formatPercent(chanceOf(option, options)),
                    roleName(interaction.guild, option.reward.roleId),
                ].join(" · "),
                MAX_CHOICE_LENGTH
            ),
            value: option.id,
        }))
        .filter((choice) => choice.name.toLowerCase().includes(query))
        .slice(0, MAX_CHOICES);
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
    if (result.ok) {
        logger.info("Pool created", {
            ...actor(interaction),
            pool: result.pool.name,
        });
    }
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
        logger.info("Pool deleted", { ...actor(interaction), pool: name });
        await interaction.editReply(`Deleted pool **${name}**.`);
    } else if (result.reason === "in-use") {
        await interaction.editReply(
            `**${name}** is still used by ${plural(result.codeWords, "code word")}. ` +
                "Delete those first with `/code-word delete`."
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

    const problem = checkRewardRole({
        guild,
        role,
        member: interaction.member,
        bot: guild.members.me,
    });
    if (problem !== null) {
        logger.warn("Refused reward role", {
            ...actor(interaction),
            pool: poolName,
            role: role.id,
            reason: problem.reason,
            permissions:
                problem.reason === "dangerous-permissions"
                    ? problem.permissions.join(",")
                    : undefined,
        });
        await interaction.editReply({
            content: rewardRoleMessage(problem, role, guild),
            allowedMentions: { parse: [] },
        });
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

    const { option } = result;
    logger.info("Reward added", {
        ...actor(interaction),
        pool: poolName,
        option: option.id,
        role: option.reward.roleId,
        minutes: option.reward.durationMinutes,
        weight: option.weight,
    });
    await replyWithPool(interaction, db, poolName, "Added the reward.");
}

async function removeOptionHandler(
    interaction: GuildInteraction,
    { db }: BotContext
): Promise<void> {
    const poolName = interaction.options.getString(Options.POOL, true);
    const optionId = interaction.options.getString(Options.OPTION, true);
    const result = await removeOption(
        db,
        interaction.guildId,
        poolName,
        optionId
    );

    if (result !== null) {
        logger.info("Reward removed", {
            ...actor(interaction),
            pool: poolName,
            option: optionId,
            remaining: result.remaining,
        });
    }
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

    await replyWithPool(interaction, db, poolName, "Removed the reward.");
}

/** Who did something, for audit log entries. */
function actor(interaction: GuildInteraction): { guild: string; user: string } {
    return { guild: interaction.guildId, user: interaction.user.id };
}

/** Replies with `message` followed by the pool's current rewards. */
async function replyWithPool(
    interaction: GuildInteraction,
    db: BotContext["db"],
    poolName: string,
    message: string
): Promise<void> {
    const summary = await getPool(db, interaction.guildId, poolName);
    const details =
        summary === null ? "" : `\n\n${formatPool(interaction.guild, summary)}`;
    await interaction.editReply({
        content: message + details,
        allowedMentions: { parse: [] },
    });
}

/** Explains why a role can't be a reward, in reply to `/pool add-option`. */
function rewardRoleMessage(
    problem: RewardRoleProblem,
    role: Role,
    guild: Guild
): string {
    switch (problem.reason) {
        case "everyone":
            return "@everyone can't be used as a reward.";
        case "managed":
            return `**${role.name}** is managed by an integration or bot and can't be assigned.`;
        case "dangerous-permissions":
            return (
                `**${role.name}** has moderation or admin permissions ` +
                `(${problem.permissions.map(formatPermission).join(", ")}). ` +
                "Everyone who redeems a code word would get them, so it can't be a reward."
            );
        case "member-missing-manage-roles":
            return "You need the **Manage Roles** permission to use roles as rewards.";
        case "member-role-too-low":
            return `Your highest role must be above **${role.name}** to use it as a reward.`;
        case "bot-unknown":
            return "I couldn't check my own permissions. Please try again.";
        case "bot-missing-manage-roles":
            return "I need the **Manage Roles** permission to hand out roles.";
        case "bot-role-too-low": {
            const myRole = guild.members.me?.roles.highest.name ?? "my role";
            return (
                `My role is below **${role.name}**, so I can't assign it. ` +
                `Move **${myRole}** above it in Server Settings → Roles.`
            );
        }
        default: {
            const unhandled: never = problem;
            throw new Error(`Unhandled problem ${JSON.stringify(unhandled)}`);
        }
    }
}

/** "BanMembers" → "Ban Members" */
function formatPermission(permission: string): string {
    return permission.replace(/(?<=[a-z])(?=[A-Z])/g, " ");
}

function formatPool(
    guild: Guild,
    { pool, options, codeWords }: PoolSummary
): string {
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
