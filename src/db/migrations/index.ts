import type { MigrationInterface } from "typeorm";

type MigrationClass = new () => MigrationInterface;

// Register every migration here, oldest first.
// `npm run migration:generate -- <Name>` adds new ones automatically.
export const migrations: MigrationClass[] = [];
