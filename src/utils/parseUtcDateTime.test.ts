import { describe, expect, it } from "@jest/globals";
import { parseUtcDateTime } from "./parseUtcDateTime.js";

describe("parseUtcDateTime", () => {
    it.each([
        ["2026-12-24 20:00", "2026-12-24T20:00:00.000Z"],
        ["2026-12-24T20:00", "2026-12-24T20:00:00.000Z"],
        ["2026-12-24 20:00:30", "2026-12-24T20:00:30.000Z"],
        ["2026-12-24 20:00Z", "2026-12-24T20:00:00.000Z"],
        ["2026-12-24 20:00 UTC", "2026-12-24T20:00:00.000Z"],
        ["  2026-12-24 20:00  ", "2026-12-24T20:00:00.000Z"],
        ["2026-12-24", "2026-12-24T00:00:00.000Z"],
        ["2028-02-29 12:00", "2028-02-29T12:00:00.000Z"],
    ])("parses %j as UTC", (input, expected) => {
        expect(parseUtcDateTime(input)?.toISOString()).toBe(expected);
    });

    it.each([
        "",
        "tomorrow",
        "24.12.2026 20:00",
        "2026-12-24 8pm",
        "2026-12-24 20:00+01:00",
        "2026-02-30 12:00",
        "2027-02-29 12:00",
        "2026-13-01 12:00",
        "2026-12-24 24:00",
        "2026-12-24 20:60",
    ])("rejects %j", (input) => {
        expect(parseUtcDateTime(input)).toBeNull();
    });
});
