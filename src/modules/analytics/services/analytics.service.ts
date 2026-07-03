import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PriceSnapshotRepository } from '../repositories/price-snapshot.repository';
import { ReserveRepository } from '../../indexer/repositories/reserve.repository';
import { LiquidationRepository } from '../../liquidation/repositories/liquidation.repository';
import { PriceService } from '../../price/services/price.service';
import { successResponse, errorResponse } from '../../../commons/utils/helper';
import { IResponse, IProtocolSummary } from '../../../commons/interfaces';
import { PriceSnapshot } from '../entities/price-snapshot.entity';
import { Liquidation } from '../../liquidation/entities/liquidation.entity';

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(
    private readonly snapshotRepo: PriceSnapshotRepository,
    private readonly reserveRepo: ReserveRepository,
    private readonly liquidationRepo: LiquidationRepository,
    private readonly priceService: PriceService,
  ) {}

  async getSummary(): Promise<IResponse<IProtocolSummary>> {
    try {
      const reserves = await this.reserveRepo.findAll();
      const assetAddresses = reserves.map((r) => r.asset);
      const prices = await this.priceService.getPrices(assetAddresses);

      let tvlUsd = BigInt(0);
      let totalBorrowsUsd = BigInt(0);

      for (const reserve of reserves) {
        const price = prices.get(reserve.asset) ?? BigInt(0);
        const unit = BigInt(10 ** reserve.decimals);
        tvlUsd += (BigInt(reserve.totalSupply) * price) / unit;
        totalBorrowsUsd += (BigInt(reserve.totalBorrows) * price) / unit;
      }

      const since24h = new Date(Date.now() - 86400_000);
      const liquidations24h = await this.liquidationRepo.countSince(since24h);

      return successResponse(
        {
          tvlUsd: tvlUsd.toString(),
          totalBorrowsUsd: totalBorrowsUsd.toString(),
          activeUsers: 0,
          liquidations24h,
        },
        'Summary fetched',
      );
    } catch (err) {
      return errorResponse(err, 'Failed to fetch summary');
    }
  }

  async getApyHistory(
    asset: string,
    range: string,
  ): Promise<IResponse<PriceSnapshot[]>> {
    try {
      const days = range === '30d' ? 30 : range === '90d' ? 90 : 7;
      const since = new Date(Date.now() - days * 86400_000);
      const snapshots = await this.snapshotRepo.findByAssetSince(asset, since);
      return successResponse(snapshots, 'APY history fetched');
    } catch (err) {
      return errorResponse(err, 'Failed to fetch APY history');
    }
  }

  async getLiquidations(limit = 50): Promise<IResponse<Liquidation[]>> {
    try {
      const liquidations = await this.liquidationRepo.findRecent(limit);
      return successResponse(liquidations, 'Liquidations fetched');
    } catch (err) {
      return errorResponse(err, 'Failed to fetch liquidations');
    }
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async snapshotPrices(): Promise<void> {
    try {
      const reserves = await this.reserveRepo.findAll();
      for (const reserve of reserves) {
        const price = await this.priceService.getPrice(reserve.asset);
        await this.snapshotRepo.createSnapshot({
          asset: reserve.asset,
          symbol: reserve.symbol,
          priceUsd: price.toString(),
          supplyApyBps: reserve.supplyApyBps,
          borrowApyBps: reserve.borrowApyBps,
          totalSupply: reserve.totalSupply,
          totalBorrows: reserve.totalBorrows,
        });
      }
    } catch (err) {
      this.logger.error(`Price snapshot failed: ${err.message}`);
    }
  }
}
