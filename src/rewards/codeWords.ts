import type { DataSource, EntityManager } from "typeorm";
import { CodeWord, Redemption, RewardPool } from "../db/entities/index.js";
import { transaction } from "../db/transaction.js";
import type { RandomInt } from "../types/RandomInt.js";
import { filterChoices, MAX_CHOICE_LENGTH } from "../utils/autocomplete.js";
import { generatePhrase, normalizePhrase } from "./phrases.js";

/** Phrases must fit in an autocomplete choice to be picked for deletion. */
export const MAX_PHRASE_LENGTH = MAX_CHOICE_LENGTH;
/** How often to retry when a generated phrase is already taken. */
const GENERATE_ATTEMPTS = 20;

export interface CreateCodeWordInput {
    guildId: string;
    poolName: string;
    /** Leave out to generate one. */
    phrase?: string | null;
    maximumRedeems?: number | null;
    validUntil?: Date | null;
}

export type CreateCodeWordFailure =
    | "unknown-pool"
    | "empty-phrase"
    | "phrase-too-long"
    | "duplicate-phrase"
    | "no-free-phrase"
    | "already-expired";

export type CreateCodeWordResult =
    | { ok: true; codeWord: CodeWord }
    | { ok: false; reason: CreateCodeWordFailure };

export interface CreateCodeWordOptions {
    now?: Date;
    random?: RandomInt;
}

/**
 * Creates a code word for a pool, with the given phrase or a generated one.
 * Fails instead of throwing for anything the user can fix.
 */
export async function createCodeWord(
    db: DataSource,
    input: CreateCodeWordInput,
    { now = new Date(), random }: CreateCodeWordOptions = {}
): Promise<CreateCodeWordResult> {
    const {
        guildId,
        poolName,
        maximumRedeems = null,
        validUntil = null,
    } = input;
    if (validUntil !== null && validUntil <= now) {
        return { ok: false, reason: "already-expired" };
    }

    return transaction(db, async (tx) => {
        const rewardPool = await tx.findOneBy(RewardPool, {
            guildId,
            name: poolName,
        });
        if (rewardPool === null) return { ok: false, reason: "unknown-pool" };

        const phrase = await choosePhrase(tx, guildId, input.phrase, random);
        if (!phrase.ok) return phrase;

        const codeWord = await tx.save(
            tx.create(CodeWord, {
                guildId,
                redeemPhrase: phrase.value,
                rewardPool,
                maximumRedeems,
                validUntil,
            })
        );
        return { ok: true, codeWord };
    });
}

async function choosePhrase(
    tx: EntityManager,
    guildId: string,
    requested: string | null | undefined,
    random: RandomInt | undefined
): Promise<
    { ok: true; value: string } | { ok: false; reason: CreateCodeWordFailure }
> {
    const taken = (redeemPhrase: string) =>
        tx.existsBy(CodeWord, { guildId, redeemPhrase });

    if (requested != null) {
        const value = normalizePhrase(requested);
        if (value === "") return { ok: false, reason: "empty-phrase" };
        if (value.length > MAX_PHRASE_LENGTH) {
            return { ok: false, reason: "phrase-too-long" };
        }
        if (await taken(value)) {
            return { ok: false, reason: "duplicate-phrase" };
        }
        return { ok: true, value };
    }

    for (let attempt = 0; attempt < GENERATE_ATTEMPTS; attempt++) {
        const value = generatePhrase(random);
        if (!(await taken(value))) return { ok: true, value };
    }
    return { ok: false, reason: "no-free-phrase" };
}

export interface CodeWordSummary {
    codeWord: CodeWord;
    redeemed: number;
}

/** All code words of a guild with their pool, newest first. */
export async function listCodeWords(
    db: DataSource,
    guildId: string
): Promise<CodeWordSummary[]> {
    const codeWords = await db.getRepository(CodeWord).find({
        where: { guildId },
        relations: { rewardPool: true },
        order: { createdAt: "DESC", redeemPhrase: "ASC" },
    });
    if (codeWords.length === 0) return [];

    const counts = await db
        .getRepository(Redemption)
        .createQueryBuilder("redemption")
        .select("redemption.code_word_id", "codeWordId")
        .addSelect("COUNT(*)", "count")
        .where("redemption.code_word_id IN (:...ids)", {
            ids: codeWords.map((c) => c.id),
        })
        .groupBy("redemption.code_word_id")
        .getRawMany<{ codeWordId: string; count: number }>();
    const countById = new Map(counts.map((c) => [c.codeWordId, c.count]));

    return codeWords.map((codeWord) => ({
        codeWord,
        redeemed: countById.get(codeWord.id) ?? 0,
    }));
}

/**
 * Deletes a code word and its redemption history. Role grants it handed
 * out stay and expire normally. Returns false if there was no such word.
 */
export async function deleteCodeWord(
    db: DataSource,
    guildId: string,
    phrase: string
): Promise<boolean> {
    return transaction(db, async (tx) => {
        const result = await tx.delete(CodeWord, {
            guildId,
            redeemPhrase: normalizePhrase(phrase),
        });
        return (result.affected ?? 0) > 0;
    });
}

/** Phrases of a guild containing `query`, for autocomplete. */
export async function suggestPhrases(
    db: DataSource,
    guildId: string,
    query: string
): Promise<string[]> {
    const codeWords = await db.getRepository(CodeWord).find({
        select: { redeemPhrase: true },
        where: { guildId },
        order: { redeemPhrase: "ASC" },
    });
    return filterChoices(
        codeWords.map((c) => c.redeemPhrase),
        query
    );
}
