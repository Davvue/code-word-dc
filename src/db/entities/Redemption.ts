import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    Unique,
    type Relation,
} from "typeorm";
import type { Reward } from "../../types/Reward.js";
import { CodeWord } from "./CodeWord.js";

/** A user redeeming a code word. Each user can redeem a code word once. */
@Entity("redemptions")
@Unique("UQ_redemptions_code_word_id_user_id", ["codeWord", "userId"])
export class Redemption {
    @PrimaryGeneratedColumn("uuid")
    public id!: string;

    @ManyToOne(() => CodeWord, (codeWord) => codeWord.redemptions, {
        nullable: false,
        onDelete: "CASCADE",
    })
    @JoinColumn({
        name: "code_word_id",
        foreignKeyConstraintName: "FK_redemptions_code_word_id",
    })
    public codeWord!: Relation<CodeWord>;

    @Column({ name: "user_id", type: "varchar", length: 32 })
    public userId!: string;

    /**
     * Copy of the reward that was granted, so the history stays accurate
     * even if the pool's options are edited or deleted later.
     */
    @Column({ name: "reward", type: "simple-json" })
    public reward!: Reward;

    @CreateDateColumn({ name: "created_at", type: "datetime" })
    public createdAt!: Date;
}
