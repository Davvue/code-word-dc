// @ts-check
import { createDefaultEsmPreset } from "ts-jest";

/** @type {import("jest").Config} */
const config = {
    ...createDefaultEsmPreset(),
    testEnvironment: "node",
    roots: ["<rootDir>/src"],
    // nodenext requires ".js" in relative imports; map them back to the .ts source
    moduleNameMapper: {
        "^(\\.{1,2}/.*)\\.js$": "$1",
    },
};

export default config;
