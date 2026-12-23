import "reflect-metadata";
import { afterEach, beforeEach, describe, expect, it } from "@jest/globals";
import type { DataSource } from "typeorm";
import { initDatabase } from "../db/dataSource.js";
import { CodeWord, Redemption, RewardPool } from "../db/entities/index.js";
import {
    createCodeWord,
    deleteCodeWord,
    listCodeWords,
    suggestPhrases,
} from "./codeWords.js";
import { suggestPoolNames } from "./rewardPools.js";

const GUILD = "100000000000000001";
const OTHER_GUILD = "100000000000000002";
const NOW = new Date("2026-12-23T12:00:00Z");

describe("code words", () => {
    let db: DataSource;

    beforeEach(async () => {
        db = await initDatabase(":memory:");
        await db.getRepository(RewardPool).save([
            { guildId: GUILD, name: "XP booster" },
            { guildId: GUILD, name: "Mega booster" },
            { guildId: OTHER_GUILD, name: "Elsewhere" },
        ]);
    });

    afterEach(async () => {
        await db.destroy();
    });

    function create(
        input: Partial<Parameters<typeof createCodeWord>[1]> = {},
        random?: (max: number) => number
    ) {
        return createCodeWord(
            db,
            {
                guildId: GUILD,
                poolName: "XP booster",
                phrase: "open sesame",
                ...input,
            },
            { now: NOW, ...(random && { random }) }
        );
    }

    describe("createCodeWord", () => {
        it("creates a code word with all settings", async () => {
            const validUntil = new Date("2026-12-24T20:00:00Z");

            const result = await create({
                phrase: "  Open   SESAME ",
                maximumRedeems: 10,
                validUntil,
            });

            expect(result.ok).toBe(true);
            const saved = await db.getRepository(CodeWord).findOneOrFail({
                where: { guildId: GUILD },
                relations: { rewardPool: true },
            });
            expect(saved).toMatchObject({
                redeemPhrase: "open sesame",
                maximumRedeems: 10,
                validUntil,
                rewardPool: { name: "XP booster" },
            });
        });

        it("generates a phrase when none is given", async () => {
            const result = await create({ phrase: null }, () => 0);

            expect(result.ok && result.codeWord.redeemPhrase).toBe(
                "ancient alchemist amulet"
            );
        });

        it("tries another phrase when the generated one is taken", async () => {
            await create({ phrase: "ancient alchemist amulet" });
            const rolls = [0, 0, 0, 1, 1, 1];

            const result = await create(
                { phrase: null },
                () => rolls.shift() ?? 0
            );

            expect(result.ok && result.codeWord.redeemPhrase).toBe(
                "blessed archer arcade"
            );
        });

        it("gives up when every generated phrase is taken", async () => {
            await create({ phrase: "ancient alchemist amulet" });

            expect(await create({ phrase: null }, () => 0)).toEqual({
                ok: false,
                reason: "no-free-phrase",
            });
        });

        it.each([
            [{ poolName: "Nope" }, "unknown-pool"],
            [{ poolName: "Elsewhere" }, "unknown-pool"],
            [{ phrase: "   " }, "empty-phrase"],
            [{ phrase: "a".repeat(101) }, "phrase-too-long"],
            [{ validUntil: NOW }, "already-expired"],
        ] as const)("rejects %j with %s", async (input, reason) => {
            expect(await create(input)).toEqual({ ok: false, reason });
        });

        it("rejects a phrase that already exists in the guild", async () => {
            await create();

            expect(await create({ phrase: "OPEN sesame" })).toEqual({
                ok: false,
                reason: "duplicate-phrase",
            });
        });

        it("allows the same phrase in another guild", async () => {
            await create();

            const result = await create({
                guildId: OTHER_GUILD,
                poolName: "Elsewhere",
            });

            expect(result.ok).toBe(true);
        });
    });

    describe("listCodeWords", () => {
        it("lists the guild's code words with redeem counts", async () => {
            await create({ phrase: "first" });
            const second = await create({ phrase: "second" });
            await create({ guildId: OTHER_GUILD, poolName: "Elsewhere" });
            if (!second.ok) throw new Error("setup failed");
            const reward = {
                type: "timedRole" as const,
                roleId: "1",
                durationMinutes: 60,
            };
            await db.getRepository(Redemption).save([
                { codeWord: second.codeWord, userId: "a", reward },
                { codeWord: second.codeWord, userId: "b", reward },
            ]);

            const list = await listCodeWords(db, GUILD);

            const byPhrase = Object.fromEntries(
                list.map((s) => [s.codeWord.redeemPhrase, s.redeemed])
            );
            expect(byPhrase).toEqual({ first: 0, second: 2 });
            expect(list[0]?.codeWord.rewardPool.name).toBe("XP booster");
        });

        it("returns nothing for a guild without code words", async () => {
            expect(await listCodeWords(db, GUILD)).toEqual([]);
        });
    });

    describe("deleteCodeWord", () => {
        it("deletes by phrase, matching like /redeem does", async () => {
            await create();

            expect(await deleteCodeWord(db, GUILD, " Open Sesame ")).toBe(true);
            expect(await db.getRepository(CodeWord).count()).toBe(0);
        });

        it("doesn't touch other guilds", async () => {
            await create({ guildId: OTHER_GUILD, poolName: "Elsewhere" });

            expect(await deleteCodeWord(db, GUILD, "open sesame")).toBe(false);
            expect(await db.getRepository(CodeWord).count()).toBe(1);
        });
    });

    describe("suggestions", () => {
        it("suggests the guild's pool names containing the query", async () => {
            expect(await suggestPoolNames(db, GUILD, "")).toEqual([
                "Mega booster",
                "XP booster",
            ]);
            expect(await suggestPoolNames(db, GUILD, "xp")).toEqual([
                "XP booster",
            ]);
        });

        it("suggests the guild's phrases containing the query", async () => {
            await create({ phrase: "open sesame" });
            await create({ phrase: "secret word" });

            expect(await suggestPhrases(db, GUILD, "se")).toEqual([
                "open sesame",
                "secret word",
            ]);
            expect(await suggestPhrases(db, GUILD, "word")).toEqual([
                "secret word",
            ]);
            expect(await suggestPhrases(db, OTHER_GUILD, "")).toEqual([]);
        });
    });
});
