import { CodeWord } from "./CodeWord.js";
import { Redemption } from "./Redemption.js";
import { RewardOption } from "./RewardOption.js";
import { RewardPool } from "./RewardPool.js";
import { RoleGrant } from "./RoleGrant.js";

// Register every entity here so the DataSource knows about it.
export const entities = [
    CodeWord,
    Redemption,
    RewardOption,
    RewardPool,
    RoleGrant,
];

export { CodeWord, Redemption, RewardOption, RewardPool, RoleGrant };
