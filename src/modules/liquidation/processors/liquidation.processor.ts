import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { ethers } from 'ethers';
import { Web3Service } from '../../../commons/web3/web3.service';
import { PriceService } from '../../price/services/price.service';
import { LiquidationRepository } from '../repositories/liquidation.repository';
import { isLiquidationProfitable } from '../../../commons/utils/helper';
import { QUEUES } from '../../../commons/constants';

// WETH/USD Chainlink feed key used elsewhere in the codebase (PriceService)
// to price gas cost in USD.
const WETH_ADDRESS = '0x7b79995e5f793A07Bc00c21412e50Ecae098E7f9';

@Processor(QUEUES.LIQUIDATION_EXECUTE)
export class LiquidationProcessor extends WorkerHost {
  private readonly logger = new Logger(LiquidationProcessor.name);

  constructor(
    private readonly web3Service: Web3Service,
    private readonly priceService: PriceService,
    private readonly liquidationRepo: LiquidationRepository,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    const { userAddress, debtAsset, collateralAsset, debtUsdEstimate } = job.data;
    this.logger.log(`Processing liquidation for ${userAddress}`);

    const record = await this.liquidationRepo.createRecord({
      userAddress,
      collateralAsset,
      debtAsset,
      debtCovered: '0',
      collateralSeized: '0',
      status: 'pending',
    });

    try {
      const pool = this.web3Service.getLendingPool();

      // Estimate gas and check profitability
      const gasEstimate = await pool.liquidate.estimateGas(
        collateralAsset,
        debtAsset,
        userAddress,
        ethers.MaxUint256,
      );
      const gasPrice = (await this.web3Service.getHttpProvider().getFeeData()).gasPrice ?? BigInt(1e9);
      const gasCostWei = gasEstimate * gasPrice;
      const ethPrice = await this.priceService.getPrice(WETH_ADDRESS);
      const gasCostUsd = (gasCostWei * ethPrice) / BigInt(1e18);

      // Real profitability estimate: the contract caps liquidation at 50%
      // of the debt (close factor) and pays a 5% bonus on the amount
      // seized, so the expected bonus is debtUsd * 50% * 5% = debtUsd * 2.5%.
      // debtUsdEstimate comes from the scanner (largest borrow's amountUsd,
      // 8-decimal Chainlink format) — see LiquidationService.scanAndEnqueue.
      const bonusEstimateUsd = (BigInt(debtUsdEstimate) * BigInt(250)) / BigInt(10000);

      if (!isLiquidationProfitable(bonusEstimateUsd, gasCostUsd)) {
        this.logger.warn(`Liquidation not profitable for ${userAddress} — skipping`);
        await this.liquidationRepo.updateStatus(record.id, 'failed');
        return;
      }

      const tx = await pool.liquidate(collateralAsset, debtAsset, userAddress, ethers.MaxUint256);
      const receipt = await tx.wait();

      await this.liquidationRepo.updateStatus(record.id, 'success', receipt.hash);
      this.logger.log(`Liquidated ${userAddress} — tx: ${receipt.hash}`);
    } catch (err) {
      this.logger.error(`Liquidation failed for ${userAddress}: ${err.message}`);
      await this.liquidationRepo.updateStatus(record.id, 'failed');
    }
  }
}
