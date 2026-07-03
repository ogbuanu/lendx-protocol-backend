import { Injectable, Logger } from '@nestjs/common';
import {
  IResponse,
  IPositionData,
  IAssetPosition,
} from '../../../commons/interfaces';
import {
  successResponse,
  errorResponse,
  computeHealthFactor,
} from '../../../commons/utils/helper';
import { PriceService } from '../../price/services/price.service';
import { PositionRepository } from '../repositories/position.repository';
import { ReserveRepository } from '../../indexer/repositories/reserve.repository';
import { SUPPORTED_ASSETS, RAY } from '../../../commons/constants';

@Injectable()
export class PositionService {
  private readonly logger = new Logger(PositionService.name);

  constructor(
    private readonly positionRepo: PositionRepository,
    private readonly reserveRepo: ReserveRepository,
    private readonly priceService: PriceService,
  ) {}

  async getUserPositions(
    userAddress: string,
  ): Promise<IResponse<IPositionData>> {
    try {
      const positions = await this.positionRepo.findByUser(userAddress);
      const assetAddresses = Object.values(SUPPORTED_ASSETS).map(
        (a) => a.address,
      );
      const prices = await this.priceService.getPrices(assetAddresses);

      let totalEffectiveCollateralUsd = BigInt(0);
      let totalDebtUsd = BigInt(0);
      const supplies: IAssetPosition[] = [];
      const borrows: IAssetPosition[] = [];

      for (const pos of positions) {
        const price = prices.get(pos.asset) ?? BigInt(0);
        const reserve = await this.reserveRepo.findByAsset(pos.asset);
        const unit = BigInt(10 ** (reserve?.decimals ?? 18));
        const assetInfo = Object.values(SUPPORTED_ASSETS).find(
          (a) => a.address.toLowerCase() === pos.asset,
        );

        if (BigInt(pos.supplied) > BigInt(0)) {
          const amountUsd = (BigInt(pos.supplied) * price) / unit;
          totalEffectiveCollateralUsd +=
            (amountUsd * BigInt(reserve?.liquidationThresholdBps ?? 8250)) /
            BigInt(10000);
          supplies.push({
            asset: pos.asset,
            symbol: assetInfo?.symbol ?? pos.symbol,
            amount: pos.supplied,
            amountUsd: amountUsd.toString(),
            apyBps: reserve?.supplyApyBps ?? 0,
          });
        }

        if (BigInt(pos.borrowed) > BigInt(0)) {
          const amountUsd = (BigInt(pos.borrowed) * price) / unit;
          totalDebtUsd += amountUsd;
          borrows.push({
            asset: pos.asset,
            symbol: assetInfo?.symbol ?? pos.symbol,
            amount: pos.borrowed,
            amountUsd: amountUsd.toString(),
            apyBps: reserve?.borrowApyBps ?? 0,
          });
        }
      }

      // Per-asset liquidation threshold weighting is already baked into
      // totalEffectiveCollateralUsd above, so we pass 10000 bps (100%) here
      // rather than re-applying a single flat threshold across all assets.
      // This mirrors the Solidity contracts' HF computation (see
      // BorrowLogic.calculateHealthFactor), which weights each collateral
      // asset by its own liquidationThreshold before summing.
      const healthFactor = computeHealthFactor(
        totalEffectiveCollateralUsd,
        BigInt(10000),
        totalDebtUsd,
      );

      return successResponse<IPositionData>(
        {
          userAddress,
          supplies,
          borrows,
          healthFactor: healthFactor.toString(),
          netApyBps: 0,
        },
        'Positions fetched',
      );
    } catch (err) {
      this.logger.error(err);
      return errorResponse(err, 'Failed to fetch positions');
    }
  }

  async getUserHealth(
    userAddress: string,
  ): Promise<
    IResponse<{ healthFactor: string; distanceToLiquidationUsd: string }>
  > {
    try {
      const result = await this.getUserPositions(userAddress);
      if (!result.status || !result.data)
        return errorResponse(null, 'No position data');

      const hf = result.data.healthFactor;
      const totalBorrowUsd = result.data.borrows.reduce(
        (acc, b) => acc + BigInt(b.amountUsd),
        BigInt(0),
      );
      const distanceToLiquidationUsd =
        totalBorrowUsd > BigInt(0)
          ? ((BigInt(hf) - RAY) * totalBorrowUsd) / RAY
          : BigInt(0);

      return successResponse(
        {
          healthFactor: hf,
          distanceToLiquidationUsd: distanceToLiquidationUsd.toString(),
        },
        'Health fetched',
      );
    } catch (err) {
      return errorResponse(err, 'Failed to fetch health');
    }
  }

  async getReserves() {
    try {
      const reserves = await this.reserveRepo.findAll();
      return successResponse(reserves, 'Reserves fetched');
    } catch (err) {
      return errorResponse(err, 'Failed to fetch reserves');
    }
  }
}
