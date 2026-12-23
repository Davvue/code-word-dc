import { describe, expect, it } from "@jest/globals";
import { formatDuration, formatPercent, plural, truncate } from "./format.js";

describe("plural", () => {
    it.each([
        [0, "0 rewards"],
        [1, "1 reward"],
        [2, "2 rewards"],
    ])("formats %i as %j", (count, expected) => {
        expect(plural(count, "reward")).toBe(expected);
    });
});

describe("formatDuration", () => {
    it.each([
        [1, "1 minute"],
        [45, "45 minutes"],
        [60, "1 hour"],
        [90, "1 hour 30 minutes"],
        [120, "2 hours"],
        [181, "3 hours 1 minute"],
        [0, "0 minutes"],
    ])("formats %i minutes as %j", (minutes, expected) => {
        expect(formatDuration(minutes)).toBe(expected);
    });
});

describe("formatPercent", () => {
    it.each([
        [0.8, "80%"],
        [1 / 3, "33.3%"],
        [1, "100%"],
        [0, "0%"],
    ])("formats %d as %j", (chance, expected) => {
        expect(formatPercent(chance)).toBe(expected);
    });
});

describe("truncate", () => {
    it("keeps text that fits", () => {
        expect(truncate("hello", 5)).toBe("hello");
    });

    it("shortens text with an ellipsis", () => {
        expect(truncate("hello world", 6)).toBe("hello…");
    });
});
