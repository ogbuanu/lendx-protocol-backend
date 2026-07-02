import 'dotenv/config';
import { DataSource } from 'typeorm';
import { ChainEvent } from '../modules/indexer/entities/chain-event.entity';
import { Reserve } from '../modules/indexer/entities/reserve.entity';
import { Position } from '../modules/position/entities/position.entity';
import { PriceSnapshot } from '../modules/analytics/entities/price-snapshot.entity';
import { Liquidation } from '../modules/liquidation/entities/liquidation.entity';
import { AlertSubscription } from '../modules/alert/entities/alert-subscription.entity';

// This file is used both by the TypeORM CLI (via typeorm-ts-node-commonjs,
// which runs this .ts source directly with ts-node) and by the compiled Nest
// app (which runs dist/database/data-source.js). The migrations glob must
// resolve to .ts files in the former case and to .js files in the latter, so
// it is derived from this file's own extension rather than hardcoded.
const isCompiled = __filename.endsWith('.js');

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.DB_USER ?? 'lendx',
  password: process.env.DB_PASSWORD ?? 'lendx',
  database: process.env.DB_NAME ?? 'lendx_db',
  entities: [
    ChainEvent,
    Reserve,
    Position,
    PriceSnapshot,
    Liquidation,
    AlertSubscription,
  ],
  migrations: [
    isCompiled
      ? `${__dirname}/migrations/*.js`
      : `${__dirname}/migrations/*.ts`,
  ],
  synchronize: false,
  logging: process.env.NODE_ENV === 'development',
});
