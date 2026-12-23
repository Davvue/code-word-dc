import { beforeEach, describe, expect, it } from "@jest/globals";
import { AttemptLimiter } from "./attemptLimiter.js";

const WINDOW = 60_000;

describe("AttemptLimiter", () => {
    let clock: number;
    let limiter: AttemptLimiter;

    beforeEach(() => {
        clock = 1_000_000;
        limiter = new AttemptLimiter({
            maxAttempts: 3,
            windowMs: WINDOW,
            now: () => clock,
        });
    });

    function attemptTimes(key: string, times: number): void {
        for (let i = 0; i < times; i++) {
            expect(limiter.attempt(key).allowed).toBe(true);
        }
    }

    it("allows attempts up to the limit, then refuses", () => {
        attemptTimes("user", 3);

        expect(limiter.attempt("user")).toEqual({
            allowed: false,
            retryAt: new Date(clock + WINDOW),
        });
    });

    it("counts each key separately", () => {
        attemptTimes("user", 3);

        expect(limiter.attempt("other").allowed).toBe(true);
    });

    it("allows attempts again once the oldest leaves the window", () => {
        attemptTimes("user", 1);
        clock += 10_000;
        attemptTimes("user", 2);

        clock += WINDOW - 10_000;
        expect(limiter.attempt("user").allowed).toBe(true);
        expect(limiter.attempt("user").allowed).toBe(false);
    });

    it("tells when the next attempt is allowed", () => {
        const first = clock;
        attemptTimes("user", 1);
        clock += 5_000;
        attemptTimes("user", 2);

        expect(limiter.attempt("user")).toEqual({
            allowed: false,
            retryAt: new Date(first + WINDOW),
        });
    });

    it("doesn't count refunded attempts", () => {
        for (let i = 0; i < 5; i++) {
            const attempt = limiter.attempt("user");
            if (!attempt.allowed) throw new Error("should be allowed");
            attempt.refund();
        }

        attemptTimes("user", 3);
    });

    it("refunds an attempt only once", () => {
        const attempt = limiter.attempt("user");
        if (!attempt.allowed) throw new Error("should be allowed");
        attemptTimes("user", 2);

        attempt.refund();
        attempt.refund();

        expect(limiter.attempt("user").allowed).toBe(true);
        expect(limiter.attempt("user").allowed).toBe(false);
    });

    it("forgets old keys once there are many", () => {
        for (let i = 0; i < 1001; i++) limiter.attempt(`old-${String(i)}`);
        clock += WINDOW;

        limiter.attempt("new");

        expect(limiter.trackedKeys).toBe(1);
    });

    it("forgets a key once all its attempts are refunded", () => {
        const attempt = limiter.attempt("user");
        if (!attempt.allowed) throw new Error("should be allowed");

        attempt.refund();

        expect(limiter.trackedKeys).toBe(0);
    });
});
