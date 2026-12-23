/**
 * Returns a random integer in [0, max). Defaults to `crypto.randomInt`;
 * tests pass their own to make draws predictable.
 */
export type RandomInt = (max: number) => number;
