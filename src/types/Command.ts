import type {
    AutocompleteInteraction,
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
    /** Suggests values for options declared with `setAutocomplete(true)`. */
    autocomplete?(
        interaction: AutocompleteInteraction,
        context: BotContext
    ): Promise<void>;
}

export function isCommand(value: unknown): value is Command {
    if (typeof value !== "object" || value === null) return false;
    const { data, execute, autocomplete } = value as Partial<Command>;
    return (
        typeof data?.name === "string" &&
        typeof data.toJSON === "function" &&
        typeof execute === "function" &&
        (autocomplete === undefined || typeof autocomplete === "function")
    );
}
