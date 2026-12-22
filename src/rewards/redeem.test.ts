import "reflect-metadata";
import { afterEach, beforeEach, describe, expect, it } from "@jest/globals";
import type { DataSource } from "typeorm";
import { initDatabase } from "../db/dataSource.js";
import {
    CodeWord,
    Redemption,
    RewardOption,
    RewardPool,
    RoleGrant,
} from "../db/entities/index.js";
import { redeem, type ApplyReward, type GrantedReward } from "./redeem.js";

const GUILD = "100000000000000001";
const ALICE = "200000000000000001";
const BOB = "200000000000000002";
const ROLE = "300000000000000001";
const NOW = new Date("2026-12-22T18:00:00Z");
const HOUR = 60 * 60_000;

describe("redeem", () => {
    let db: DataSource;
    let applied: GrantedReward[];
    const apply: ApplyReward = (granted) => {
        applied.push(granted);
        return Promise.resolve();
    };

    beforeEach(async () => {
        db = await initDatabase(":memory:");
        applied = [];
    });

    afterEach(async () => {
        await db.destroy();
    });

    async function createCodeWord(
        overrides: Partial<CodeWord> = {}
    ): Promise<CodeWord> {
        const pool = await db
            .getRepository(RewardPool)
            .save({ guildId: GUILD, name: "XP booster" });
        // Deliberately out of order: redeem sorts by weight, so rolls map
        // 0–79 → 1h, 80–94 → 2h, 95–99 → 3h regardless of insertion order
        await db.getRepository(RewardOption).save(
            [
                { weight: 5, durationMinutes: 180 },
                { weight: 80, durationMinutes: 60 },
                { weight: 15, durationMinutes: 120 },
            ].map(({ weight, durationMinutes }) => ({
                rewardPool: pool,
                weight,
                reward: {
                    type: "timedRole" as const,
                    roleId: ROLE,
                    durationMinutes,
                },
            }))
        );
        return db.getRepository(CodeWord).save({
            guildId: GUILD,
            redeemPhrase: "open sesame",
            rewardPool: pool,
            ...overrides,
        });
    }

    function redeemAs(
        userId: string,
        phrase = "open sesame",
        roll = 0,
        now = NOW
    ) {
        return redeem(db, { guildId: GUILD, userId, phrase }, apply, {
            now,
            random: () => roll,
        });
    }

    it("grants the drawn reward and records it", async () => {
        await createCodeWord();

        const result = await redeemAs(ALICE, "open sesame", 85);

        const expiresAt = new Date(NOW.getTime() + 2 * HOUR);
        expect(result).toEqual({
            ok: true,
            granted: {
                type: "timedRole",
                roleId: ROLE,
                durationMinutes: 120,
                expiresAt,
            },
        });
        expect(applied).toHaveLength(1);
        expect(await db.getRepository(Redemption).count()).toBe(1);
        const grant = await db.getRepository(RoleGrant).findOneByOrFail({
            userId: ALICE,
        });
        expect(grant.expiresAt).toEqual(expiresAt);
    });

    it("matches phrases case-insensitively and ignoring spacing", async () => {
        await createCodeWord();

        const result = await redeemAs(ALICE, "  Open   SESAME ");

        expect(result.ok).toBe(true);
    });

    it("rejects unknown phrases", async () => {
        await createCodeWord();

        expect(await redeemAs(ALICE, "close sesame")).toEqual({
            ok: false,
            reason: "unknown",
        });
    });

    it("rejects code words from another guild", async () => {
        await createCodeWord({ guildId: "999999999999999999" });

        expect(await redeemAs(ALICE)).toEqual({ ok: false, reason: "unknown" });
    });

    it("rejects expired code words", async () => {
        await createCodeWord({ validUntil: NOW });

        expect(await redeemAs(ALICE)).toEqual({ ok: false, reason: "expired" });
    });

    it("allows one redemption per user", async () => {
        await createCodeWord();
        await redeemAs(ALICE);

        expect(await redeemAs(ALICE)).toEqual({
            ok: false,
            reason: "already-redeemed",
        });
    });

    it("stops at the maximum number of redeems", async () => {
        await createCodeWord({ maximumRedeems: 1 });
        await redeemAs(ALICE);

        expect(await redeemAs(BOB)).toEqual({ ok: false, reason: "exhausted" });
    });

    it("rejects code words whose pool has no options", async () => {
        const codeWord = await createCodeWord();
        await db
            .getRepository(RewardOption)
            .delete({ rewardPool: { id: codeWord.rewardPool.id } });

        expect(await redeemAs(ALICE)).toEqual({
            ok: false,
            reason: "empty-pool",
        });
    });

    it("adds time on top of an active booster", async () => {
        await createCodeWord();
        await createCodeWordFor("second word");
        await redeemAs(ALICE); // 1h, until NOW + 1h

        const later = new Date(NOW.getTime() + 30 * 60_000);
        const result = await redeemAs(ALICE, "second word", 0, later);

        // 30 min left + 1h new = until NOW + 2h, still one row
        expect(result.ok && result.granted.expiresAt).toEqual(
            new Date(NOW.getTime() + 2 * HOUR)
        );
        expect(await db.getRepository(RoleGrant).count()).toBe(1);
    });

    it("starts fresh once the old booster has expired", async () => {
        await createCodeWord();
        await createCodeWordFor("second word");
        await redeemAs(ALICE);

        const later = new Date(NOW.getTime() + 5 * HOUR);
        const result = await redeemAs(ALICE, "second word", 0, later);

        expect(result.ok && result.granted.expiresAt).toEqual(
            new Date(later.getTime() + HOUR)
        );
    });

    it("rolls back when applying the reward fails", async () => {
        await createCodeWord();

        await expect(
            redeem(
                db,
                { guildId: GUILD, userId: ALICE, phrase: "open sesame" },
                () => Promise.reject(new Error("Missing Permissions")),
                { now: NOW }
            )
        ).rejects.toThrow("Missing Permissions");

        expect(await db.getRepository(Redemption).count()).toBe(0);
        expect(await db.getRepository(RoleGrant).count()).toBe(0);
        // ...so the user can try again
        expect((await redeemAs(ALICE)).ok).toBe(true);
    });

    it("hands out the last slot only once under concurrent redeems", async () => {
        await createCodeWord({ maximumRedeems: 1 });

        const results = await Promise.all([redeemAs(ALICE), redeemAs(BOB)]);

        expect(results.filter((r) => r.ok)).toHaveLength(1);
        expect(results).toContainEqual({ ok: false, reason: "exhausted" });
        expect(await db.getRepository(Redemption).count()).toBe(1);
    });

    async function createCodeWordFor(phrase: string): Promise<void> {
        const pool = await db
            .getRepository(RewardPool)
            .findOneByOrFail({ guildId: GUILD });
        await db
            .getRepository(CodeWord)
            .save({ guildId: GUILD, redeemPhrase: phrase, rewardPool: pool });
    }
});
