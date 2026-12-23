/**
 * Data source for the TypeORM CLI (the `migration:*` npm scripts), which
 * runs against the compiled file in dist/. Uses DB_PATH like the bot does.
 */
import "reflect-metadata";
import { config as loadDotenv } from "dotenv";
import { resolveDbPath } from "../config.js";
import { createDataSource } from "./dataSource.js";

loadDotenv();

export default createDataSource(resolveDbPath());
