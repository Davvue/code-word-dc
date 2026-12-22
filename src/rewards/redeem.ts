import type { DataSource, EntityManager } from "typeorm";
import { CodeWord, Redemption, RoleGrant } from "../db/entities/index.js";
import { transaction } from "../db/transaction.js";
import type { Reward, TimedRoleReward } from "../types/Reward.js";
import { pickWeighted, type RandomInt } from "./pickWeighted.js";

/** What was granted, with details only known once it's applied. */
export type GrantedReward = TimedRoleReward & { expiresAt: Date };

export type RedeemFailure =
    "unknown" | "expired" | "exhausted" | "already-redeemed" | "empty-pool";

export type RedeemResult =
    { ok: true; granted: GrantedReward } | { ok: false; reason: RedeemFailure };

export interface RedeemRequest {
    guildId: string;
    userId: string;
    phrase: string;
}

/**
 * Applies the reward outside the database, e.g. adds the Discord role.
 * Throwing rolls the whole redemption back, so the user can try again.
 */
export type ApplyReward = (granted: GrantedReward) => Promise<void>;

export interface RedeemOptions {
    now?: Date;
    random?: RandomInt;
}

/** Phrases are matched case-insensitively and ignoring extra whitespace. */
export function normalizePhrase(phrase: string): string {
    return phrase.trim().toLowerCase().replace(/\s+/g, " ");
}

export async function redeem(
    db: DataSource,
    { guildId, userId, phrase }: RedeemRequest,
    applyReward: ApplyReward,
    { now = new Date(), random }: RedeemOptions = {}
): Promise<RedeemResult> {
    return transaction(db, async (tx) => {
        const codeWord = await tx.findOne(CodeWord, {
            where: { guildId, redeemPhrase: normalizePhrase(phrase) },
            relations: { rewardPool: { options: true } },
        });
        if (codeWord === null) return failure("unknown");

        if (codeWord.validUntil != null && codeWord.validUntil <= now) {
            return failure("expired");
        }

        const ownRedemption = { codeWord: { id: codeWord.id }, userId };
        if (await tx.existsBy(Redemption, ownRedemption)) {
            return failure("already-redeemed");
        }

        if (codeWord.maximumRedeems != null) {
            const redeemed = await tx.countBy(Redemption, {
                codeWord: { id: codeWord.id },
            });
            if (redeemed >= codeWord.maximumRedeems)
                return failure("exhausted");
        }

        const options = codeWord.rewardPool.options
            .filter((o) => o.weight > 0)
            // The database returns rows in no guaranteed order. Sorting
            // doesn't change the odds, but makes a given roll always map to
            // the same option (most likely first, `id` breaks ties).
            .sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id));
        if (options.length === 0) return failure("empty-pool");
        const { reward } = pickWeighted(options, random);

        await tx.insert(Redemption, { codeWord, userId, reward });
        const granted = await grant(tx, guildId, userId, reward, now);
        await applyReward(granted);

        return { ok: true, granted };
    });
}

function failure(reason: RedeemFailure): RedeemResult {
    return { ok: false, reason };
}

/**
 * Records the reward in the database and returns what was granted.
 * Once `Reward` has more types, switch on `reward.type` here.
 */
async function grant(
    tx: EntityManager,
    guildId: string,
    userId: string,
    reward: Reward,
    now: Date
): Promise<GrantedReward> {
    return grantTimedRole(tx, guildId, userId, reward, now);
}

/**
 * Creates the role grant, or extends it if the member still has the role:
 * the new time is added on top of what's left.
 */
async function grantTimedRole(
    tx: EntityManager,
    guildId: string,
    userId: string,
    reward: TimedRoleReward,
    now: Date
): Promise<GrantedReward> {
    const existing = await tx.findOneBy(RoleGrant, {
        guildId,
        userId,
        roleId: reward.roleId,
    });
    const start = Math.max(now.getTime(), existing?.expiresAt.getTime() ?? 0);
    const expiresAt = new Date(start + reward.durationMinutes * 60_000);

    if (existing === null) {
        await tx.insert(RoleGrant, {
            guildId,
            userId,
            roleId: reward.roleId,
            expiresAt,
        });
    } else {
        await tx.update(RoleGrant, existing.id, { expiresAt });
    }

    return { ...reward, expiresAt };
}
