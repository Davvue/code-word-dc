import { randomInt } from "node:crypto";
import type { RandomInt } from "../types/RandomInt.js";

/** Phrases are matched case-insensitively and ignoring extra whitespace. */
export function normalizePhrase(phrase: string): string {
    return phrase.trim().toLowerCase().replace(/\s+/g, " ");
}

// Short, common words that are easy to spell when typed from a stream.
const ADJECTIVES = [
    "brave",
    "calm",
    "clever",
    "cosy",
    "crazy",
    "eager",
    "fancy",
    "fast",
    "fluffy",
    "fuzzy",
    "gentle",
    "giant",
    "happy",
    "honest",
    "jolly",
    "kind",
    "lazy",
    "lucky",
    "magic",
    "mighty",
    "noble",
    "proud",
    "quick",
    "quiet",
    "rapid",
    "shiny",
    "silly",
    "sleepy",
    "sneaky",
    "spicy",
    "sunny",
    "super",
    "swift",
    "tiny",
    "wild",
    "wise",
    "witty",
    "zesty",
];

const COLORS = [
    "amber",
    "black",
    "blue",
    "bronze",
    "coral",
    "crimson",
    "golden",
    "green",
    "indigo",
    "ivory",
    "lime",
    "orange",
    "pink",
    "purple",
    "red",
    "silver",
    "teal",
    "violet",
    "white",
    "yellow",
];

const ANIMALS = [
    "badger",
    "bear",
    "beaver",
    "bison",
    "camel",
    "cat",
    "cobra",
    "crow",
    "dolphin",
    "dragon",
    "eagle",
    "falcon",
    "ferret",
    "fox",
    "frog",
    "gecko",
    "goat",
    "hamster",
    "hawk",
    "hedgehog",
    "koala",
    "lemur",
    "lion",
    "llama",
    "lynx",
    "moose",
    "otter",
    "owl",
    "panda",
    "parrot",
    "penguin",
    "puffin",
    "rabbit",
    "raven",
    "shark",
    "sloth",
    "tiger",
    "turtle",
    "walrus",
    "wolf",
];

/** Generates a phrase like "brave purple otter" (~30,000 combinations). */
export function generatePhrase(random: RandomInt = randomInt): string {
    return [ADJECTIVES, COLORS, ANIMALS]
        .map((words) => words[random(words.length)])
        .join(" ");
}
