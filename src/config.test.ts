import { describe, expect, it } from "@jest/globals";
import { loadConfig } from "./config.js";
import { DEFAULT_DB_PATH } from "./db/dataSource.js";

describe("loadConfig", () => {
    it("reads the token and database path", () => {
        expect(
            loadConfig({ DISCORD_TOKEN: "token", DB_PATH: "/data/bot.sqlite" })
        ).toEqual({
            discordToken: "token",
            dbPath: "/data/bot.sqlite",
            logLevel: "info",
        });
    });

    it("falls back to the default database path", () => {
        expect(loadConfig({ DISCORD_TOKEN: "token", DB_PATH: "" })).toEqual({
            discordToken: "token",
            dbPath: DEFAULT_DB_PATH,
            logLevel: "info",
        });
    });

    it("reads the log level, ignoring case", () => {
        expect(
            loadConfig({ DISCORD_TOKEN: "token", LOG_LEVEL: "DEBUG" }).logLevel
        ).toBe("debug");
    });

    it("rejects unknown log levels", () => {
        expect(() =>
            loadConfig({ DISCORD_TOKEN: "token", LOG_LEVEL: "verbose" })
        ).toThrow(/LOG_LEVEL/);
    });

    it.each([{}, { DISCORD_TOKEN: "" }, { DISCORD_TOKEN: "   " }])(
        "requires a token in %j",
        (env) => {
            expect(() => loadConfig(env)).toThrow(/DISCORD_TOKEN/);
        }
    );
});
