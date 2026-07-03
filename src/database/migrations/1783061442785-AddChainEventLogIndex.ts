import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddChainEventLogIndex1783061442785 implements MigrationInterface {
  name = 'AddChainEventLogIndex1783061442785';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_ac36906a5f84b35a014dc37d8a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "chain_events" ADD "logIndex" integer NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "alert_subscriptions" ALTER COLUMN "alertThreshold" SET DEFAULT '1.1'`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_09a3ad63614f23c9f9737a4fd8" ON "chain_events"  ("txHash", "logIndex") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_09a3ad63614f23c9f9737a4fd8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "alert_subscriptions" ALTER COLUMN "alertThreshold" SET DEFAULT 1.1`,
    );
    await queryRunner.query(
      `ALTER TABLE "chain_events" DROP COLUMN "logIndex"`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_ac36906a5f84b35a014dc37d8a" ON "chain_events" USING btree ("txHash") `,
    );
  }
}
