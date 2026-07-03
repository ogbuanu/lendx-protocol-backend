import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Cron } from '@nestjs/schedule';
import { PositionRepository } from '../../position/repositories/position.repository';
import { PositionService } from '../../position/services/position.service';
import { AlertService } from '../../alert/services/alert.service';
import { AlertSubscriptionRepository } from '../../alert/repositories/alert-subscription.repository';
import { LendXGateway } from '../../websocket/websocket.gateway';
import {
  QUEUES,
  HEALTH_FACTOR_BOT_THRESHOLD,
  RAY,
} from '../../../commons/constants';

const SCAN_INTERVAL_MS = 15_000;

@Injectable()
export class LiquidationService {
  private readonly logger = new Logger(LiquidationService.name);

  constructor(
    @InjectQueue(QUEUES.LIQUIDATION_EXECUTE)
    private readonly executeQueue: Queue,
    private readonly positionRepo: PositionRepository,
    private readonly positionService: PositionService,
    private readonly alertService: AlertService,
    private readonly alertSubscriptionRepo: AlertSubscriptionRepository,
    private readonly gateway: LendXGateway,
  ) {}

  /**
   * Best-effort notification side-effect run for every user the scanner
   * evaluates (not just those below the liquidation bot threshold — alert
   * subscribers should be warned earlier than the bot would act). Always
   * pushes the live HF over the socket; additionally emails the user's
   * subscribed address if one exists and their HF has dropped below their
   * personal alertThreshold. Never throws — a notification failure must
   * never block liquidation enqueueing.
   */
  private async notify(userAddress: string, hf: bigint): Promise<void> {
    try {
      this.gateway.emitHealthFactor(userAddress, hf.toString());

      const sub = await this.alertSubscriptionRepo.findByAddress(userAddress);
      if (!sub) return;

      // alertThreshold is stored as a decimal string (e.g. '1.1'). Convert
      // to a ray bigint the same way HF is expressed elsewhere: multiply by
      // 1e4 first (numeric column has scale 4) to stay in integer math,
      // then scale up to ray and divide back down by 1e4.
      const thresholdRay =
        (BigInt(Math.round(Number(sub.alertThreshold) * 1e4)) * RAY) /
        BigInt(1e4);

      if (hf < thresholdRay) {
        const humanReadableHf = (Number(hf) / Number(RAY)).toFixed(4);
        await this.alertService.sendHealthFactorAlert(
          sub.email,
          userAddress,
          humanReadableHf,
        );
      }
    } catch (err) {
      this.logger.error(
        `Notification failed for ${userAddress}: ${err.message}`,
      );
    }
  }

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

        // Notifications are evaluated for every user the scanner looks at
        // (not gated on the liquidation bot threshold below) so that alert
        // subscribers are warned before the bot would actually liquidate.
        // Best-effort: never allowed to block or fail the enqueue decision.
        await this.notify(userAddress, hf);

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
