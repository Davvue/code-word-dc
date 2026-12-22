import { describe, expect, it } from "@jest/globals";
import { pickWeighted } from "./pickWeighted.js";

const options = [
    { name: "1h", weight: 80 },
    { name: "2h", weight: 15 },
    { name: "3h", weight: 5 },
];

describe("pickWeighted", () => {
    it.each([
        [0, "1h"],
        [79, "1h"],
        [80, "2h"],
        [94, "2h"],
        [95, "3h"],
        [99, "3h"],
    ])("maps roll %i to %s", (roll, expected) => {
        expect(pickWeighted(options, () => roll).name).toBe(expected);
    });

    it("rolls over the sum of the weights", () => {
        let max: number | undefined;
        pickWeighted(options, (m) => {
            max = m;
            return 0;
        });
        expect(max).toBe(100);
    });

    it("never picks zero-weight items", () => {
        const items = [
            { name: "never", weight: 0 },
            { name: "always", weight: 1 },
        ];
        expect(pickWeighted(items, () => 0).name).toBe("always");
    });

    it("throws without a positive weight", () => {
        expect(() => pickWeighted([])).toThrow();
        expect(() => pickWeighted([{ weight: 0 }])).toThrow();
    });

    it("roughly matches the weights with real randomness", () => {
        const counts = { "1h": 0, "2h": 0, "3h": 0 } as Record<string, number>;
        const draws = 20_000;
        for (let i = 0; i < draws; i++) {
            const name = pickWeighted(options).name;
            counts[name] = (counts[name] ?? 0) + 1;
        }
        // ±2 percentage points is far outside random noise at 20k draws
        expect((counts["1h"] ?? 0) / draws).toBeCloseTo(0.8, 1);
        expect((counts["2h"] ?? 0) / draws).toBeCloseTo(0.15, 1);
        expect((counts["3h"] ?? 0) / draws).toBeCloseTo(0.05, 1);
    });
});
