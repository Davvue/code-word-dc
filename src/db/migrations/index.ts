import type { MigrationInterface } from "typeorm";
import { RewardPools1797972740142 } from "./1797972740142-RewardPools.js";

type MigrationClass = new () => MigrationInterface;

// Register every migration here, oldest first. Create one with
// `npm run migration:generate -- src/db/migrations/<Name>`, then add it here.
export const migrations: MigrationClass[] = [RewardPools1797972740142];
