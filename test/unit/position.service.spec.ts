import { PositionService } from '../../src/modules/position/services/position.service';
import { computeHealthFactor } from '../../src/commons/utils/helper';
import { RAY } from '../../src/commons/constants';

describe('Position health factor integration', () => {
  it('HF above 1 for 2 ETH collateral ($4000), $1600 USDC debt', () => {
    const collateralUsd = BigInt('400000000000'); // $4000 in 8 decimals
    const debtUsd = BigInt('160000000000'); // $1600 in 8 decimals
    const hf = computeHealthFactor(collateralUsd, BigInt(8250), debtUsd);
    expect(hf > RAY).toBe(true);
  });

  it('HF below 1 after ETH price drop (collateral falls to $1800)', () => {
    const collateralUsd = BigInt('180000000000'); // $1800
    const debtUsd = BigInt('160000000000'); // $1600
    const hf = computeHealthFactor(collateralUsd, BigInt(8250), debtUsd);
    // HF = (1800 * 0.825) / 1600 = 0.928 < 1
    expect(hf < RAY).toBe(true);
  });
});

describe('PositionService.getUserPositions - per-asset liquidation threshold weighting', () => {
  const USER = '0xUserAddress0000000000000000000000000001';
  const WETH = '0xweth00000000000000000000000000000000001';
  const WBTC = '0xwbtc00000000000000000000000000000000002';
  const USDC = '0xusdc00000000000000000000000000000000003';

  let mockPositionRepo: { findByUser: jest.Mock };
  let mockReserveRepo: { findByAsset: jest.Mock; findAll: jest.Mock };
  let mockPriceService: { getPrices: jest.Mock; getPrice: jest.Mock };
  let service: PositionService;

  beforeEach(() => {
    mockPositionRepo = { findByUser: jest.fn() };
    mockReserveRepo = { findByAsset: jest.fn(), findAll: jest.fn() };
    mockPriceService = { getPrices: jest.fn(), getPrice: jest.fn() };

    service = new PositionService(
      mockPositionRepo as any,
      mockReserveRepo as any,
      mockPriceService as any,
    );
  });

  it('weights each collateral asset by its own liquidationThresholdBps (WETH 8250 vs WBTC 7500) instead of a flat 8250 across all assets', async () => {
    // Positions: $10,000 WETH supplied (threshold 8250 = 82.5%),
    //            $10,000 WBTC supplied (threshold 7500 = 75%),
    //            $10,000 USDC borrowed.
    mockPositionRepo.findByUser.mockResolvedValue([
      {
        userAddress: USER.toLowerCase(),
        asset: WETH,
        symbol: 'WETH',
        supplied: (10000n * 10n ** 18n).toString(), // 10,000 WETH-units at $1/unit price below
        borrowed: '0',
      },
      {
        userAddress: USER.toLowerCase(),
        asset: WBTC,
        symbol: 'WBTC',
        supplied: (10000n * 10n ** 18n).toString(),
        borrowed: '0',
      },
      {
        userAddress: USER.toLowerCase(),
        asset: USDC,
        symbol: 'USDC',
        supplied: '0',
        borrowed: (10000n * 10n ** 18n).toString(),
      },
    ]);

    // $1 price for every asset, 18 decimals, so amountUsd == supplied/borrowed units == 10000 (8-decimal USD)
    const price = 10n ** 8n; // $1.00 in 8-decimal Chainlink format
    mockPriceService.getPrices.mockResolvedValue(
      new Map([
        [WETH, price],
        [WBTC, price],
        [USDC, price],
      ]),
    );

    mockReserveRepo.findByAsset.mockImplementation((asset: string) => {
      if (asset === WETH)
        return Promise.resolve({
          decimals: 18,
          liquidationThresholdBps: 8250,
          supplyApyBps: 0,
          borrowApyBps: 0,
        });
      if (asset === WBTC)
        return Promise.resolve({
          decimals: 18,
          liquidationThresholdBps: 7500,
          supplyApyBps: 0,
          borrowApyBps: 0,
        });
      if (asset === USDC)
        return Promise.resolve({
          decimals: 18,
          liquidationThresholdBps: 8250,
          supplyApyBps: 0,
          borrowApyBps: 0,
        });
      return Promise.resolve(null);
    });

    const result = await service.getUserPositions(USER);

    expect(result.status).toBe(true);
    const hf = BigInt(result.data!.healthFactor);

    // Effective collateral = 10000*0.825 + 10000*0.75 = 8250 + 7500 = 15750 (USD, 8 decimals)
    // Debt = 10000 (USD, 8 decimals)
    // HF = effectiveCollateral * RAY / debt = 1.575 in ray
    const expectedHf = computeHealthFactor(
      BigInt('1575000000000'), // 15750 * 1e8
      BigInt(10000),
      BigInt('1000000000000'), // 10000 * 1e8
    );

    expect(hf).toBe(expectedHf);

    // Sanity: this is materially different from (and lower than) what a flat
    // 8250 bps threshold applied to total collateral ($20,000) would produce,
    // proving the per-asset weighting is actually being applied.
    const flatThresholdHf = computeHealthFactor(
      BigInt('2000000000000'), // 20000 * 1e8 total collateral
      BigInt(8250),
      BigInt('1000000000000'),
    );
    expect(hf).not.toBe(flatThresholdHf);
    expect(hf < flatThresholdHf).toBe(true);
  });
});
