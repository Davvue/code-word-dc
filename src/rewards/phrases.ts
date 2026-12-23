import { randomInt } from "node:crypto";
import type { RandomInt } from "../types/RandomInt.js";

/** Phrases are matched case-insensitively and ignoring extra whitespace. */
export function normalizePhrase(phrase: string): string {
    return phrase.trim().toLowerCase().replace(/\s+/g, " ");
}

// Anime, manga, gaming and streaming words that are easy to spell when typed
// from a stream. Generic terms only, no franchise or character names. Keep
// each list free of words used in the others, and sorted.

const VIBES = [
    "ancient",
    "blessed",
    "chaotic",
    "chibi",
    "clutch",
    "cosmic",
    "cozy",
    "critical",
    "cursed",
    "cyber",
    "epic",
    "feral",
    "frosty",
    "glitched",
    "golden",
    "heroic",
    "hyper",
    "kawaii",
    "legendary",
    "lucky",
    "mega",
    "mighty",
    "mystic",
    "neon",
    "pixel",
    "rare",
    "retro",
    "salty",
    "savage",
    "shiny",
    "sleepy",
    "sneaky",
    "sparkly",
    "speedy",
    "spicy",
    "sweaty",
    "turbo",
    "ultra",
    "wholesome",
    "wild",
];

const HEROES = [
    "alchemist",
    "archer",
    "bard",
    "berserker",
    "boss",
    "cleric",
    "dragon",
    "gamer",
    "goblin",
    "golem",
    "healer",
    "hero",
    "idol",
    "kaiju",
    "knight",
    "mage",
    "mecha",
    "mimic",
    "ninja",
    "otaku",
    "paladin",
    "pirate",
    "ranger",
    "robot",
    "rogue",
    "ronin",
    "samurai",
    "senpai",
    "sensei",
    "shinobi",
    "slime",
    "sniper",
    "speedrunner",
    "streamer",
    "summoner",
    "tank",
    "villain",
    "wizard",
    "yokai",
];

const THINGS = [
    "amulet",
    "arcade",
    "artifact",
    "bento",
    "boba",
    "checkpoint",
    "coin",
    "combo",
    "controller",
    "crystal",
    "dango",
    "dungeon",
    "emote",
    "gacha",
    "gamepad",
    "headset",
    "highscore",
    "joystick",
    "katana",
    "keyboard",
    "lobby",
    "loot",
    "manga",
    "meme",
    "mochi",
    "onigiri",
    "portal",
    "potion",
    "powerup",
    "quest",
    "raid",
    "ramen",
    "respawn",
    "scroll",
    "shield",
    "shuriken",
    "spellbook",
    "sushi",
    "sword",
    "trophy",
];

/** The lists a phrase is built from, one word from each, in this order. */
export const PHRASE_WORD_LISTS: readonly (readonly string[])[] = [
    VIBES,
    HEROES,
    THINGS,
];

/** Generates a phrase like "legendary ninja ramen" (~60,000 combinations). */
export function generatePhrase(random: RandomInt = randomInt): string {
    return PHRASE_WORD_LISTS.map((words) => words[random(words.length)]).join(
        " "
    );
}
