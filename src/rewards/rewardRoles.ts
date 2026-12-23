import {
    PermissionFlagsBits,
    type PermissionsBitField,
    type PermissionsString,
} from "discord.js";

/**
 * Permissions a reward role must not have: every viewer who redeems a code
 * word gets the role, so these would hand out moderation or admin powers.
 */
export const DANGEROUS_PERMISSIONS: readonly PermissionsString[] = [
    "Administrator",
    "ManageGuild",
    "ManageRoles",
    "ManageChannels",
    "ManageWebhooks",
    "ManageGuildExpressions",
    "ManageEvents",
    "ManageMessages",
    "ManageThreads",
    "ManageNicknames",
    "KickMembers",
    "BanMembers",
    "ModerateMembers",
    "MentionEveryone",
    "ViewAuditLog",
];

// The parts of discord.js' Guild, Role and GuildMember the check needs, so
// it can be tested without a Discord client.
export interface RoleInfo {
    id: string;
    position: number;
    managed: boolean;
    permissions: Readonly<PermissionsBitField>;
}

export interface MemberInfo {
    id: string;
    permissions: Readonly<PermissionsBitField>;
    roles: { highest: RoleInfo };
}

export interface RewardRoleCheck {
    guild: { id: string; ownerId: string };
    /** The role to hand out as a reward. */
    role: RoleInfo;
    /** The member adding the reward. */
    member: MemberInfo;
    /** The bot's own member, null if it isn't cached. */
    bot: MemberInfo | null;
}

export type RewardRoleProblem =
    | { reason: "everyone" }
    | { reason: "managed" }
    | { reason: "dangerous-permissions"; permissions: PermissionsString[] }
    | { reason: "member-missing-manage-roles" }
    | { reason: "member-role-too-low" }
    | { reason: "bot-unknown" }
    | { reason: "bot-missing-manage-roles" }
    | { reason: "bot-role-too-low" };

/**
 * Checks that `role` can safely be added to a reward pool by `member`.
 *
 * Adding a reward lets the member hand the role to anyone, themselves
 * included, by creating and redeeming a code word. So, like assigning a role
 * in Discord, it needs Manage Roles and a highest role above it (unless the
 * member owns the server). The bot must be able to assign it too, which is
 * checked now rather than when a viewer redeems.
 *
 * Returns the first problem found, or null if the role is fine.
 */
export function checkRewardRole({
    guild,
    role,
    member,
    bot,
}: RewardRoleCheck): RewardRoleProblem | null {
    if (role.id === guild.id) return { reason: "everyone" };
    if (role.managed) return { reason: "managed" };

    const permissions = DANGEROUS_PERMISSIONS.filter((permission) =>
        // Without the admin shortcut, so only the role's own flags count
        role.permissions.has(permission, false)
    );
    if (permissions.length > 0) {
        return { reason: "dangerous-permissions", permissions };
    }

    if (member.id !== guild.ownerId) {
        if (!member.permissions.has(PermissionFlagsBits.ManageRoles)) {
            return { reason: "member-missing-manage-roles" };
        }
        if (compareRoles(member.roles.highest, role) <= 0) {
            return { reason: "member-role-too-low" };
        }
    }

    if (bot === null) return { reason: "bot-unknown" };
    if (!bot.permissions.has(PermissionFlagsBits.ManageRoles)) {
        return { reason: "bot-missing-manage-roles" };
    }
    if (compareRoles(bot.roles.highest, role) <= 0) {
        return { reason: "bot-role-too-low" };
    }
    return null;
}

/**
 * Positive if `a` is above `b` in the role list, 0 if they're the same role.
 * Like Discord, breaks ties in position by putting the older role (lower
 * id) higher. Same as discord.js' `Role.comparePositions`.
 */
export function compareRoles(
    a: Pick<RoleInfo, "id" | "position">,
    b: Pick<RoleInfo, "id" | "position">
): number {
    if (a.position !== b.position) return a.position - b.position;
    return Math.sign(Number(BigInt(b.id) - BigInt(a.id)));
}
