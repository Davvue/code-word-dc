import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    OneToMany,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
    type Relation,
} from "typeorm";
import { Redemption } from "./Redemption.js";
import { RewardPool } from "./RewardPool.js";

@Entity("code_words")
@Unique("UQ_code_words_guild_id_redeem_phrase", ["guildId", "redeemPhrase"])
export class CodeWord {
    @PrimaryGeneratedColumn("uuid")
    public id!: string;

    @Column({ name: "guild_id", type: "varchar", length: 32 })
    public guildId!: string;

    @Column({
        name: "redeem_phrase",
        type: "varchar",
        length: 255,
    })
    public redeemPhrase!: string;

    @Column({
        name: "maximum_redeems",
        type: "int",
        nullable: true,
    })
    public maximumRedeems?: number | null;

    @Column({
        name: "valid_until",
        type: "datetime",
        nullable: true,
    })
    public validUntil?: Date | null;

    @ManyToOne(() => RewardPool, (pool) => pool.codeWords, {
        nullable: false,
        // A pool can't be deleted while code words still use it
        onDelete: "RESTRICT",
    })
    @JoinColumn({
        name: "reward_pool_id",
        foreignKeyConstraintName: "FK_code_words_reward_pool_id",
    })
    public rewardPool!: Relation<RewardPool>;

    @OneToMany(() => Redemption, (redemption) => redemption.codeWord)
    public redemptions!: Relation<Redemption[]>;

    @CreateDateColumn({
        name: "created_at",
        type: "datetime",
    })
    public createdAt!: Date;

    @UpdateDateColumn({
        name: "updated_at",
        type: "datetime",
    })
    public updatedAt!: Date;
}
