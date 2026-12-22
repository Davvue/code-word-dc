import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
} from "typeorm";

/**
 * A temporary role a member currently holds. The expiry sweep removes the
 * role once `expiresAt` has passed and deletes the row. Redeeming again
 * while the role is active extends `expiresAt` instead of adding a row.
 */
@Entity("role_grants")
@Unique("UQ_role_grants_guild_id_user_id_role_id", [
    "guildId",
    "userId",
    "roleId",
])
export class RoleGrant {
    @PrimaryGeneratedColumn("uuid")
    public id!: string;

    @Column({ name: "guild_id", type: "varchar", length: 32 })
    public guildId!: string;

    @Column({ name: "user_id", type: "varchar", length: 32 })
    public userId!: string;

    @Column({ name: "role_id", type: "varchar", length: 32 })
    public roleId!: string;

    @Index("IDX_role_grants_expires_at")
    @Column({ name: "expires_at", type: "datetime" })
    public expiresAt!: Date;

    @CreateDateColumn({ name: "created_at", type: "datetime" })
    public createdAt!: Date;

    @UpdateDateColumn({ name: "updated_at", type: "datetime" })
    public updatedAt!: Date;
}
