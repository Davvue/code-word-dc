import { describe, expect, it } from "@jest/globals";
import {
    generatePhrase,
    normalizePhrase,
    PHRASE_WORD_LISTS,
} from "./phrases.js";

describe("phrase word lists", () => {
    const allWords = PHRASE_WORD_LISTS.flat();

    it("contains only short, lowercase single words", () => {
        for (const word of allWords) {
            expect(word).toMatch(/^[a-z]{3,12}$/);
        }
    });

    it("has no word twice, within or across lists", () => {
        expect(new Set(allWords).size).toBe(allWords.length);
    });

    it("keeps each list sorted", () => {
        for (const words of PHRASE_WORD_LISTS) {
            expect(words).toEqual([...words].sort());
        }
    });

    it("has enough combinations to be hard to guess", () => {
        const combinations = PHRASE_WORD_LISTS.reduce(
            (product, words) => product * words.length,
            1
        );
        expect(combinations).toBeGreaterThanOrEqual(50_000);
    });
});

describe("generatePhrase", () => {
    it("picks one word from each list", () => {
        expect(generatePhrase(() => 0)).toBe("ancient alchemist amulet");
        expect(generatePhrase((max) => max - 1)).toBe("wild yokai trophy");
    });

    it("generates phrases that are already normalized", () => {
        for (let i = 0; i < 100; i++) {
            const phrase = generatePhrase();
            expect(normalizePhrase(phrase)).toBe(phrase);
        }
    });
});
