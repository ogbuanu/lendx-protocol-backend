import { IndexerService } from '../../src/modules/indexer/services/indexer.service';

describe('IndexerService.applyEventToPosition (Fix 2: position tracking)', () => {
  let service: IndexerService;
  let mockPositionRepo: { findOne: jest.Mock; upsertPosition: jest.Mock };
  let mockChainEventRepo: any;
  let mockReserveRepo: any;
  let mockWeb3: any;

  const USER = '0xUserAddress0000000000000000000000000001';
  const ASSET = '0xAssetAddress000000000000000000000000001';
  const COLLATERAL_ASSET = '0xCollateralAsset00000000000000000000002';

  beforeEach(() => {
    mockPositionRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      upsertPosition: jest.fn().mockResolvedValue(undefined),
    };
    mockChainEventRepo = {};
    mockReserveRepo = {};
    mockWeb3 = {};

    service = new IndexerService(
      mockWeb3,
      mockChainEventRepo,
      mockReserveRepo,
      mockPositionRepo as any,
    );
  });

  it('Supply increases supplied', async () => {
    mockPositionRepo.findOne.mockResolvedValue({
      userAddress: USER.toLowerCase(),
      asset: ASSET.toLowerCase(),
      symbol: 'USDC',
      supplied: '1000',
      borrowed: '0',
    });

    await service.applyEventToPosition('Supply', USER, ASSET, '500');

    expect(mockPositionRepo.upsertPosition).toHaveBeenCalledWith({
      userAddress: USER.toLowerCase(),
      asset: ASSET.toLowerCase(),
      symbol: 'USDC',
      supplied: '1500',
      borrowed: '0',
    });
  });

  it('Borrow increases borrowed', async () => {
    mockPositionRepo.findOne.mockResolvedValue({
      userAddress: USER.toLowerCase(),
      asset: ASSET.toLowerCase(),
      symbol: 'USDC',
      supplied: '1000',
      borrowed: '200',
    });

    await service.applyEventToPosition('Borrow', USER, ASSET, '300');

    expect(mockPositionRepo.upsertPosition).toHaveBeenCalledWith({
      userAddress: USER.toLowerCase(),
      asset: ASSET.toLowerCase(),
      symbol: 'USDC',
      supplied: '1000',
      borrowed: '500',
    });
  });

  it('Repay decreases borrowed', async () => {
    mockPositionRepo.findOne.mockResolvedValue({
      userAddress: USER.toLowerCase(),
      asset: ASSET.toLowerCase(),
      symbol: 'USDC',
      supplied: '1000',
      borrowed: '500',
    });

    await service.applyEventToPosition('Repay', USER, ASSET, '200');

    expect(mockPositionRepo.upsertPosition).toHaveBeenCalledWith({
      userAddress: USER.toLowerCase(),
      asset: ASSET.toLowerCase(),
      symbol: 'USDC',
      supplied: '1000',
      borrowed: '300',
    });
  });

  it('Withdraw decreases supplied', async () => {
    mockPositionRepo.findOne.mockResolvedValue({
      userAddress: USER.toLowerCase(),
      asset: ASSET.toLowerCase(),
      symbol: 'USDC',
      supplied: '1000',
      borrowed: '0',
    });

    await service.applyEventToPosition('Withdraw', USER, ASSET, '400');

    expect(mockPositionRepo.upsertPosition).toHaveBeenCalledWith({
      userAddress: USER.toLowerCase(),
      asset: ASSET.toLowerCase(),
      symbol: 'USDC',
      supplied: '600',
      borrowed: '0',
    });
  });

  it('Repay floors borrowed at 0 and logs a warning instead of throwing', async () => {
    mockPositionRepo.findOne.mockResolvedValue({
      userAddress: USER.toLowerCase(),
      asset: ASSET.toLowerCase(),
      symbol: 'USDC',
      supplied: '1000',
      borrowed: '100',
    });
    const warnSpy = jest
      .spyOn((service as any).logger, 'warn')
      .mockImplementation(() => undefined);

    await expect(
      service.applyEventToPosition('Repay', USER, ASSET, '500'),
    ).resolves.not.toThrow();

    expect(mockPositionRepo.upsertPosition).toHaveBeenCalledWith({
      userAddress: USER.toLowerCase(),
      asset: ASSET.toLowerCase(),
      symbol: 'USDC',
      supplied: '1000',
      borrowed: '0',
    });
    expect(warnSpy).toHaveBeenCalled();
  });

  it('Withdraw floors supplied at 0 and logs a warning instead of throwing', async () => {
    mockPositionRepo.findOne.mockResolvedValue({
      userAddress: USER.toLowerCase(),
      asset: ASSET.toLowerCase(),
      symbol: 'USDC',
      supplied: '100',
      borrowed: '0',
    });
    const warnSpy = jest
      .spyOn((service as any).logger, 'warn')
      .mockImplementation(() => undefined);

    await service.applyEventToPosition('Withdraw', USER, ASSET, '9999');

    expect(mockPositionRepo.upsertPosition).toHaveBeenCalledWith({
      userAddress: USER.toLowerCase(),
      asset: ASSET.toLowerCase(),
      symbol: 'USDC',
      supplied: '0',
      borrowed: '0',
    });
    expect(warnSpy).toHaveBeenCalled();
  });

  it('Liquidation decreases both debt-side borrowed and collateral-side supplied', async () => {
    mockPositionRepo.findOne.mockImplementation(({ where }) => {
      if (where.asset === ASSET.toLowerCase()) {
        return Promise.resolve({
          userAddress: USER.toLowerCase(),
          asset: ASSET.toLowerCase(),
          symbol: 'USDC',
          supplied: '0',
          borrowed: '800',
        });
      }
      if (where.asset === COLLATERAL_ASSET.toLowerCase()) {
        return Promise.resolve({
          userAddress: USER.toLowerCase(),
          asset: COLLATERAL_ASSET.toLowerCase(),
          symbol: 'WETH',
          supplied: '1000',
          borrowed: '0',
        });
      }
      return Promise.resolve(null);
    });

    await service.applyEventToPosition('Liquidation', USER, ASSET, '300', {
      collateralAsset: COLLATERAL_ASSET,
      collateralSeized: '250',
      liquidator: '0xLiquidator',
    });

    // debt side: borrowed 800 -> 500
    expect(mockPositionRepo.upsertPosition).toHaveBeenCalledWith({
      userAddress: USER.toLowerCase(),
      asset: ASSET.toLowerCase(),
      symbol: 'USDC',
      supplied: '0',
      borrowed: '500',
    });
    // collateral side: supplied 1000 -> 750
    expect(mockPositionRepo.upsertPosition).toHaveBeenCalledWith({
      userAddress: USER.toLowerCase(),
      asset: COLLATERAL_ASSET.toLowerCase(),
      symbol: 'WETH',
      supplied: '750',
      borrowed: '0',
    });
    expect(mockPositionRepo.upsertPosition).toHaveBeenCalledTimes(2);
  });

  it('Liquidation floors both sides at 0 when seized/covered exceed balances', async () => {
    mockPositionRepo.findOne.mockImplementation(({ where }) => {
      if (where.asset === ASSET.toLowerCase()) {
        return Promise.resolve({
          userAddress: USER.toLowerCase(),
          asset: ASSET.toLowerCase(),
          symbol: 'USDC',
          supplied: '0',
          borrowed: '100',
        });
      }
      if (where.asset === COLLATERAL_ASSET.toLowerCase()) {
        return Promise.resolve({
          userAddress: USER.toLowerCase(),
          asset: COLLATERAL_ASSET.toLowerCase(),
          symbol: 'WETH',
          supplied: '50',
          borrowed: '0',
        });
      }
      return Promise.resolve(null);
    });
    jest
      .spyOn((service as any).logger, 'warn')
      .mockImplementation(() => undefined);

    await service.applyEventToPosition('Liquidation', USER, ASSET, '9999', {
      collateralAsset: COLLATERAL_ASSET,
      collateralSeized: '9999',
      liquidator: '0xLiquidator',
    });

    expect(mockPositionRepo.upsertPosition).toHaveBeenCalledWith(
      expect.objectContaining({ asset: ASSET.toLowerCase(), borrowed: '0' }),
    );
    expect(mockPositionRepo.upsertPosition).toHaveBeenCalledWith(
      expect.objectContaining({
        asset: COLLATERAL_ASSET.toLowerCase(),
        supplied: '0',
      }),
    );
  });

  it('FlashLoan does not touch any position', async () => {
    await service.applyEventToPosition('FlashLoan', USER, ASSET, '1000', {
      premium: '5',
    });

    expect(mockPositionRepo.findOne).not.toHaveBeenCalled();
    expect(mockPositionRepo.upsertPosition).not.toHaveBeenCalled();
  });

  it('creates a new position row with symbol resolved from SUPPORTED_ASSETS when none exists', async () => {
    // No SUPPORTED_ASSETS env vars are set in this test environment, so the
    // resolved symbol falls back to '' — verifying the fallback path itself
    // (rather than depending on env-configured addresses).
    mockPositionRepo.findOne.mockResolvedValue(null);

    await service.applyEventToPosition('Supply', USER, ASSET, '100');

    expect(mockPositionRepo.upsertPosition).toHaveBeenCalledWith({
      userAddress: USER.toLowerCase(),
      asset: ASSET.toLowerCase(),
      symbol: '',
      supplied: '100',
      borrowed: '0',
    });
  });
});
