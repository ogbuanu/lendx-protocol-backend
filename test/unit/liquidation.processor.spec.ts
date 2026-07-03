import { LiquidationProcessor } from '../../src/modules/liquidation/processors/liquidation.processor';

describe('LiquidationProcessor.process', () => {
  const USER = '0xuser0000000000000000000000000000000001';
  const WETH = '0x7b79995e5f793A07Bc00c21412e50Ecae098E7f9';
  const USDC = '0xusdc00000000000000000000000000000000003';

  let mockPool: {
    liquidate: jest.Mock & { estimateGas: jest.Mock };
  };
  let mockWeb3Service: {
    getLendingPool: jest.Mock;
    getHttpProvider: jest.Mock;
  };
  let mockPriceService: { getPrice: jest.Mock };
  let mockLiquidationRepo: { createRecord: jest.Mock; updateStatus: jest.Mock };
  let processor: LiquidationProcessor;

  const jobData = {
    userAddress: USER,
    debtAsset: USDC,
    collateralAsset: WETH,
    hf: '900000000000000000000000000', // 0.9 in ray
    debtUsdEstimate: '180000000000', // $1800 in 8-decimal Chainlink format
  };

  beforeEach(() => {
    const liquidateFn: any = jest.fn();
    liquidateFn.estimateGas = jest.fn().mockResolvedValue(BigInt(200000));

    mockPool = { liquidate: liquidateFn };

    mockWeb3Service = {
      getLendingPool: jest.fn().mockReturnValue(mockPool),
      getHttpProvider: jest.fn().mockReturnValue({
        getFeeData: jest.fn().mockResolvedValue({ gasPrice: BigInt(20_000_000_000) }), // 20 gwei
      }),
    };

    mockPriceService = { getPrice: jest.fn() };
    mockLiquidationRepo = {
      createRecord: jest.fn().mockResolvedValue({ id: 'record-1' }),
      updateStatus: jest.fn(),
    };

    processor = new LiquidationProcessor(
      mockWeb3Service as any,
      mockPriceService as any,
      mockLiquidationRepo as any,
    );
  });

  function makeJob(data: any = jobData) {
    return { data } as any;
  }

  it('profitable path: calls pool.liquidate and marks the record success with the tx hash', async () => {
    // Gas: 200,000 gas * 20 gwei = 0.004 ETH. ETH price = $2000 (8-decimal: 200000000000)
    // gasCostUsd = 0.004 * 2000 = $8 => 800000000 (8 decimals)
    mockPriceService.getPrice.mockResolvedValue(200000000000n); // $2000 ETH
    mockPool.liquidate.mockResolvedValue({
      wait: jest.fn().mockResolvedValue({ hash: '0xdeadbeef' }),
    });

    await processor.process(makeJob());

    expect(mockLiquidationRepo.createRecord).toHaveBeenCalledWith({
      userAddress: USER,
      collateralAsset: WETH,
      debtAsset: USDC,
      debtCovered: '0',
      collateralSeized: '0',
      status: 'pending',
    });

    // bonusEstimateUsd = 180000000000 * 250 / 10000 = 4,500,000,000 ($45)
    // gasCostUsd should be well below that at $2000 ETH / 20 gwei / 200k gas
    expect(mockPool.liquidate).toHaveBeenCalledWith(WETH, USDC, USER, expect.anything());
    expect(mockLiquidationRepo.updateStatus).toHaveBeenCalledWith('record-1', 'success', '0xdeadbeef');
  });

  it('unprofitable path: skips the on-chain call and marks the record failed', async () => {
    // Push ETH price sky-high so gas cost dwarfs the bonus estimate.
    // bonus = $45 fixed by debtUsdEstimate. Make gasCostUsd huge: ETH = $10,000,000 (8 decimals: 1e15)
    mockPriceService.getPrice.mockResolvedValue(1_000_000_000_000_000n);

    await processor.process(makeJob());

    expect(mockPool.liquidate).not.toHaveBeenCalled();
    expect(mockLiquidationRepo.updateStatus).toHaveBeenCalledWith('record-1', 'failed');
  });

  it('thrown error path: marks the record failed without throwing out of process()', async () => {
    mockPriceService.getPrice.mockResolvedValue(200000000000n);
    mockPool.liquidate.mockImplementation(() => {
      throw new Error('RPC boom');
    });

    await expect(processor.process(makeJob())).resolves.toBeUndefined();
    expect(mockLiquidationRepo.updateStatus).toHaveBeenCalledWith('record-1', 'failed');
  });

  it('thrown error path (gas estimation failure): marks the record failed without throwing', async () => {
    mockPool.liquidate.estimateGas.mockRejectedValue(new Error('cannot estimate gas'));

    await expect(processor.process(makeJob())).resolves.toBeUndefined();
    expect(mockLiquidationRepo.updateStatus).toHaveBeenCalledWith('record-1', 'failed');
    expect(mockPool.liquidate).not.toHaveBeenCalled();
  });
});
