/**
 * What a reward option grants. Stored as JSON, so new reward types can be
 * added to this union without a schema change.
 */
export type Reward = TimedRoleReward;

/** Grants a Discord role that is removed again after `durationMinutes`. */
export interface TimedRoleReward {
    type: "timedRole";
    roleId: string;
    durationMinutes: number;
}
