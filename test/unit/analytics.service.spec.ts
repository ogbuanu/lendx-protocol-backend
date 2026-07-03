import { AnalyticsService } from '../../src/modules/analytics/services/analytics.service';
import { PriceSnapshotRepository } from '../../src/modules/analytics/repositories/price-snapshot.repository';
import { ReserveRepository } from '../../src/modules/indexer/repositories/reserve.repository';
import { LiquidationRepository } from '../../src/modules/liquidation/repositories/liquidation.repository';
import { PositionRepository } from '../../src/modules/position/repositories/position.repository';
import { PriceService } from '../../src/modules/price/services/price.service';

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let snapshotRepo: jest.Mocked<PriceSnapshotRepository>;
  let reserveRepo: jest.Mocked<ReserveRepository>;
  let liquidationRepo: jest.Mocked<LiquidationRepository>;
  let positionRepo: jest.Mocked<PositionRepository>;
  let priceService: jest.Mocked<PriceService>;

  beforeEach(() => {
    snapshotRepo = {
      createSnapshot: jest.fn(),
      findByAssetSince: jest.fn(),
    } as any;
    reserveRepo = {
      findAll: jest.fn(),
    } as any;
    liquidationRepo = {
      findRecent: jest.fn(),
      countSince: jest.fn(),
    } as any;
    positionRepo = {
      getAssetTotals: jest.fn(),
      countActiveUsers: jest.fn(),
    } as any;
    priceService = {
      getPrice: jest.fn(),
      getPrices: jest.fn(),
    } as any;

    service = new AnalyticsService(
      snapshotRepo,
      reserveRepo,
      liquidationRepo,
      positionRepo,
      priceService,
    );
  });

  describe('getSummary', () => {
    it('computes TVL and totalBorrows in USD from PositionRepository asset totals (NOT the stale reserves columns), using BigInt math', async () => {
      const weth = '0xweth';
      const usdc = '0xusdc';
      // Reserve rows still carry stale/zeroed totalSupply/totalBorrows —
      // seeded once at indexer startup and never updated. getSummary must
      // NOT read them; it must read PositionRepository.getAssetTotals
      // instead. Leaving these at '0' here is the regression guard: if the
      // implementation reverts to reading reserve.totalSupply/totalBorrows,
      // tvlUsd/totalBorrowsUsd collapse back to '0' and this test fails.
      reserveRepo.findAll.mockResolvedValue([
        {
          asset: weth,
          symbol: 'WETH',
          decimals: 18,
          totalSupply: '0',
          totalBorrows: '0',
        } as any,
        {
          asset: usdc,
          symbol: 'USDC',
          decimals: 6,
          totalSupply: '0',
          totalBorrows: '0',
        } as any,
      ]);

      positionRepo.getAssetTotals.mockImplementation(async (asset: string) => {
        if (asset === weth) {
          return {
            supplied: (10n ** 18n).toString(), // 1 WETH
            borrowed: (5n * 10n ** 17n).toString(), // 0.5 WETH
          };
        }
        if (asset === usdc) {
          return {
            supplied: (1000n * 10n ** 6n).toString(), // 1000 USDC
            borrowed: (200n * 10n ** 6n).toString(), // 200 USDC
          };
        }
        return { supplied: '0', borrowed: '0' };
      });
      positionRepo.countActiveUsers.mockResolvedValue(7);

      // Chainlink-format prices: 8 decimals. WETH = $2000, USDC = $1
      const prices = new Map<string, bigint>([
        [weth, 2000n * 10n ** 8n],
        [usdc, 1n * 10n ** 8n],
      ]);
      priceService.getPrices.mockResolvedValue(prices);
      liquidationRepo.countSince.mockResolvedValue(3);

      const result = await service.getSummary();

      expect(result.status).toBe(true);
      // TVL = (1 WETH * $2000) + (1000 USDC * $1) = $2000 + $1000 = $3000
      // expressed in 8-decimal Chainlink units
      const expectedTvl = 2000n * 10n ** 8n + 1000n * 10n ** 8n;
      // totalBorrows = (0.5 WETH * $2000) + (200 USDC * $1) = $1000 + $200 = $1200
      const expectedBorrows = 1000n * 10n ** 8n + 200n * 10n ** 8n;

      expect(result.data?.tvlUsd).toBe(expectedTvl.toString());
      expect(result.data?.totalBorrowsUsd).toBe(expectedBorrows.toString());
      expect(BigInt(result.data!.tvlUsd)).toBeGreaterThan(0n);
      expect(BigInt(result.data!.totalBorrowsUsd)).toBeGreaterThan(0n);
      expect(result.data?.liquidations24h).toBe(3);
      expect(result.data?.activeUsers).toBe(7);
      expect(positionRepo.getAssetTotals).toHaveBeenCalledWith(weth);
      expect(positionRepo.getAssetTotals).toHaveBeenCalledWith(usdc);
    });

    it('defaults missing prices to zero instead of throwing', async () => {
      reserveRepo.findAll.mockResolvedValue([
        {
          asset: '0xmissing',
          symbol: 'MISSING',
          decimals: 18,
          totalSupply: '0',
          totalBorrows: '0',
        } as any,
      ]);
      positionRepo.getAssetTotals.mockResolvedValue({
        supplied: (10n ** 18n).toString(),
        borrowed: '0',
      });
      positionRepo.countActiveUsers.mockResolvedValue(0);
      priceService.getPrices.mockResolvedValue(new Map());
      liquidationRepo.countSince.mockResolvedValue(0);

      const result = await service.getSummary();

      expect(result.status).toBe(true);
      expect(result.data?.tvlUsd).toBe('0');
      expect(result.data?.totalBorrowsUsd).toBe('0');
    });

    it('returns errorResponse when a repository call throws', async () => {
      reserveRepo.findAll.mockRejectedValue(new Error('db down'));

      const result = await service.getSummary();

      expect(result.status).toBe(false);
      expect(result.data).toBeNull();
    });
  });

  describe('getApyHistory', () => {
    it('parses "30d" range into a 30-day since window', async () => {
      snapshotRepo.findByAssetSince.mockResolvedValue([]);
      const before = Date.now();

      await service.getApyHistory('0xasset', '30d');

      const [assetArg, sinceArg] = snapshotRepo.findByAssetSince.mock.calls[0];
      expect(assetArg).toBe('0xasset');
      const expectedSince = before - 30 * 86400_000;
      expect(sinceArg.getTime()).toBeGreaterThanOrEqual(expectedSince - 1000);
      expect(sinceArg.getTime()).toBeLessThanOrEqual(
        Date.now() - 29 * 86400_000,
      );
    });

    it('parses "90d" range into a 90-day since window', async () => {
      snapshotRepo.findByAssetSince.mockResolvedValue([]);
      const before = Date.now();

      await service.getApyHistory('0xasset', '90d');

      const [, sinceArg] = snapshotRepo.findByAssetSince.mock.calls[0];
      const expectedSince = before - 90 * 86400_000;
      expect(sinceArg.getTime()).toBeGreaterThanOrEqual(expectedSince - 1000);
    });

    it('defaults unknown/empty range to 7 days', async () => {
      snapshotRepo.findByAssetSince.mockResolvedValue([]);
      const before = Date.now();

      await service.getApyHistory('0xasset', 'bogus');

      const [, sinceArg] = snapshotRepo.findByAssetSince.mock.calls[0];
      const expectedSince = before - 7 * 86400_000;
      expect(sinceArg.getTime()).toBeGreaterThanOrEqual(expectedSince - 1000);
    });

    it('returns errorResponse when the repository throws', async () => {
      snapshotRepo.findByAssetSince.mockRejectedValue(new Error('boom'));

      const result = await service.getApyHistory('0xasset', '7d');

      expect(result.status).toBe(false);
      expect(result.data).toBeNull();
    });
  });

  describe('getLiquidations', () => {
    it('returns recent liquidations from the repository', async () => {
      const liquidations = [{ id: '1' }, { id: '2' }] as any;
      liquidationRepo.findRecent.mockResolvedValue(liquidations);

      const result = await service.getLiquidations();

      expect(liquidationRepo.findRecent).toHaveBeenCalledWith(50);
      expect(result.status).toBe(true);
      expect(result.data).toEqual(liquidations);
    });

    it('respects a custom limit', async () => {
      liquidationRepo.findRecent.mockResolvedValue([]);

      await service.getLiquidations(10);

      expect(liquidationRepo.findRecent).toHaveBeenCalledWith(10);
    });

    it('returns errorResponse when the repository throws', async () => {
      liquidationRepo.findRecent.mockRejectedValue(new Error('db error'));

      const result = await service.getLiquidations();

      expect(result.status).toBe(false);
    });
  });

  describe('snapshotPrices (cron)', () => {
    it('creates a snapshot per reserve using createSnapshot (not the shadowed create), with totals sourced from PositionRepository (not the stale reserve columns)', async () => {
      reserveRepo.findAll.mockResolvedValue([
        {
          asset: '0xweth',
          symbol: 'WETH',
          decimals: 18,
          // Stale reserve columns — deliberately different from the
          // position-derived totals below so this test would fail if the
          // implementation regressed to reading them.
          totalSupply: '0',
          totalBorrows: '0',
          supplyApyBps: 250,
          borrowApyBps: 400,
        } as any,
        {
          asset: '0xusdc',
          symbol: 'USDC',
          decimals: 6,
          totalSupply: '0',
          totalBorrows: '0',
          supplyApyBps: 300,
          borrowApyBps: 450,
        } as any,
      ]);
      positionRepo.getAssetTotals.mockImplementation(async (asset: string) => {
        if (asset === '0xweth') return { supplied: '1000', borrowed: '500' };
        if (asset === '0xusdc') return { supplied: '2000', borrowed: '900' };
        return { supplied: '0', borrowed: '0' };
      });
      priceService.getPrice
        .mockResolvedValueOnce(200000000000n)
        .mockResolvedValueOnce(100000000n);
      snapshotRepo.createSnapshot.mockResolvedValue({} as any);

      await service.snapshotPrices();

      expect(snapshotRepo.createSnapshot).toHaveBeenCalledTimes(2);
      expect(snapshotRepo.createSnapshot).toHaveBeenNthCalledWith(1, {
        asset: '0xweth',
        symbol: 'WETH',
        priceUsd: '200000000000',
        supplyApyBps: 250,
        borrowApyBps: 400,
        totalSupply: '1000',
        totalBorrows: '500',
      });
      expect(snapshotRepo.createSnapshot).toHaveBeenNthCalledWith(2, {
        asset: '0xusdc',
        symbol: 'USDC',
        priceUsd: '100000000',
        supplyApyBps: 300,
        borrowApyBps: 450,
        totalSupply: '2000',
        totalBorrows: '900',
      });
    });

    it('logs the error and does not throw when a repository call fails', async () => {
      reserveRepo.findAll.mockRejectedValue(new Error('connection lost'));
      const loggerSpy = jest
        .spyOn((service as any).logger, 'error')
        .mockImplementation(() => undefined);

      await expect(service.snapshotPrices()).resolves.toBeUndefined();
      expect(loggerSpy).toHaveBeenCalledWith(
        expect.stringContaining('connection lost'),
      );
    });

    it('logs the error and continues (does not throw) when price lookup fails mid-loop', async () => {
      reserveRepo.findAll.mockResolvedValue([
        {
          asset: '0xweth',
          symbol: 'WETH',
          decimals: 18,
          totalSupply: '1000',
          totalBorrows: '500',
          supplyApyBps: 250,
          borrowApyBps: 400,
        } as any,
      ]);
      priceService.getPrice.mockRejectedValue(new Error('stale price'));
      const loggerSpy = jest
        .spyOn((service as any).logger, 'error')
        .mockImplementation(() => undefined);

      await expect(service.snapshotPrices()).resolves.toBeUndefined();
      expect(snapshotRepo.createSnapshot).not.toHaveBeenCalled();
      expect(loggerSpy).toHaveBeenCalledWith(
        expect.stringContaining('stale price'),
      );
    });
  });
});
