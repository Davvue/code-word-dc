import type {
    ChatInputCommandInteraction,
    RESTPostAPIChatInputApplicationCommandsJSONBody,
} from "discord.js";
import type { BotContext } from "./BotContext.js";

export interface Command {
    data: {
        name: string;
        toJSON(): RESTPostAPIChatInputApplicationCommandsJSONBody;
    };
    execute(
        interaction: ChatInputCommandInteraction,
        context: BotContext
    ): Promise<void>;
}

export function isCommand(value: unknown): value is Command {
    if (typeof value !== "object" || value === null) return false;
    const { data, execute } = value as Partial<Command>;
    return (
        typeof data?.name === "string" &&
        typeof data.toJSON === "function" &&
        typeof execute === "function"
    );
}
