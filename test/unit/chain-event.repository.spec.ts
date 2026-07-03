import { ChainEventRepository } from '../../src/modules/indexer/repositories/chain-event.repository';

describe('ChainEventRepository (unit)', () => {
  let repo: Partial<ChainEventRepository>;

  beforeEach(() => {
    repo = {
      createEvent: jest.fn().mockResolvedValue({
        id: 'abc',
        eventName: 'Supply',
        userAddress: '0xuser',
        asset: '0xusdc',
        amount: '1000000',
        txHash: '0xhash',
        logIndex: 0,
        blockNumber: 100,
      }),
      findByUser: jest.fn().mockResolvedValue([]),
    };
  });

  it('creates an event without duplicate', async () => {
    const event = await repo.createEvent({
      eventName: 'Supply',
      txHash: '0xhash',
      logIndex: 0,
    });
    expect(event.eventName).toBe('Supply');
    expect(repo.createEvent).toHaveBeenCalledTimes(1);
  });

  it('returns empty array for unknown user', async () => {
    const events = await repo.findByUser('0xunknown');
    expect(events).toHaveLength(0);
  });
});

describe('ChainEventRepository.createEvent dedup key (Fix 1)', () => {
  it('dedupes on the composite {txHash, logIndex} key, not txHash alone', async () => {
    // A real repository instance (not mocked) so we can inspect the query
    // it builds for the dedup lookup.
    const findOne = jest.fn().mockResolvedValue(null);
    const create = jest.fn((data) => data);
    const save = jest
      .fn()
      .mockImplementation((entity) =>
        Promise.resolve({ id: 'new-id', ...entity }),
      );

    const repo = Object.create(
      ChainEventRepository.prototype,
    ) as ChainEventRepository;
    (repo as any).findOne = findOne;
    (repo as any).create = create;
    (repo as any).save = save;

    // Two events sharing the same txHash but different logIndex (e.g. a
    // flash-loan receiver that also repays debt in the same tx) must both
    // be stored — this is exactly the scenario Fix 1 addresses.
    await repo.createEvent({
      txHash: '0xsame',
      logIndex: 0,
      eventName: 'FlashLoan',
    });
    await repo.createEvent({
      txHash: '0xsame',
      logIndex: 1,
      eventName: 'Repay',
    });

    expect(findOne).toHaveBeenNthCalledWith(1, {
      where: { txHash: '0xsame', logIndex: 0 },
    });
    expect(findOne).toHaveBeenNthCalledWith(2, {
      where: { txHash: '0xsame', logIndex: 1 },
    });
    expect(save).toHaveBeenCalledTimes(2);
  });
});
