import "reflect-metadata";
import { afterEach, beforeEach, describe, expect, it } from "@jest/globals";
import type { DataSource } from "typeorm";
import { initDatabase } from "../db/dataSource.js";
import { CodeWord, RewardOption, RewardPool } from "../db/entities/index.js";
import {
    addOption,
    chanceOf,
    createPool,
    deletePool,
    getPool,
    listPools,
    removeOption,
    sortOptions,
} from "./rewardPools.js";

const GUILD = "100000000000000001";
const OTHER_GUILD = "100000000000000002";
const ROLE = "300000000000000001";

function timedRole(durationMinutes: number) {
    return { type: "timedRole" as const, roleId: ROLE, durationMinutes };
}

describe("reward pools", () => {
    let db: DataSource;

    beforeEach(async () => {
        db = await initDatabase(":memory:");
    });

    afterEach(async () => {
        await db.destroy();
    });

    async function boosterPool(): Promise<void> {
        await createPool(db, GUILD, "XP booster");
        for (const [weight, minutes] of [
            [5, 180],
            [80, 60],
            [15, 120],
        ] as const) {
            await addOption(db, GUILD, "XP booster", {
                weight,
                reward: timedRole(minutes),
            });
        }
    }

    describe("createPool", () => {
        it("creates a pool with a trimmed name", async () => {
            const result = await createPool(db, GUILD, "  XP booster ");

            expect(result.ok && result.pool.name).toBe("XP booster");
        });

        it.each([
            ["   ", "empty-name"],
            ["x".repeat(101), "name-too-long"],
        ])("rejects %j", async (name, reason) => {
            expect(await createPool(db, GUILD, name)).toEqual({
                ok: false,
                reason,
            });
        });

        it("rejects duplicate names per guild only", async () => {
            await createPool(db, GUILD, "XP booster");

            expect(await createPool(db, GUILD, "XP booster")).toEqual({
                ok: false,
                reason: "duplicate-name",
            });
            expect((await createPool(db, OTHER_GUILD, "XP booster")).ok).toBe(
                true
            );
        });
    });

    describe("options", () => {
        it("shows options sorted like the draw, with chances", async () => {
            await boosterPool();

            const summary = await getPool(db, GUILD, "XP booster");

            const options = summary?.options ?? [];
            expect(
                options.map((o) => [
                    o.reward.durationMinutes,
                    chanceOf(o, options),
                ])
            ).toEqual([
                [60, 0.8],
                [120, 0.15],
                [180, 0.05],
            ]);
        });

        it("rejects options for unknown pools", async () => {
            expect(
                await addOption(db, GUILD, "Nope", {
                    weight: 1,
                    reward: timedRole(60),
                })
            ).toEqual({ ok: false, reason: "unknown-pool" });
        });

        it("refuses invalid weights", async () => {
            await createPool(db, GUILD, "XP booster");

            for (const weight of [0, -1, 1.5, 1_000_001]) {
                await expect(
                    addOption(db, GUILD, "XP booster", {
                        weight,
                        reward: timedRole(60),
                    })
                ).rejects.toThrow(RangeError);
            }
        });

        it("removes an option and reports what's left", async () => {
            await boosterPool();
            const [first] =
                (await getPool(db, GUILD, "XP booster"))?.options ?? [];
            if (first === undefined) throw new Error("setup failed");

            expect(
                await removeOption(db, GUILD, "XP booster", first.id)
            ).toEqual({ remaining: 2 });
        });

        it("only removes options of the named pool and guild", async () => {
            await boosterPool();
            await createPool(db, GUILD, "Other");
            const [first] =
                (await getPool(db, GUILD, "XP booster"))?.options ?? [];
            if (first === undefined) throw new Error("setup failed");

            expect(await removeOption(db, GUILD, "Other", first.id)).toBeNull();
            expect(
                await removeOption(db, OTHER_GUILD, "XP booster", first.id)
            ).toBeNull();
            expect(await db.getRepository(RewardOption).count()).toBe(3);
        });
    });

    describe("deletePool", () => {
        it("deletes an unused pool with its options", async () => {
            await boosterPool();

            expect(await deletePool(db, GUILD, "XP booster")).toEqual({
                ok: true,
            });
            expect(await db.getRepository(RewardPool).count()).toBe(0);
            expect(await db.getRepository(RewardOption).count()).toBe(0);
        });

        it("refuses while code words use it", async () => {
            await boosterPool();
            const pool = await db
                .getRepository(RewardPool)
                .findOneByOrFail({ guildId: GUILD });
            await db.getRepository(CodeWord).save({
                guildId: GUILD,
                redeemPhrase: "open sesame",
                rewardPool: pool,
            });

            expect(await deletePool(db, GUILD, "XP booster")).toEqual({
                ok: false,
                reason: "in-use",
                codeWords: 1,
            });
        });

        it("reports unknown pools", async () => {
            expect(await deletePool(db, GUILD, "Nope")).toEqual({
                ok: false,
                reason: "unknown-pool",
            });
        });
    });

    it("lists a guild's pools alphabetically with counts", async () => {
        await boosterPool();
        await createPool(db, GUILD, "Another");
        await createPool(db, OTHER_GUILD, "Elsewhere");

        const pools = await listPools(db, GUILD);

        expect(
            pools.map((p) => [p.pool.name, p.options.length, p.codeWords])
        ).toEqual([
            ["Another", 0, 0],
            ["XP booster", 3, 0],
        ]);
    });

    it("counts the code words using each pool", async () => {
        await boosterPool();
        await createPool(db, GUILD, "Another");
        const pool = await db
            .getRepository(RewardPool)
            .findOneByOrFail({ guildId: GUILD, name: "XP booster" });
        for (const redeemPhrase of ["open sesame", "secret word"]) {
            await db
                .getRepository(CodeWord)
                .save({ guildId: GUILD, redeemPhrase, rewardPool: pool });
        }

        const pools = await listPools(db, GUILD);

        expect(pools.map((p) => [p.pool.name, p.codeWords])).toEqual([
            ["Another", 0],
            ["XP booster", 2],
        ]);
    });

    it("sorts options by weight, then id", () => {
        const sorted = sortOptions([
            { id: "b", weight: 5 },
            { id: "c", weight: 80 },
            { id: "a", weight: 5 },
        ]);

        expect(sorted.map((o) => o.id)).toEqual(["c", "a", "b"]);
    });
});
