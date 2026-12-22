/** Discord rejects messages over 2000 characters. */
export const MESSAGE_LIMIT = 2000;

/** Joins as many lines as fit into `limit`, noting how many were left out. */
export function fitLines(lines: string[], limit = MESSAGE_LIMIT): string {
    let text = "";
    for (const [index, line] of lines.entries()) {
        const remaining = lines.length - index;
        const more = `\n…and ${String(remaining)} more`;
        if (text.length + line.length + 1 + more.length > limit) {
            return text + more;
        }
        text += (text === "" ? "" : "\n") + line;
    }
    return text;
}
