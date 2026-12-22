import type { DataSource } from "typeorm";
import { CodeWord, RewardOption, RewardPool } from "../db/entities/index.js";
import { transaction } from "../db/transaction.js";
import type { Reward } from "../types/Reward.js";

/** Discord limits autocomplete choices to 100 characters. */
export const MAX_POOL_NAME_LENGTH = 100;
/** Keeps the sum of weights far below what `crypto.randomInt` accepts. */
export const MAX_WEIGHT = 1_000_000;

/**
 * The order options are drawn and shown in: most likely first, `id` breaks
 * ties. The database returns rows in no guaranteed order, so sorting makes
 * a given roll always map to the same option. It doesn't change the odds.
 */
export function sortOptions<T extends Pick<RewardOption, "id" | "weight">>(
    options: readonly T[]
): T[] {
    return [...options].sort(
        (a, b) => b.weight - a.weight || a.id.localeCompare(b.id)
    );
}

/** An option's chance of being drawn, from 0 to 1. */
export function chanceOf(
    option: Pick<RewardOption, "weight">,
    options: readonly Pick<RewardOption, "weight">[]
): number {
    if (option.weight <= 0) return 0;
    const total = options.reduce((sum, o) => sum + Math.max(o.weight, 0), 0);
    return option.weight / total;
}

export type PoolFailure =
    "unknown-pool" | "empty-name" | "name-too-long" | "duplicate-name";

type Result<T> = ({ ok: true } & T) | { ok: false; reason: PoolFailure };

export async function createPool(
    db: DataSource,
    guildId: string,
    name: string
): Promise<Result<{ pool: RewardPool }>> {
    const trimmed = name.trim();
    if (trimmed === "") return { ok: false, reason: "empty-name" };
    if (trimmed.length > MAX_POOL_NAME_LENGTH) {
        return { ok: false, reason: "name-too-long" };
    }

    return transaction(db, async (tx) => {
        if (await tx.existsBy(RewardPool, { guildId, name: trimmed })) {
            return { ok: false, reason: "duplicate-name" };
        }
        const pool = await tx.save(
            tx.create(RewardPool, { guildId, name: trimmed })
        );
        return { ok: true, pool };
    });
}

export type DeletePoolResult =
    | { ok: true }
    | { ok: false; reason: "unknown-pool" }
    | { ok: false; reason: "in-use"; codeWords: number };

/** Deletes a pool and its options, unless code words still use it. */
export async function deletePool(
    db: DataSource,
    guildId: string,
    name: string
): Promise<DeletePoolResult> {
    return transaction(db, async (tx) => {
        const pool = await tx.findOneBy(RewardPool, { guildId, name });
        if (pool === null) return { ok: false, reason: "unknown-pool" };

        const codeWords = await tx.countBy(CodeWord, {
            rewardPool: { id: pool.id },
        });
        if (codeWords > 0) return { ok: false, reason: "in-use", codeWords };

        await tx.delete(RewardPool, pool.id);
        return { ok: true };
    });
}

export interface PoolSummary {
    pool: RewardPool;
    /** Sorted like the draw: most likely first. */
    options: RewardOption[];
    codeWords: number;
}

/** A pool with its options and how many code words use it. */
export async function getPool(
    db: DataSource,
    guildId: string,
    name: string
): Promise<PoolSummary | null> {
    const pool = await db.getRepository(RewardPool).findOne({
        where: { guildId, name },
        relations: { options: true },
    });
    if (pool === null) return null;
    return summarize(db, pool);
}

/** All pools of a guild, alphabetically. */
export async function listPools(
    db: DataSource,
    guildId: string
): Promise<PoolSummary[]> {
    const pools = await db.getRepository(RewardPool).find({
        where: { guildId },
        relations: { options: true },
        order: { name: "ASC" },
    });
    return Promise.all(pools.map((pool) => summarize(db, pool)));
}

async function summarize(
    db: DataSource,
    pool: RewardPool
): Promise<PoolSummary> {
    const codeWords = await db
        .getRepository(CodeWord)
        .countBy({ rewardPool: { id: pool.id } });
    return { pool, options: sortOptions(pool.options), codeWords };
}

export async function addOption(
    db: DataSource,
    guildId: string,
    poolName: string,
    { weight, reward }: { weight: number; reward: Reward }
): Promise<Result<{ option: RewardOption }>> {
    if (!Number.isInteger(weight) || weight < 1 || weight > MAX_WEIGHT) {
        throw new RangeError(`Invalid weight ${String(weight)}`);
    }

    return transaction(db, async (tx) => {
        const rewardPool = await tx.findOneBy(RewardPool, {
            guildId,
            name: poolName,
        });
        if (rewardPool === null) return { ok: false, reason: "unknown-pool" };

        const option = await tx.save(
            tx.create(RewardOption, { rewardPool, weight, reward })
        );
        return { ok: true, option };
    });
}

/**
 * Removes an option from a pool. Returns how many options are left, or
 * null if the pool or option doesn't exist.
 */
export async function removeOption(
    db: DataSource,
    guildId: string,
    poolName: string,
    optionId: string
): Promise<{ remaining: number } | null> {
    return transaction(db, async (tx) => {
        const pool = await tx.findOneBy(RewardPool, {
            guildId,
            name: poolName,
        });
        if (pool === null) return null;

        const option = await tx.findOneBy(RewardOption, {
            id: optionId,
            rewardPool: { id: pool.id },
        });
        if (option === null) return null;
        await tx.delete(RewardOption, option.id);

        const remaining = await tx.countBy(RewardOption, {
            rewardPool: { id: pool.id },
        });
        return { remaining };
    });
}
