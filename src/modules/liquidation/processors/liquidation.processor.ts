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

// Minimal human-readable ERC20 ABI — mirrors how PriceService declares a
// small Chainlink ABI rather than importing a full artifact.
const ERC20_ABI = [
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
];

// Re-approve once allowance drops below this floor. Using MaxUint256 / 2
// (rather than exactly 0) tolerates any partial spend without triggering
// a fresh approval tx on every liquidation.
const ALLOWANCE_THRESHOLD = ethers.MaxUint256 / 2n;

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
    const { userAddress, debtAsset, collateralAsset, debtUsdEstimate } =
      job.data;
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

      // The pool pulls debtAsset from the bot wallet via safeTransferFrom,
      // so the bot must have approved the pool as a spender beforehand.
      // Idempotent: skips the approve tx if allowance is already high.
      await this.ensureAllowance(
        debtAsset,
        this.web3Service.getLendingPoolAddress(),
      );

      // Estimate gas and check profitability
      const gasEstimate = await pool.liquidate.estimateGas(
        collateralAsset,
        debtAsset,
        userAddress,
        ethers.MaxUint256,
      );
      const gasPrice =
        (await this.web3Service.getHttpProvider().getFeeData()).gasPrice ??
        BigInt(1e9);
      const gasCostWei = gasEstimate * gasPrice;
      const ethPrice = await this.priceService.getPrice(WETH_ADDRESS);
      const gasCostUsd = (gasCostWei * ethPrice) / BigInt(1e18);

      // Real profitability estimate: the contract caps liquidation at 50%
      // of the debt (close factor) and pays a 5% bonus on the amount
      // seized, so the expected bonus is debtUsd * 50% * 5% = debtUsd * 2.5%.
      // debtUsdEstimate comes from the scanner (largest borrow's amountUsd,
      // 8-decimal Chainlink format) — see LiquidationService.scanAndEnqueue.
      const bonusEstimateUsd =
        (BigInt(debtUsdEstimate) * BigInt(250)) / BigInt(10000);

      if (!isLiquidationProfitable(bonusEstimateUsd, gasCostUsd)) {
        this.logger.warn(
          `Liquidation not profitable for ${userAddress} — skipping`,
        );
        await this.liquidationRepo.updateStatus(record.id, 'skipped');
        return;
      }

      const tx = await pool.liquidate(
        collateralAsset,
        debtAsset,
        userAddress,
        ethers.MaxUint256,
      );
      const receipt = await tx.wait();

      await this.liquidationRepo.updateStatus(
        record.id,
        'success',
        receipt.hash,
      );
      this.logger.log(`Liquidated ${userAddress} — tx: ${receipt.hash}`);
    } catch (err) {
      this.logger.error(
        `Liquidation failed for ${userAddress}: ${err.message}`,
      );
      await this.liquidationRepo.updateStatus(record.id, 'failed');
    }
  }

  // Ensures the bot wallet has granted the pool a sufficient allowance to
  // pull `tokenAddress` (the debt asset) via safeTransferFrom during
  // liquidate(). Idempotent — only sends an approve tx when the current
  // allowance has fallen below ALLOWANCE_THRESHOLD.
  private async ensureAllowance(
    tokenAddress: string,
    spender: string,
  ): Promise<void> {
    const signer = this.web3Service.getBotSigner();
    const token = new ethers.Contract(tokenAddress, ERC20_ABI, signer);

    const currentAllowance: bigint = await token.allowance(
      signer.address,
      spender,
    );
    if (currentAllowance >= ALLOWANCE_THRESHOLD) return;

    this.logger.log(`Approving pool ${spender} to spend ${tokenAddress}`);
    const tx = await token.approve(spender, ethers.MaxUint256);
    await tx.wait();
  }
}
