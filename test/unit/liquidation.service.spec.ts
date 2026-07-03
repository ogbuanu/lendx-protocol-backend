import { LiquidationService } from '../../src/modules/liquidation/services/liquidation.service';
import { RAY } from '../../src/commons/constants';

describe('LiquidationService.scanAndEnqueue', () => {
  const USER_CROSS_ASSET = '0xuser0000000000000000000000000000000001';
  const USER_HEALTHY = '0xuser0000000000000000000000000000000002';
  const WETH = '0xweth00000000000000000000000000000000001';
  const USDC = '0xusdc00000000000000000000000000000000003';

  let mockQueue: { add: jest.Mock };
  let mockPositionRepo: { findAllBorrowers: jest.Mock };
  let mockPositionService: { getUserPositions: jest.Mock };
  let mockAlertService: { sendHealthFactorAlert: jest.Mock };
  let mockAlertSubscriptionRepo: { findByAddress: jest.Mock };
  let mockGateway: { emitHealthFactor: jest.Mock };
  let service: LiquidationService;

  beforeEach(() => {
    mockQueue = { add: jest.fn() };
    mockPositionRepo = { findAllBorrowers: jest.fn() };
    mockPositionService = { getUserPositions: jest.fn() };
    mockAlertService = {
      sendHealthFactorAlert: jest.fn().mockResolvedValue(undefined),
    };
    mockAlertSubscriptionRepo = {
      findByAddress: jest.fn().mockResolvedValue(null),
    };
    mockGateway = { emitHealthFactor: jest.fn() };

    service = new LiquidationService(
      mockQueue as any,
      mockPositionRepo as any,
      mockPositionService as any,
      mockAlertService as any,
      mockAlertSubscriptionRepo as any,
      mockGateway as any,
    );
  });

  it('enqueues a cross-asset user (supplies WETH, borrows USDC) with HF below threshold, picking debtAsset=USDC and collateralAsset=WETH', async () => {
    // Two position rows for the SAME user: one WETH row (supplied only),
    // one USDC row (borrowed only) — this is the regression case for the
    // per-row HF bug: a per-row computation on the USDC row alone would see
    // collateralUsd=0 and falsely flag it every scan.
    mockPositionRepo.findAllBorrowers.mockResolvedValue([
      {
        userAddress: USER_CROSS_ASSET,
        asset: WETH,
        supplied: (1n * 10n ** 18n).toString(),
        borrowed: '0',
      },
      {
        userAddress: USER_CROSS_ASSET,
        asset: USDC,
        supplied: '0',
        borrowed: (1800n * 10n ** 6n).toString(),
      },
    ]);

    const belowThresholdHf = (RAY * 90n) / 100n; // 0.9 in ray — below 1.05 threshold

    mockPositionService.getUserPositions.mockResolvedValue({
      status: true,
      message: 'ok',
      data: {
        userAddress: USER_CROSS_ASSET,
        supplies: [
          {
            asset: WETH,
            symbol: 'WETH',
            amount: (1n * 10n ** 18n).toString(),
            amountUsd: '200000000000',
            apyBps: 0,
          },
        ],
        borrows: [
          {
            asset: USDC,
            symbol: 'USDC',
            amount: (1800n * 10n ** 6n).toString(),
            amountUsd: '180000000000',
            apyBps: 0,
          },
        ],
        healthFactor: belowThresholdHf.toString(),
        netApyBps: 0,
      },
    });

    await service.scanAndEnqueue();

    expect(mockPositionService.getUserPositions).toHaveBeenCalledTimes(1);
    expect(mockPositionService.getUserPositions).toHaveBeenCalledWith(
      USER_CROSS_ASSET,
    );
    expect(mockQueue.add).toHaveBeenCalledTimes(1);

    const [jobName, payload, options] = mockQueue.add.mock.calls[0];
    expect(jobName).toBe('liquidate');
    expect(payload).toMatchObject({
      userAddress: USER_CROSS_ASSET,
      debtAsset: USDC,
      collateralAsset: WETH,
      hf: belowThresholdHf.toString(),
      debtUsdEstimate: '180000000000',
    });
    expect(options).toMatchObject({ jobId: `liquidate:${USER_CROSS_ASSET}` });
  });

  it('uses a stable per-user jobId across scans so an in-flight liquidation is not re-enqueued (BullMQ dedup)', async () => {
    // Two independent scans for the same at-risk user must produce jobs
    // with an identical jobId — that's what lets BullMQ's queue-level
    // dedup collapse the second add() while the first job is still
    // waiting/active, preventing concurrent liquidate() calls.
    mockPositionRepo.findAllBorrowers.mockResolvedValue([
      {
        userAddress: USER_CROSS_ASSET,
        asset: WETH,
        supplied: (1n * 10n ** 18n).toString(),
        borrowed: '0',
      },
      {
        userAddress: USER_CROSS_ASSET,
        asset: USDC,
        supplied: '0',
        borrowed: (1800n * 10n ** 6n).toString(),
      },
    ]);

    const belowThresholdHf = (RAY * 90n) / 100n;

    mockPositionService.getUserPositions.mockResolvedValue({
      status: true,
      message: 'ok',
      data: {
        userAddress: USER_CROSS_ASSET,
        supplies: [
          {
            asset: WETH,
            symbol: 'WETH',
            amount: (1n * 10n ** 18n).toString(),
            amountUsd: '200000000000',
            apyBps: 0,
          },
        ],
        borrows: [
          {
            asset: USDC,
            symbol: 'USDC',
            amount: (1800n * 10n ** 6n).toString(),
            amountUsd: '180000000000',
            apyBps: 0,
          },
        ],
        healthFactor: belowThresholdHf.toString(),
        netApyBps: 0,
      },
    });

    await service.scanAndEnqueue();
    await service.scanAndEnqueue();

    expect(mockQueue.add).toHaveBeenCalledTimes(2);
    const expectedJobId = `liquidate:${USER_CROSS_ASSET}`;
    const [, , firstOptions] = mockQueue.add.mock.calls[0];
    const [, , secondOptions] = mockQueue.add.mock.calls[1];
    expect(firstOptions).toMatchObject({ jobId: expectedJobId });
    expect(secondOptions).toMatchObject({ jobId: expectedJobId });
    expect(firstOptions.jobId).toBe(secondOptions.jobId);
  });

  it('does not enqueue a user whose HF is above the threshold', async () => {
    mockPositionRepo.findAllBorrowers.mockResolvedValue([
      {
        userAddress: USER_HEALTHY,
        asset: USDC,
        supplied: '0',
        borrowed: (100n * 10n ** 6n).toString(),
      },
    ]);

    const aboveThresholdHf = (RAY * 200n) / 100n; // 2.0 in ray

    mockPositionService.getUserPositions.mockResolvedValue({
      status: true,
      message: 'ok',
      data: {
        userAddress: USER_HEALTHY,
        supplies: [
          {
            asset: WETH,
            symbol: 'WETH',
            amount: (5n * 10n ** 18n).toString(),
            amountUsd: '1000000000000',
            apyBps: 0,
          },
        ],
        borrows: [
          {
            asset: USDC,
            symbol: 'USDC',
            amount: (100n * 10n ** 6n).toString(),
            amountUsd: '10000000000',
            apyBps: 0,
          },
        ],
        healthFactor: aboveThresholdHf.toString(),
        netApyBps: 0,
      },
    });

    await service.scanAndEnqueue();

    expect(mockQueue.add).not.toHaveBeenCalled();
  });

  it('dedups distinct users: two position rows for one user results in exactly one getUserPositions call and at most one job', async () => {
    mockPositionRepo.findAllBorrowers.mockResolvedValue([
      {
        userAddress: USER_CROSS_ASSET,
        asset: WETH,
        supplied: (1n * 10n ** 18n).toString(),
        borrowed: '0',
      },
      {
        userAddress: USER_CROSS_ASSET,
        asset: USDC,
        supplied: '0',
        borrowed: (1800n * 10n ** 6n).toString(),
      },
    ]);

    const aboveThresholdHf = (RAY * 200n) / 100n;

    mockPositionService.getUserPositions.mockResolvedValue({
      status: true,
      message: 'ok',
      data: {
        userAddress: USER_CROSS_ASSET,
        supplies: [
          {
            asset: WETH,
            symbol: 'WETH',
            amount: (1n * 10n ** 18n).toString(),
            amountUsd: '200000000000',
            apyBps: 0,
          },
        ],
        borrows: [
          {
            asset: USDC,
            symbol: 'USDC',
            amount: (1800n * 10n ** 6n).toString(),
            amountUsd: '180000000000',
            apyBps: 0,
          },
        ],
        healthFactor: aboveThresholdHf.toString(),
        netApyBps: 0,
      },
    });

    await service.scanAndEnqueue();

    expect(mockPositionService.getUserPositions).toHaveBeenCalledTimes(1);
    expect(mockQueue.add).toHaveBeenCalledTimes(0);
  });

  it('logs a warning and continues (does not throw) when getUserPositions returns no data', async () => {
    mockPositionRepo.findAllBorrowers.mockResolvedValue([
      {
        userAddress: USER_HEALTHY,
        asset: USDC,
        supplied: '0',
        borrowed: '100',
      },
    ]);
    mockPositionService.getUserPositions.mockResolvedValue({
      status: false,
      message: 'error',
      data: null,
    });

    await expect(service.scanAndEnqueue()).resolves.toBeUndefined();
    expect(mockQueue.add).not.toHaveBeenCalled();
  });

  it('falls back to the debt asset as collateralAsset when a below-threshold user has borrows but zero supplies', async () => {
    mockPositionRepo.findAllBorrowers.mockResolvedValue([
      {
        userAddress: USER_CROSS_ASSET,
        asset: USDC,
        supplied: '0',
        borrowed: (1800n * 10n ** 6n).toString(),
      },
    ]);

    const belowThresholdHf = (RAY * 50n) / 100n; // 0.5 in ray

    mockPositionService.getUserPositions.mockResolvedValue({
      status: true,
      message: 'ok',
      data: {
        userAddress: USER_CROSS_ASSET,
        supplies: [],
        borrows: [
          {
            asset: USDC,
            symbol: 'USDC',
            amount: (1800n * 10n ** 6n).toString(),
            amountUsd: '180000000000',
            apyBps: 0,
          },
        ],
        healthFactor: belowThresholdHf.toString(),
        netApyBps: 0,
      },
    });

    await service.scanAndEnqueue();

    expect(mockQueue.add).toHaveBeenCalledTimes(1);
    const [, payload] = mockQueue.add.mock.calls[0];
    expect(payload).toMatchObject({
      debtAsset: USDC,
      collateralAsset: USDC,
    });
  });

  describe('notification wiring (websocket + alert)', () => {
    function mockUserPositions(hf: bigint) {
      mockPositionRepo.findAllBorrowers.mockResolvedValue([
        {
          userAddress: USER_HEALTHY,
          asset: USDC,
          supplied: '0',
          borrowed: (100n * 10n ** 6n).toString(),
        },
      ]);
      mockPositionService.getUserPositions.mockResolvedValue({
        status: true,
        message: 'ok',
        data: {
          userAddress: USER_HEALTHY,
          supplies: [
            {
              asset: WETH,
              symbol: 'WETH',
              amount: (5n * 10n ** 18n).toString(),
              amountUsd: '1000000000000',
              apyBps: 0,
            },
          ],
          borrows: [
            {
              asset: USDC,
              symbol: 'USDC',
              amount: (100n * 10n ** 6n).toString(),
              amountUsd: '10000000000',
              apyBps: 0,
            },
          ],
          healthFactor: hf.toString(),
          netApyBps: 0,
        },
      });
    }

    it('always emits health-factor over the websocket gateway for every evaluated user, regardless of threshold', async () => {
      const healthyHf = (RAY * 200n) / 100n; // 2.0 — well above any threshold
      mockUserPositions(healthyHf);
      mockAlertSubscriptionRepo.findByAddress.mockResolvedValue(null);

      await service.scanAndEnqueue();

      expect(mockGateway.emitHealthFactor).toHaveBeenCalledTimes(1);
      expect(mockGateway.emitHealthFactor).toHaveBeenCalledWith(
        USER_HEALTHY,
        healthyHf.toString(),
      );
    });

    it('sends a health factor alert email when a subscription exists and HF is below the subscription threshold', async () => {
      // Subscription threshold 1.1 (ray = 1.1e27). HF here is 1.05 in ray —
      // below the subscriber's threshold but this scenario intentionally
      // keeps HF >= HEALTH_FACTOR_BOT_THRESHOLD (1.05) is NOT satisfied
      // either way; the point is that alerting is independent of the bot
      // threshold. Use an HF clearly below 1.1 ray.
      const hf = (RAY * 108n) / 100n; // 1.08 in ray — below 1.1 subscription threshold
      mockUserPositions(hf);
      mockAlertSubscriptionRepo.findByAddress.mockResolvedValue({
        userAddress: USER_HEALTHY,
        email: 'user@example.com',
        alertThreshold: '1.1',
      });

      await service.scanAndEnqueue();

      expect(mockAlertSubscriptionRepo.findByAddress).toHaveBeenCalledWith(
        USER_HEALTHY,
      );
      expect(mockAlertService.sendHealthFactorAlert).toHaveBeenCalledTimes(1);
      const [email, userAddress, humanHf] =
        mockAlertService.sendHealthFactorAlert.mock.calls[0];
      expect(email).toBe('user@example.com');
      expect(userAddress).toBe(USER_HEALTHY);
      expect(Number(humanHf)).toBeCloseTo(1.08, 2);
    });

    it('does NOT send an alert email when no subscription exists', async () => {
      const belowThresholdHf = (RAY * 50n) / 100n; // 0.5 — clearly at risk
      mockUserPositions(belowThresholdHf);
      mockAlertSubscriptionRepo.findByAddress.mockResolvedValue(null);

      await service.scanAndEnqueue();

      expect(mockAlertService.sendHealthFactorAlert).not.toHaveBeenCalled();
    });

    it('does NOT send an alert email when a subscription exists but HF is above the subscription threshold', async () => {
      const hf = (RAY * 200n) / 100n; // 2.0 — well above threshold 1.1
      mockUserPositions(hf);
      mockAlertSubscriptionRepo.findByAddress.mockResolvedValue({
        userAddress: USER_HEALTHY,
        email: 'user@example.com',
        alertThreshold: '1.1',
      });

      await service.scanAndEnqueue();

      expect(mockAlertService.sendHealthFactorAlert).not.toHaveBeenCalled();
    });

    it('isolates notification failures: a thrown error from the gateway/alert path does not prevent liquidation queue.add for at-risk users', async () => {
      const belowThresholdHf = (RAY * 50n) / 100n; // 0.5 — below bot threshold, should enqueue
      mockUserPositions(belowThresholdHf);
      mockGateway.emitHealthFactor.mockImplementation(() => {
        throw new Error('socket boom');
      });
      const loggerSpy = jest
        .spyOn((service as any).logger, 'error')
        .mockImplementation(() => undefined);

      await service.scanAndEnqueue();

      expect(mockQueue.add).toHaveBeenCalledTimes(1);
      expect(loggerSpy).toHaveBeenCalledWith(
        expect.stringContaining('socket boom'),
      );
    });

    it('isolates notification failures: a rejected alert lookup does not prevent liquidation queue.add', async () => {
      const belowThresholdHf = (RAY * 50n) / 100n;
      mockUserPositions(belowThresholdHf);
      mockAlertSubscriptionRepo.findByAddress.mockRejectedValue(
        new Error('db timeout'),
      );
      const loggerSpy = jest
        .spyOn((service as any).logger, 'error')
        .mockImplementation(() => undefined);

      await service.scanAndEnqueue();

      expect(mockQueue.add).toHaveBeenCalledTimes(1);
      expect(loggerSpy).toHaveBeenCalledWith(
        expect.stringContaining('db timeout'),
      );
    });
  });
});
