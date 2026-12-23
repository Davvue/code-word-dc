import "reflect-metadata";
import { afterEach, describe, expect, it } from "@jest/globals";
import type { DataSource } from "typeorm";
import { initDatabase } from "./dataSource.js";

describe("initDatabase", () => {
    let db: DataSource | undefined;

    afterEach(async () => {
        await db?.destroy();
    });

    it("runs every migration on a fresh database", async () => {
        db = await initDatabase(":memory:");

        expect(await db.showMigrations()).toBe(false);
    });

    it("has migrations that match the entities", async () => {
        db = await initDatabase(":memory:");

        // Any SQL here means an entity changed without a migration:
        // run `npm run migration:generate -- src/db/migrations/<Name>`.
        const pending = await db.driver.createSchemaBuilder().log();
        expect(pending.upQueries.map((q) => q.query)).toEqual([]);
    });
});
