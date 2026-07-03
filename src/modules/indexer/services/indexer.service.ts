import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { ethers } from 'ethers';
import { Web3Service } from '../../../commons/web3/web3.service';
import { ChainEventRepository } from '../repositories/chain-event.repository';
import { ReserveRepository } from '../repositories/reserve.repository';
import { PositionRepository } from '../../position/repositories/position.repository';
import { Reserve } from '../entities/reserve.entity';
import * as LendingPoolABI from '../../../commons/configs/abis/LendingPool.json';
import { SUPPORTED_ASSETS } from '../../../commons/constants';

export type PositionEventName =
  'Supply' | 'Withdraw' | 'Borrow' | 'Repay' | 'Liquidation' | 'FlashLoan';

export interface LiquidationMetadata {
  collateralAsset: string;
  collateralSeized: string;
  liquidator: string;
}

@Injectable()
export class IndexerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IndexerService.name);
  private contract: ethers.Contract;

  constructor(
    private readonly web3Service: Web3Service,
    private readonly chainEventRepo: ChainEventRepository,
    private readonly reserveRepo: ReserveRepository,
    private readonly positionRepo: PositionRepository,
  ) {}

  async onModuleInit() {
    const provider = this.web3Service.getProvider();
    const poolAddress = this.web3Service.getLendingPoolAddress();
    this.contract = new ethers.Contract(poolAddress, LendingPoolABI, provider);

    await this.seedReserves();
    this.attachEventListeners();
    this.logger.log('IndexerService: listening for on-chain events');
  }

  async onModuleDestroy() {
    this.contract?.removeAllListeners();
    this.logger.log('IndexerService: removed all event listeners');
  }

  private attachEventListeners() {
    this.contract.on(
      'Supply',
      async (
        asset: string,
        user: string,
        amount: bigint,
        event: ethers.ContractEventPayload,
      ) => {
        await this.handleEvent('Supply', user, asset, amount, event.log);
      },
    );
    this.contract.on(
      'Borrow',
      async (
        asset: string,
        user: string,
        amount: bigint,
        event: ethers.ContractEventPayload,
      ) => {
        await this.handleEvent('Borrow', user, asset, amount, event.log);
      },
    );
    this.contract.on(
      'Repay',
      async (
        asset: string,
        user: string,
        amount: bigint,
        event: ethers.ContractEventPayload,
      ) => {
        await this.handleEvent('Repay', user, asset, amount, event.log);
      },
    );
    this.contract.on(
      'Withdraw',
      async (
        asset: string,
        user: string,
        amount: bigint,
        event: ethers.ContractEventPayload,
      ) => {
        await this.handleEvent('Withdraw', user, asset, amount, event.log);
      },
    );
    this.contract.on(
      'Liquidation',
      async (
        collateralAsset: string,
        debtAsset: string,
        user: string,
        debtToCover: bigint,
        collateralSeized: bigint,
        liquidator: string,
        event: ethers.ContractEventPayload,
      ) => {
        await this.handleEvent(
          'Liquidation',
          user,
          debtAsset,
          debtToCover,
          event.log,
          {
            collateralAsset,
            collateralSeized: collateralSeized.toString(),
            liquidator,
          },
        );
      },
    );
    this.contract.on(
      'FlashLoan',
      async (
        receiver: string,
        asset: string,
        amount: bigint,
        premium: bigint,
        event: ethers.ContractEventPayload,
      ) => {
        await this.handleEvent(
          'FlashLoan',
          receiver,
          asset,
          amount,
          event.log,
          {
            premium: premium.toString(),
          },
        );
      },
    );
  }

  private async handleEvent(
    eventName: PositionEventName,
    user: string,
    asset: string,
    amount: bigint,
    log: ethers.EventLog,
    metadata: Record<string, any> = {},
  ) {
    try {
      await this.chainEventRepo.createEvent({
        eventName,
        userAddress: user.toLowerCase(),
        asset: asset.toLowerCase(),
        amount: amount.toString(),
        txHash: log.transactionHash,
        logIndex: log.index,
        blockNumber: log.blockNumber,
        metadata,
      });
      this.logger.debug(
        `Indexed ${eventName} for ${user} — block ${log.blockNumber}`,
      );

      await this.applyEventToPosition(
        eventName,
        user,
        asset,
        amount.toString(),
        metadata,
      );
    } catch (err) {
      this.logger.error(`Failed to index ${eventName}: ${err.message}`);
    }
  }

  /**
   * Applies the position-side effect of an indexed event. Exposed as a
   * standalone method (rather than folded into handleEvent) so it can be
   * unit-tested with a mocked PositionRepository, independent of any live
   * on-chain subscription.
   */
  async applyEventToPosition(
    eventName: PositionEventName,
    user: string,
    asset: string,
    amount: string,
    metadata: Record<string, any> = {},
  ): Promise<void> {
    const userAddress = user.toLowerCase();

    switch (eventName) {
      case 'Supply':
        await this.adjustPositionField(
          userAddress,
          asset,
          'supplied',
          amount,
          'add',
        );
        return;
      case 'Withdraw':
        await this.adjustPositionField(
          userAddress,
          asset,
          'supplied',
          amount,
          'subtract',
        );
        return;
      case 'Borrow':
        await this.adjustPositionField(
          userAddress,
          asset,
          'borrowed',
          amount,
          'add',
        );
        return;
      case 'Repay':
        await this.adjustPositionField(
          userAddress,
          asset,
          'borrowed',
          amount,
          'subtract',
        );
        return;
      case 'Liquidation': {
        const { collateralAsset, collateralSeized } =
          metadata as LiquidationMetadata;
        await this.adjustPositionField(
          userAddress,
          asset,
          'borrowed',
          amount,
          'subtract',
        );
        await this.adjustPositionField(
          userAddress,
          collateralAsset,
          'supplied',
          collateralSeized,
          'subtract',
        );
        return;
      }
      case 'FlashLoan':
        // FlashLoan does not change any user position.
        return;
    }
  }

  private async adjustPositionField(
    userAddress: string,
    asset: string,
    field: 'supplied' | 'borrowed',
    amount: string,
    direction: 'add' | 'subtract',
  ): Promise<void> {
    const assetAddress = asset.toLowerCase();
    const existing = await this.positionRepo.findOne({
      where: { userAddress, asset: assetAddress },
    });

    const current = BigInt(existing?.[field] ?? '0');
    const delta = BigInt(amount);
    let next = direction === 'add' ? current + delta : current - delta;

    if (next < BigInt(0)) {
      this.logger.warn(
        `Position ${field} would go negative for user ${userAddress} asset ${assetAddress} ` +
          `(current=${current}, delta=${delta}, direction=${direction}). Flooring at 0.`,
      );
      next = BigInt(0);
    }

    await this.positionRepo.upsertPosition({
      userAddress,
      asset: assetAddress,
      symbol: existing?.symbol ?? this.resolveSymbol(assetAddress),
      supplied:
        field === 'supplied' ? next.toString() : (existing?.supplied ?? '0'),
      borrowed:
        field === 'borrowed' ? next.toString() : (existing?.borrowed ?? '0'),
    });
  }

  private resolveSymbol(assetAddress: string): string {
    const match = Object.values(SUPPORTED_ASSETS).find(
      (info) => info.address.toLowerCase() === assetAddress,
    );
    return match?.symbol ?? '';
  }

  private async seedReserves() {
    for (const [symbol, info] of Object.entries(SUPPORTED_ASSETS)) {
      await this.reserveRepo.upsertReserve({
        asset: info.address.toLowerCase(),
        symbol,
        decimals: info.decimals,
        lTokenAddress: '',
        debtTokenAddress: '',
      });
    }
  }

  async getReserves(): Promise<Reserve[]> {
    return this.reserveRepo.findAll();
  }
}
