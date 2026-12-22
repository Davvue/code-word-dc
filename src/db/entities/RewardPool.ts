import {
    Column,
    CreateDateColumn,
    Entity,
    OneToMany,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
    type Relation,
} from "typeorm";
import { CodeWord } from "./CodeWord.js";
import { RewardOption } from "./RewardOption.js";

/** A weighted set of rewards; redeeming a code word draws one option. */
@Entity("reward_pools")
@Unique("UQ_reward_pools_guild_id_name", ["guildId", "name"])
export class RewardPool {
    @PrimaryGeneratedColumn("uuid")
    public id!: string;

    @Column({ name: "guild_id", type: "varchar", length: 32 })
    public guildId!: string;

    @Column({ name: "name", type: "varchar", length: 100 })
    public name!: string;

    @OneToMany(() => RewardOption, (option) => option.rewardPool)
    public options!: Relation<RewardOption[]>;

    @OneToMany(() => CodeWord, (codeWord) => codeWord.rewardPool)
    public codeWords!: Relation<CodeWord[]>;

    @CreateDateColumn({ name: "created_at", type: "datetime" })
    public createdAt!: Date;

    @UpdateDateColumn({ name: "updated_at", type: "datetime" })
    public updatedAt!: Date;
}
