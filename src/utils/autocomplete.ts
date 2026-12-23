/** Discord shows at most 25 autocomplete choices. */
export const MAX_CHOICES = 25;
/** Discord limits autocomplete choice names and values to 100 characters. */
export const MAX_CHOICE_LENGTH = 100;

/**
 * Keeps the values containing `query` (case-insensitive) that Discord can
 * show as a choice, up to the number of choices it allows.
 */
export function filterChoices(values: string[], query: string): string[] {
    const needle = query.trim().toLowerCase();
    return values
        .filter((value) => value.length <= MAX_CHOICE_LENGTH)
        .filter((value) => value.toLowerCase().includes(needle))
        .slice(0, MAX_CHOICES);
}

/** Turns plain strings into choices whose name and value are the same. */
export function toChoices(values: string[]): { name: string; value: string }[] {
    return values.map((value) => ({ name: value, value }));
}
