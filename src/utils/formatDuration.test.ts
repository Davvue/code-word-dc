import { describe, expect, it } from "@jest/globals";
import { formatDuration } from "./formatDuration.js";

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
