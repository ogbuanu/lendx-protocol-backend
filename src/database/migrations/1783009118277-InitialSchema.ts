import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1783009118277 implements MigrationInterface {
  name = 'InitialSchema1783009118277';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "chain_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "eventName" character varying(32) NOT NULL, "userAddress" character varying(42) NOT NULL, "asset" character varying(42) NOT NULL, "amount" numeric(78,0) NOT NULL, "txHash" character varying(66) NOT NULL, "blockNumber" integer NOT NULL, "metadata" jsonb, "indexedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_ee3d0ef915cda84ed9b260dfc6f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_ac36906a5f84b35a014dc37d8a" ON "chain_events"  ("txHash") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_baf268b3cabe7a4294a8e99a4d" ON "chain_events"  ("userAddress") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6a0a381d95e42c2fd7511ee42d" ON "chain_events"  ("eventName", "blockNumber") `,
    );
    await queryRunner.query(
      `CREATE TABLE "reserves" ("asset" character varying(42) NOT NULL, "symbol" character varying(10) NOT NULL, "decimals" integer NOT NULL, "lTokenAddress" character varying(42) NOT NULL, "debtTokenAddress" character varying(42) NOT NULL, "totalSupply" numeric(78,0) NOT NULL DEFAULT '0', "totalBorrows" numeric(78,0) NOT NULL DEFAULT '0', "supplyApyBps" integer NOT NULL DEFAULT '0', "borrowApyBps" integer NOT NULL DEFAULT '0', "ltvBps" integer NOT NULL DEFAULT '8000', "liquidationThresholdBps" integer NOT NULL DEFAULT '8250', "liquidationBonusBps" integer NOT NULL DEFAULT '10500', "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_d0994ff80974e1dfc0735e94b23" PRIMARY KEY ("asset"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "positions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userAddress" character varying(42) NOT NULL, "asset" character varying(42) NOT NULL, "symbol" character varying(10) NOT NULL, "supplied" numeric(78,0) NOT NULL DEFAULT '0', "borrowed" numeric(78,0) NOT NULL DEFAULT '0', "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_17e4e62ccd5749b289ae3fae6f3" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_04c3ee049729a417ca5fad7cdb" ON "positions"  ("userAddress") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_3a6fba2460de7e695efd0c722b" ON "positions"  ("userAddress", "asset") `,
    );
    await queryRunner.query(
      `CREATE TABLE "price_snapshots" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "asset" character varying(42) NOT NULL, "symbol" character varying(10) NOT NULL, "priceUsd" numeric(30,8) NOT NULL, "supplyApyBps" integer NOT NULL, "borrowApyBps" integer NOT NULL, "totalSupply" numeric(78,0) NOT NULL, "totalBorrows" numeric(78,0) NOT NULL, "snapshot_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_506dbfba578050df342b613daec" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_0a123a5b30519e093e861fffed" ON "price_snapshots"  ("asset", "snapshot_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "liquidations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userAddress" character varying(42) NOT NULL, "collateralAsset" character varying(42) NOT NULL, "debtAsset" character varying(42) NOT NULL, "debtCovered" numeric(78,0) NOT NULL, "collateralSeized" numeric(78,0) NOT NULL, "profitUsd" numeric(30,8), "txHash" character varying(66), "status" character varying(20) NOT NULL DEFAULT 'pending', "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_2beac231b5ead3f70f2f6347a08" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "alert_subscriptions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userAddress" character varying(42) NOT NULL, "email" character varying(254) NOT NULL, "alertThreshold" numeric(10,4) NOT NULL DEFAULT '1.1', "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_0438e400c51219e6fbf8261369f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_b28dc4c77c3746dd521a351bcd" ON "alert_subscriptions"  ("userAddress") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_b28dc4c77c3746dd521a351bcd"`,
    );
    await queryRunner.query(`DROP TABLE "alert_subscriptions"`);
    await queryRunner.query(`DROP TABLE "liquidations"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_0a123a5b30519e093e861fffed"`,
    );
    await queryRunner.query(`DROP TABLE "price_snapshots"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_3a6fba2460de7e695efd0c722b"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_04c3ee049729a417ca5fad7cdb"`,
    );
    await queryRunner.query(`DROP TABLE "positions"`);
    await queryRunner.query(`DROP TABLE "reserves"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_6a0a381d95e42c2fd7511ee42d"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_baf268b3cabe7a4294a8e99a4d"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_ac36906a5f84b35a014dc37d8a"`,
    );
    await queryRunner.query(`DROP TABLE "chain_events"`);
  }
}
