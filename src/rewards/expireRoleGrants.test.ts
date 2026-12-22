import "reflect-metadata";
import { afterEach, beforeEach, describe, expect, it } from "@jest/globals";
import type { DataSource } from "typeorm";
import { initDatabase } from "../db/dataSource.js";
import { RoleGrant } from "../db/entities/index.js";
import { expireRoleGrants, type RemoveRole } from "./expireRoleGrants.js";

const GUILD = "100000000000000001";
const ROLE = "300000000000000001";
const NOW = new Date("2026-12-22T18:00:00Z");
const MINUTE = 60_000;

describe("expireRoleGrants", () => {
    let db: DataSource;
    let removed: string[];
    const removeRole: RemoveRole = (grant) => {
        removed.push(grant.userId);
        return Promise.resolve();
    };

    beforeEach(async () => {
        db = await initDatabase(":memory:");
        removed = [];
    });

    afterEach(async () => {
        await db.destroy();
    });

    /** Creates a grant for `userId` expiring `offsetMinutes` from NOW. */
    async function grantFor(
        userId: string,
        offsetMinutes: number
    ): Promise<RoleGrant> {
        return db.getRepository(RoleGrant).save({
            guildId: GUILD,
            userId,
            roleId: ROLE,
            expiresAt: new Date(NOW.getTime() + offsetMinutes * MINUTE),
        });
    }

    async function remainingUsers(): Promise<string[]> {
        const grants = await db.getRepository(RoleGrant).find();
        return grants.map((g) => g.userId).sort();
    }

    it("removes expired grants and keeps active ones", async () => {
        await grantFor("expired-long-ago", -120);
        await grantFor("expires-now", 0);
        await grantFor("still-active", 30);

        const summary = await expireRoleGrants(db, removeRole, { now: NOW });

        expect(summary).toEqual({ expired: 2, failed: 0 });
        expect(removed.sort()).toEqual(["expired-long-ago", "expires-now"]);
        expect(await remainingUsers()).toEqual(["still-active"]);
    });

    it("works through more grants than one batch", async () => {
        for (let i = 0; i < 7; i++) await grantFor(`user-${String(i)}`, -1);

        const summary = await expireRoleGrants(db, removeRole, {
            now: NOW,
            batchSize: 3,
        });

        expect(summary.expired).toBe(7);
        expect(await remainingUsers()).toEqual([]);
    });

    it("keeps failed grants for a retry and still expires the rest", async () => {
        await grantFor("fails", -2);
        await grantFor("fine", -1);
        const flaky: RemoveRole = (grant) =>
            grant.userId === "fails"
                ? Promise.reject(new Error("Missing Permissions"))
                : removeRole(grant);

        const summary = await expireRoleGrants(db, flaky, { now: NOW });

        expect(summary).toEqual({ expired: 1, failed: 1 });
        expect(await remainingUsers()).toEqual(["fails"]);

        // Next run succeeds
        await expireRoleGrants(db, removeRole, { now: NOW });
        expect(await remainingUsers()).toEqual([]);
    });

    it("stops even when a whole batch keeps failing", async () => {
        for (let i = 0; i < 5; i++) await grantFor(`user-${String(i)}`, -1);

        const summary = await expireRoleGrants(
            db,
            () => Promise.reject(new Error("Discord is down")),
            { now: NOW, batchSize: 2 }
        );

        expect(summary).toEqual({ expired: 0, failed: 5 });
        expect(await remainingUsers()).toHaveLength(5);
    });

    it("skips a grant that a redeem extended mid-sweep", async () => {
        await grantFor("first", -2);
        const second = await grantFor("second", -1);
        // While the first grant is processed, a /redeem extends the second
        const extendSecond: RemoveRole = async (grant) => {
            if (grant.userId === "first") {
                await db.getRepository(RoleGrant).update(second.id, {
                    expiresAt: new Date(NOW.getTime() + 60 * MINUTE),
                });
            }
            await removeRole(grant);
        };

        const summary = await expireRoleGrants(db, extendSecond, { now: NOW });

        expect(summary).toEqual({ expired: 1, failed: 0 });
        expect(removed).toEqual(["first"]);
        expect(await remainingUsers()).toEqual(["second"]);
    });
});
