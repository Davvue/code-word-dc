import { describe, expect, it } from "@jest/globals";
import {
    PermissionFlagsBits,
    PermissionsBitField,
    type PermissionResolvable,
} from "discord.js";
import {
    checkRewardRole,
    compareRoles,
    type MemberInfo,
    type RewardRoleCheck,
    type RoleInfo,
} from "./rewardRoles.js";

const GUILD = "100000000000000001";
const OWNER = "200000000000000001";
const MOD = "200000000000000002";
const BOT = "200000000000000003";

function role(
    id: string,
    position: number,
    permissions: PermissionResolvable = 0n,
    managed = false
): RoleInfo {
    return {
        id,
        position,
        managed,
        permissions: new PermissionsBitField(permissions),
    };
}

function member(
    id: string,
    highest: RoleInfo,
    permissions: PermissionResolvable = PermissionFlagsBits.ManageRoles
): MemberInfo {
    return {
        id,
        permissions: new PermissionsBitField(permissions),
        roles: { highest },
    };
}

const BOOSTER = role("300000000000000001", 5);
const BOT_ROLE = role("300000000000000002", 10);
const MOD_ROLE = role("300000000000000003", 8);

function check(overrides: Partial<RewardRoleCheck> = {}) {
    return checkRewardRole({
        guild: { id: GUILD, ownerId: OWNER },
        role: BOOSTER,
        member: member(MOD, MOD_ROLE),
        bot: member(BOT, BOT_ROLE),
        ...overrides,
    });
}

describe("checkRewardRole", () => {
    it("accepts a plain role below the member and the bot", () => {
        expect(check()).toBeNull();
    });

    it("refuses @everyone", () => {
        expect(check({ role: role(GUILD, 0) })).toEqual({
            reason: "everyone",
        });
    });

    it("refuses roles managed by an integration", () => {
        expect(
            check({ role: role("300000000000000009", 5, 0n, true) })
        ).toEqual({ reason: "managed" });
    });

    it("refuses roles with dangerous permissions", () => {
        const risky = role(
            "300000000000000009",
            5,
            PermissionFlagsBits.BanMembers |
                PermissionFlagsBits.SendMessages |
                PermissionFlagsBits.ManageRoles
        );

        expect(check({ role: risky })).toEqual({
            reason: "dangerous-permissions",
            permissions: ["ManageRoles", "BanMembers"],
        });
    });

    it("names only Administrator for admin roles", () => {
        const admin = role(
            "300000000000000009",
            5,
            PermissionFlagsBits.Administrator
        );

        expect(check({ role: admin })).toEqual({
            reason: "dangerous-permissions",
            permissions: ["Administrator"],
        });
    });

    it("needs the member to have Manage Roles", () => {
        expect(
            check({
                member: member(MOD, MOD_ROLE, PermissionFlagsBits.ManageGuild),
            })
        ).toEqual({ reason: "member-missing-manage-roles" });
    });

    it("needs the member's highest role above the reward role", () => {
        expect(
            check({ member: member(MOD, role("300000000000000009", 3)) })
        ).toEqual({ reason: "member-role-too-low" });
        expect(check({ member: member(MOD, BOOSTER) })).toEqual({
            reason: "member-role-too-low",
        });
    });

    it("applies the hierarchy to administrators too", () => {
        const lowAdmin = member(
            MOD,
            role("300000000000000009", 3),
            PermissionFlagsBits.Administrator
        );

        expect(check({ member: lowAdmin })).toEqual({
            reason: "member-role-too-low",
        });
    });

    it("lets the server owner add any assignable role", () => {
        const owner = member(OWNER, role(GUILD, 0), 0n);

        expect(check({ member: owner })).toBeNull();
    });

    it("needs the bot to be able to assign the role", () => {
        expect(check({ bot: null })).toEqual({ reason: "bot-unknown" });
        expect(check({ bot: member(BOT, BOT_ROLE, 0n) })).toEqual({
            reason: "bot-missing-manage-roles",
        });
        expect(
            check({ bot: member(BOT, role("300000000000000009", 4)) })
        ).toEqual({ reason: "bot-role-too-low" });
    });
});

describe("compareRoles", () => {
    it("compares by position", () => {
        expect(compareRoles(BOT_ROLE, BOOSTER)).toBeGreaterThan(0);
        expect(compareRoles(BOOSTER, BOT_ROLE)).toBeLessThan(0);
    });

    it("puts the older role higher when positions tie", () => {
        const older = role("300000000000000001", 5);
        const newer = role("300000000000000002", 5);

        expect(compareRoles(older, newer)).toBeGreaterThan(0);
        expect(compareRoles(newer, older)).toBeLessThan(0);
        expect(compareRoles(older, older)).toBe(0);
    });
});
