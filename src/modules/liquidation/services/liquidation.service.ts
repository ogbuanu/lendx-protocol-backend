import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Cron } from '@nestjs/schedule';
import { PositionRepository } from '../../position/repositories/position.repository';
import { PositionService } from '../../position/services/position.service';
import { QUEUES, HEALTH_FACTOR_BOT_THRESHOLD, RAY } from '../../../commons/constants';

const SCAN_INTERVAL_MS = 15_000;

@Injectable()
export class LiquidationService {
  private readonly logger = new Logger(LiquidationService.name);

  constructor(
    @InjectQueue(QUEUES.LIQUIDATION_EXECUTE) private readonly executeQueue: Queue,
    private readonly positionRepo: PositionRepository,
    private readonly positionService: PositionService,
  ) {}

  @Cron(`*/${SCAN_INTERVAL_MS / 1000} * * * * *`)
  async scanAndEnqueue() {
    this.logger.debug('Scanning for at-risk positions...');
    try {
      const borrowerRows = await this.positionRepo.findAllBorrowers();

      // Health factor is a user-level (cross-asset) figure: a user may
      // supply WETH and borrow USDC, so HF can never be computed from a
      // single position row (that row's own supplied/borrowed pair is
      // usually one-sided — see Task 6's PositionService.getUserPositions,
      // which already aggregates every asset per user before computing HF).
      // Collect distinct userAddresses here and reuse that logic instead of
      // re-deriving HF per-row.
      const distinctUsers = Array.from(
        new Set(borrowerRows.map((pos) => pos.userAddress)),
      );

      for (const userAddress of distinctUsers) {
        const result = await this.positionService.getUserPositions(userAddress);

        if (!result.status || !result.data) {
          this.logger.warn(`Skipping ${userAddress} — no position data`);
          continue;
        }

        const { supplies, borrows, healthFactor } = result.data;
        const hf = BigInt(healthFactor);

        if (hf >= HEALTH_FACTOR_BOT_THRESHOLD) continue;

        this.logger.log(
          `At-risk position: ${userAddress} HF=${Number(hf) / Number(RAY)}`,
        );

        const largestBorrow = borrows.reduce(
          (max, b) => (BigInt(b.amountUsd) > BigInt(max.amountUsd) ? b : max),
          borrows[0],
        );

        if (!largestBorrow) {
          // No borrows but HF below threshold shouldn't happen (HF is
          // infinite with zero debt), but guard anyway.
          this.logger.warn(`Skipping ${userAddress} — no borrow positions`);
          continue;
        }

        let collateralAsset: string;
        if (supplies.length > 0) {
          const largestSupply = supplies.reduce(
            (max, s) => (BigInt(s.amountUsd) > BigInt(max.amountUsd) ? s : max),
            supplies[0],
          );
          collateralAsset = largestSupply.asset;
        } else {
          // Data anomaly: user has debt but zero recorded collateral.
          // Fall back to the debt asset so the job payload stays well-formed;
          // the on-chain liquidate() call will simply revert harmlessly.
          this.logger.warn(
            `${userAddress} has borrows but no supplies — enqueuing with fallback collateralAsset`,
          );
          collateralAsset = largestBorrow.asset;
        }

        await this.executeQueue.add(
          'liquidate',
          {
            userAddress,
            debtAsset: largestBorrow.asset,
            collateralAsset,
            hf: hf.toString(),
            debtUsdEstimate: largestBorrow.amountUsd,
          },
          {
            attempts: 2,
            backoff: { type: 'exponential', delay: 3000 },
            removeOnComplete: true,
            removeOnFail: 100,
            // Stable per-user jobId so a slow, tx-confirming liquidation
            // that's still waiting/active blocks re-enqueue on the next
            // 15s scan tick — otherwise concurrent liquidate() calls for
            // the same user spawn, revert, and waste gas.
            jobId: `liquidate:${userAddress}`,
          },
        );
      }
    } catch (err) {
      this.logger.error(`Scan failed: ${err.message}`);
    }
  }
}
