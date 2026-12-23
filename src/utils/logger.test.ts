import { afterEach, describe, expect, it, jest } from "@jest/globals";
import {
    createLogger,
    formatLogEntry,
    isLogLevel,
    setLogLevel,
    type LogEntry,
} from "./logger.js";

const TIME = new Date("2026-12-23T12:00:00.000Z");

function format(overrides: Partial<LogEntry> = {}): string {
    return formatLogEntry({
        time: TIME,
        level: "info",
        scope: "test",
        message: "Something happened",
        context: {},
        ...overrides,
    });
}

describe("formatLogEntry", () => {
    it("formats time, level, scope and message", () => {
        expect(format()).toBe(
            "2026-12-23T12:00:00.000Z INFO  [test] Something happened"
        );
        expect(format({ level: "error" })).toContain(" ERROR [test] ");
    });

    it("appends context as key=value pairs", () => {
        expect(
            format({
                context: {
                    guild: "123",
                    count: 3,
                    ok: true,
                    at: TIME,
                    missing: undefined,
                },
            })
        ).toBe(
            "2026-12-23T12:00:00.000Z INFO  [test] Something happened " +
                "guild=123 count=3 ok=true at=2026-12-23T12:00:00.000Z"
        );
    });

    it("quotes values that could break the line", () => {
        const line = format({
            context: { phrase: "epic ninja ramen", evil: "x\nINFO fake" },
        });

        expect(line).toContain('phrase="epic ninja ramen"');
        expect(line).toContain('evil="x\\nINFO fake"');
        expect(line.split("\n")).toHaveLength(1);
    });

    it("prints errors last, with their stack", () => {
        const error = new Error("boom");
        const lines = format({ context: { error, guild: "1" } }).split("\n");

        expect(lines[0]).toMatch(/ guild=1 error=boom$/);
        expect(lines[1]).toBe("    Error: boom");
        expect(lines.length).toBeGreaterThan(2);
    });

    it("prints non-Error throwables without a stack", () => {
        expect(format({ context: { error: "nope" } })).toMatch(/ error=nope$/);
    });
});

describe("createLogger", () => {
    afterEach(() => {
        setLogLevel("silent");
        jest.restoreAllMocks();
    });

    it("skips entries below the log level", () => {
        const log = jest
            .spyOn(console, "log")
            .mockImplementation(() => undefined);
        const error = jest
            .spyOn(console, "error")
            .mockImplementation(() => undefined);
        setLogLevel("warn");
        const logger = createLogger("test");

        logger.info("hidden");
        logger.warn("shown");
        logger.error("also shown");

        expect(log).not.toHaveBeenCalled();
        expect(error).toHaveBeenCalledTimes(2);
    });

    it("writes info and debug to stdout", () => {
        const log = jest
            .spyOn(console, "log")
            .mockImplementation(() => undefined);
        setLogLevel("debug");

        createLogger("test").debug("details");

        expect(log).toHaveBeenCalledWith(
            expect.stringMatching(/ DEBUG \[test\] details$/)
        );
    });
});

describe("isLogLevel", () => {
    it("accepts known levels only", () => {
        expect(isLogLevel("debug")).toBe(true);
        expect(isLogLevel("silent")).toBe(true);
        expect(isLogLevel("verbose")).toBe(false);
    });
});
