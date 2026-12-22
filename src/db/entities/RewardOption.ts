import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
    type Relation,
} from "typeorm";
import type { Reward } from "../../types/Reward.js";
import { RewardPool } from "./RewardPool.js";

/**
 * One possible outcome of a pool. Its chance is `weight` divided by the sum
 * of all weights in the pool (e.g. 80 / 15 / 5).
 */
@Entity("reward_options")
export class RewardOption {
    @PrimaryGeneratedColumn("uuid")
    public id!: string;

    @ManyToOne(() => RewardPool, (pool) => pool.options, {
        nullable: false,
        onDelete: "CASCADE",
    })
    @JoinColumn({
        name: "reward_pool_id",
        foreignKeyConstraintName: "FK_reward_options_reward_pool_id",
    })
    public rewardPool!: Relation<RewardPool>;

    @Column({ name: "weight", type: "int" })
    public weight!: number;

    @Column({ name: "reward", type: "simple-json" })
    public reward!: Reward;

    @CreateDateColumn({ name: "created_at", type: "datetime" })
    public createdAt!: Date;

    @UpdateDateColumn({ name: "updated_at", type: "datetime" })
    public updatedAt!: Date;
}
