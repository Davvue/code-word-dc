import { type Client, DiscordAPIError, RESTJSONErrorCodes } from "discord.js";
import { In, LessThanOrEqual, Not, type DataSource } from "typeorm";
import { RoleGrant } from "../db/entities/index.js";
import { transaction } from "../db/transaction.js";
import { createLogger } from "../utils/logger.js";

const logger = createLogger("role-expiry");

const BATCH_SIZE = 100;
const INTERVAL_DURATION_MILLIS = 1000 * 60;

/**
 * Takes the role away in Discord. Resolves when the role is gone, or there's
 * nothing left to take away; throws to keep the grant and retry later.
 */
export type RemoveRole = (grant: RoleGrant) => Promise<void>;

export interface ExpireOptions {
    now?: Date;
    batchSize?: number;
}

export interface ExpireSummary {
    expired: number;
    failed: number;
}

/**
 * Removes the role of every grant that has expired by `now` and deletes the
 * grant. Grants whose removal fails are kept and retried on the next run.
 */
export async function expireRoleGrants(
    db: DataSource,
    removeRole: RemoveRole,
    { now = new Date(), batchSize = BATCH_SIZE }: ExpireOptions = {}
): Promise<ExpireSummary> {
    const failed: string[] = [];
    let expired = 0;

    for (;;) {
        const batch = await db.getRepository(RoleGrant).find({
            where: {
                expiresAt: LessThanOrEqual(now),
                // Failed grants stay expired; skip them so they can't keep
                // filling the batch (they're retried on the next run)
                ...(failed.length > 0 && { id: Not(In(failed)) }),
            },
            order: { expiresAt: "ASC" },
            take: batchSize,
        });

        for (const { id } of batch) {
            try {
                if (await expireGrant(db, id, removeRole, now)) expired++;
            } catch (error) {
                failed.push(id);
                logger.warn("Failed to expire role grant, will retry", {
                    grant: id,
                    error,
                });
            }
        }

        if (batch.length < batchSize) break;
    }

    return { expired, failed: failed.length };
}

/**
 * Expires one grant. Runs in the same queue as /redeem and re-reads the
 * grant first, so a redeem that extended it in the meantime is respected.
 */
async function expireGrant(
    db: DataSource,
    id: string,
    removeRole: RemoveRole,
    now: Date
): Promise<boolean> {
    return transaction(db, async (tx) => {
        const grant = await tx.findOneBy(RoleGrant, { id });
        if (grant === null || grant.expiresAt > now) return false;

        await removeRole(grant);
        await tx.delete(RoleGrant, grant.id);
        logger.info("Removed expired role", {
            guild: grant.guildId,
            user: grant.userId,
            role: grant.roleId,
            expiredAt: grant.expiresAt,
        });
        return true;
    });
}

/** Errors meaning there's no role left to take away. */
const NOTHING_TO_REMOVE = new Set<unknown>([
    RESTJSONErrorCodes.UnknownGuild,
    RESTJSONErrorCodes.UnknownMember,
    RESTJSONErrorCodes.UnknownRole,
    RESTJSONErrorCodes.UnknownUser,
]);

/** Removes roles through the bot's Discord client. */
export function discordRoleRemover(client: Client<true>): RemoveRole {
    return async ({ guildId, userId, roleId }) => {
        const guild = client.guilds.cache.get(guildId);
        // The bot is no longer in the server
        if (guild === undefined) {
            logger.debug("Not in server anymore, dropping grant", {
                guild: guildId,
            });
            return;
        }
        // Discord outage: keep the grant and retry later
        if (!guild.available) {
            throw new Error(`Guild ${guildId} is currently unavailable.`);
        }

        try {
            await guild.members.removeRole({
                user: userId,
                role: roleId,
                reason: "XP booster expired",
            });
        } catch (error) {
            if (
                error instanceof DiscordAPIError &&
                NOTHING_TO_REMOVE.has(error.code)
            ) {
                // Member left or role deleted
                logger.debug("Nothing to remove, dropping grant", {
                    guild: guildId,
                    user: userId,
                    role: roleId,
                    reason: error.message,
                });
                return;
            }
            throw error;
        }
    };
}

/**
 * Runs the sweep now and then every `intervalMs`, never two at once.
 * Returns a function that stops it and waits for a running sweep to finish.
 */
export function startRoleGrantExpiry(
    db: DataSource,
    removeRole: RemoveRole,
    intervalMs = INTERVAL_DURATION_MILLIS
): () => Promise<void> {
    let running: Promise<void> | null = null;

    const sweep = (): void => {
        if (running !== null) return; // previous sweep still busy
        running = expireRoleGrants(db, removeRole)
            .then(({ expired, failed }) => {
                if (failed > 0) {
                    logger.warn("Sweep finished with failures", {
                        expired,
                        failed,
                    });
                } else if (expired > 0) {
                    logger.info("Sweep finished", { expired });
                }
            })
            .catch((error: unknown) => {
                logger.error("Sweep failed", { error });
            })
            .finally(() => {
                running = null;
            });
    };

    sweep();
    const timer = setInterval(sweep, intervalMs);

    return async () => {
        clearInterval(timer);
        await running;
    };
}
