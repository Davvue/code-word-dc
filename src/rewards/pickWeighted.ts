import { randomInt } from "node:crypto";

/** Returns a random integer in [0, max). */
export type RandomInt = (max: number) => number;

/**
 * Picks one item, each with a chance of `weight / sum of weights`.
 * Items with a weight of 0 or less are never picked.
 */
export function pickWeighted<T extends { weight: number }>(
    items: readonly T[],
    random: RandomInt = randomInt
): T {
    const candidates = items.filter((item) => item.weight > 0);
    const total = candidates.reduce((sum, item) => sum + item.weight, 0);
    if (total <= 0) {
        throw new Error("pickWeighted needs at least one positive weight.");
    }

    let roll = random(total);
    for (const item of candidates) {
        if (roll < item.weight) return item;
        roll -= item.weight;
    }
    throw new Error(
        `Roll ${String(roll)} out of range for total ${String(total)}.`
    );
}
