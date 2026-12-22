import type { MigrationInterface, QueryRunner } from "typeorm";

export class RewardPools1797972740142 implements MigrationInterface {
    public readonly name = "RewardPools1797972740142";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE "redemptions" ("id" varchar PRIMARY KEY NOT NULL, "user_id" varchar(32) NOT NULL, "reward" text NOT NULL, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "code_word_id" varchar NOT NULL, CONSTRAINT "UQ_redemptions_code_word_id_user_id" UNIQUE ("code_word_id", "user_id"))`
        );
        await queryRunner.query(
            `CREATE TABLE "reward_options" ("id" varchar PRIMARY KEY NOT NULL, "weight" integer NOT NULL, "reward" text NOT NULL, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), "reward_pool_id" varchar NOT NULL)`
        );
        await queryRunner.query(
            `CREATE TABLE "reward_pools" ("id" varchar PRIMARY KEY NOT NULL, "guild_id" varchar(32) NOT NULL, "name" varchar(100) NOT NULL, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "UQ_reward_pools_guild_id_name" UNIQUE ("guild_id", "name"))`
        );
        await queryRunner.query(
            `CREATE TABLE "code_words" ("id" varchar PRIMARY KEY NOT NULL, "guild_id" varchar(32) NOT NULL, "redeem_phrase" varchar(255) NOT NULL, "maximum_redeems" integer, "valid_until" datetime, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), "reward_pool_id" varchar NOT NULL, CONSTRAINT "UQ_code_words_guild_id_redeem_phrase" UNIQUE ("guild_id", "redeem_phrase"))`
        );
        await queryRunner.query(
            `CREATE TABLE "role_grants" ("id" varchar PRIMARY KEY NOT NULL, "guild_id" varchar(32) NOT NULL, "user_id" varchar(32) NOT NULL, "role_id" varchar(32) NOT NULL, "expires_at" datetime NOT NULL, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "UQ_role_grants_guild_id_user_id_role_id" UNIQUE ("guild_id", "user_id", "role_id"))`
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_role_grants_expires_at" ON "role_grants" ("expires_at") `
        );
        await queryRunner.query(
            `CREATE TABLE "temporary_redemptions" ("id" varchar PRIMARY KEY NOT NULL, "user_id" varchar(32) NOT NULL, "reward" text NOT NULL, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "code_word_id" varchar NOT NULL, CONSTRAINT "UQ_redemptions_code_word_id_user_id" UNIQUE ("code_word_id", "user_id"), CONSTRAINT "FK_redemptions_code_word_id" FOREIGN KEY ("code_word_id") REFERENCES "code_words" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`
        );
        await queryRunner.query(
            `INSERT INTO "temporary_redemptions"("id", "user_id", "reward", "created_at", "code_word_id") SELECT "id", "user_id", "reward", "created_at", "code_word_id" FROM "redemptions"`
        );
        await queryRunner.query(`DROP TABLE "redemptions"`);
        await queryRunner.query(
            `ALTER TABLE "temporary_redemptions" RENAME TO "redemptions"`
        );
        await queryRunner.query(
            `CREATE TABLE "temporary_reward_options" ("id" varchar PRIMARY KEY NOT NULL, "weight" integer NOT NULL, "reward" text NOT NULL, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), "reward_pool_id" varchar NOT NULL, CONSTRAINT "FK_reward_options_reward_pool_id" FOREIGN KEY ("reward_pool_id") REFERENCES "reward_pools" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`
        );
        await queryRunner.query(
            `INSERT INTO "temporary_reward_options"("id", "weight", "reward", "created_at", "updated_at", "reward_pool_id") SELECT "id", "weight", "reward", "created_at", "updated_at", "reward_pool_id" FROM "reward_options"`
        );
        await queryRunner.query(`DROP TABLE "reward_options"`);
        await queryRunner.query(
            `ALTER TABLE "temporary_reward_options" RENAME TO "reward_options"`
        );
        await queryRunner.query(
            `CREATE TABLE "temporary_code_words" ("id" varchar PRIMARY KEY NOT NULL, "guild_id" varchar(32) NOT NULL, "redeem_phrase" varchar(255) NOT NULL, "maximum_redeems" integer, "valid_until" datetime, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), "reward_pool_id" varchar NOT NULL, CONSTRAINT "UQ_code_words_guild_id_redeem_phrase" UNIQUE ("guild_id", "redeem_phrase"), CONSTRAINT "FK_code_words_reward_pool_id" FOREIGN KEY ("reward_pool_id") REFERENCES "reward_pools" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION)`
        );
        await queryRunner.query(
            `INSERT INTO "temporary_code_words"("id", "guild_id", "redeem_phrase", "maximum_redeems", "valid_until", "created_at", "updated_at", "reward_pool_id") SELECT "id", "guild_id", "redeem_phrase", "maximum_redeems", "valid_until", "created_at", "updated_at", "reward_pool_id" FROM "code_words"`
        );
        await queryRunner.query(`DROP TABLE "code_words"`);
        await queryRunner.query(
            `ALTER TABLE "temporary_code_words" RENAME TO "code_words"`
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "code_words" RENAME TO "temporary_code_words"`
        );
        await queryRunner.query(
            `CREATE TABLE "code_words" ("id" varchar PRIMARY KEY NOT NULL, "guild_id" varchar(32) NOT NULL, "redeem_phrase" varchar(255) NOT NULL, "maximum_redeems" integer, "valid_until" datetime, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), "reward_pool_id" varchar NOT NULL, CONSTRAINT "UQ_code_words_guild_id_redeem_phrase" UNIQUE ("guild_id", "redeem_phrase"))`
        );
        await queryRunner.query(
            `INSERT INTO "code_words"("id", "guild_id", "redeem_phrase", "maximum_redeems", "valid_until", "created_at", "updated_at", "reward_pool_id") SELECT "id", "guild_id", "redeem_phrase", "maximum_redeems", "valid_until", "created_at", "updated_at", "reward_pool_id" FROM "temporary_code_words"`
        );
        await queryRunner.query(`DROP TABLE "temporary_code_words"`);
        await queryRunner.query(
            `ALTER TABLE "reward_options" RENAME TO "temporary_reward_options"`
        );
        await queryRunner.query(
            `CREATE TABLE "reward_options" ("id" varchar PRIMARY KEY NOT NULL, "weight" integer NOT NULL, "reward" text NOT NULL, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), "reward_pool_id" varchar NOT NULL)`
        );
        await queryRunner.query(
            `INSERT INTO "reward_options"("id", "weight", "reward", "created_at", "updated_at", "reward_pool_id") SELECT "id", "weight", "reward", "created_at", "updated_at", "reward_pool_id" FROM "temporary_reward_options"`
        );
        await queryRunner.query(`DROP TABLE "temporary_reward_options"`);
        await queryRunner.query(
            `ALTER TABLE "redemptions" RENAME TO "temporary_redemptions"`
        );
        await queryRunner.query(
            `CREATE TABLE "redemptions" ("id" varchar PRIMARY KEY NOT NULL, "user_id" varchar(32) NOT NULL, "reward" text NOT NULL, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "code_word_id" varchar NOT NULL, CONSTRAINT "UQ_redemptions_code_word_id_user_id" UNIQUE ("code_word_id", "user_id"))`
        );
        await queryRunner.query(
            `INSERT INTO "redemptions"("id", "user_id", "reward", "created_at", "code_word_id") SELECT "id", "user_id", "reward", "created_at", "code_word_id" FROM "temporary_redemptions"`
        );
        await queryRunner.query(`DROP TABLE "temporary_redemptions"`);
        await queryRunner.query(`DROP INDEX "IDX_role_grants_expires_at"`);
        await queryRunner.query(`DROP TABLE "role_grants"`);
        await queryRunner.query(`DROP TABLE "code_words"`);
        await queryRunner.query(`DROP TABLE "reward_pools"`);
        await queryRunner.query(`DROP TABLE "reward_options"`);
        await queryRunner.query(`DROP TABLE "redemptions"`);
    }
}
