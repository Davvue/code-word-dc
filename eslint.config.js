// @ts-check
import eslint from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import prettierRecommended from "eslint-plugin-prettier/recommended";
import tseslint from "typescript-eslint";

export default defineConfig(
    globalIgnores(["dist/", "node_modules/"]),

    eslint.configs.recommended,
    tseslint.configs.strictTypeChecked,
    tseslint.configs.stylisticTypeChecked,

    {
        languageOptions: {
            parserOptions: {
                projectService: true,
                tsconfigRootDir: import.meta.dirname,
            },
        },
        linterOptions: {
            reportUnusedDisableDirectives: "error",
        },
        rules: {
            // Replaces tsc's noImplicitReturns
            "consistent-return": "off",
            "@typescript-eslint/consistent-return": "error",

            // Replaces tsc's noUnusedLocals / noUnusedParameters; prefix with _ to opt out
            "@typescript-eslint/no-unused-vars": [
                "error",
                {
                    argsIgnorePattern: "^_",
                    varsIgnorePattern: "^_",
                    caughtErrorsIgnorePattern: "^_",
                    destructuredArrayIgnorePattern: "^_",
                },
            ],

            // Every case of a union/enum must be handled in a switch
            "@typescript-eslint/switch-exhaustiveness-check": "error",

            "@typescript-eslint/explicit-member-accessibility": [
                "error",
                {
                    accessibility: "explicit",
                    overrides: {
                        constructors: "no-public",
                    },
                },
            ],
        },
    },

    // Plain JS files (e.g. this config) aren't part of the TS project
    {
        files: ["**/*.js", "**/*.mjs", "**/*.cjs"],
        extends: [tseslint.configs.disableTypeChecked],
    },

    // Must stay last: turns off rules that conflict with Prettier (via
    // eslint-config-prettier) and reports formatting issues as ESLint errors
    prettierRecommended
);
