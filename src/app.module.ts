import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CacheModule } from '@nestjs/cache-manager';
import { createKeyv } from '@keyv/redis';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { Web3Module } from './commons/web3/web3.module';
import { DatabaseModule } from './database/database.module';
import { PriceModule } from './modules/price/price.module';
import { IndexerModule } from './modules/indexer/indexer.module';
import { PositionModule } from './modules/position/position.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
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
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
