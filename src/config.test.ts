import { describe, expect, it } from "@jest/globals";
import { loadConfig } from "./config.js";
import { DEFAULT_DB_PATH } from "./db/dataSource.js";

describe("loadConfig", () => {
    it("reads the token and database path", () => {
        expect(
            loadConfig({ DISCORD_TOKEN: "token", DB_PATH: "/data/bot.sqlite" })
        ).toEqual({ discordToken: "token", dbPath: "/data/bot.sqlite" });
    });

    it("falls back to the default database path", () => {
        expect(loadConfig({ DISCORD_TOKEN: "token", DB_PATH: "" })).toEqual({
            discordToken: "token",
            dbPath: DEFAULT_DB_PATH,
        });
    });

    it.each([{}, { DISCORD_TOKEN: "" }, { DISCORD_TOKEN: "   " }])(
        "requires a token in %j",
        (env) => {
            expect(() => loadConfig(env)).toThrow(/DISCORD_TOKEN/);
        }
    );
});
