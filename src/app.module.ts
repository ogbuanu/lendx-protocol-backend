import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CacheModule } from '@nestjs/cache-manager';
import { ScheduleModule } from '@nestjs/schedule';
import { BullModule } from '@nestjs/bullmq';
import { createKeyv } from '@keyv/redis';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { Web3Module } from './commons/web3/web3.module';
import { DatabaseModule } from './database/database.module';
import { PriceModule } from './modules/price/price.module';
import { IndexerModule } from './modules/indexer/indexer.module';
import { PositionModule } from './modules/position/position.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { LiquidationModule } from './modules/liquidation/liquidation.module';
import { WebsocketModule } from './modules/websocket/websocket.module';
import { AlertModule } from './modules/alert/alert.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Registered once, at root — @Cron decorators anywhere in the app
    // (e.g. AnalyticsService.snapshotPrices, LiquidationService.scanAndEnqueue)
    // work once this is registered here. Do not add ScheduleModule.forRoot()
    // to any feature module.
    ScheduleModule.forRoot(),
    // Registered once, at root — feature modules only call
    // BullModule.registerQueue({ name }) to declare their queues, which
    // picks up this connection config.
    BullModule.forRootAsync({
      useFactory: (config: ConfigService) => ({
        connection: { url: config.get('REDIS_URL') },
      }),
      inject: [ConfigService],
    }),
    CacheModule.registerAsync({
      isGlobal: true,
      useFactory: (config: ConfigService) => ({
        stores: [createKeyv(config.get('REDIS_URL'))],
      }),
      inject: [ConfigService],
    }),
    Web3Module,
    DatabaseModule,
    PriceModule,
    IndexerModule,
    PositionModule,
    AnalyticsModule,
    LiquidationModule,
    WebsocketModule,
    AlertModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
