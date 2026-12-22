import type { MigrationInterface } from "typeorm";
import { RewardPools1797972740142 } from "./1797972740142-RewardPools.js";

type MigrationClass = new () => MigrationInterface;

// Register every migration here, oldest first.
// `npm run migration:generate -- <Name>` adds new ones automatically.
export const migrations: MigrationClass[] = [RewardPools1797972740142];
