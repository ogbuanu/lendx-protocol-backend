import { PriceService } from '../../src/modules/price/services/price.service';

describe('PriceService', () => {
  let service: PriceService;
  let mockCache: { get: jest.Mock; set: jest.Mock };
  let mockWeb3: { getHttpProvider: jest.Mock };

  beforeEach(() => {
    mockCache = { get: jest.fn(), set: jest.fn() };
    mockWeb3 = { getHttpProvider: jest.fn() };
    service = new PriceService(mockCache as any, mockWeb3 as any, {} as any);
  });

  it('returns cached price when available', async () => {
    mockCache.get.mockResolvedValue('200000000000'); // $2000 (8 dec)
    const price = await service.getPrice('0xWETH');
    expect(price).toBe(BigInt('200000000000'));
    expect(mockCache.get).toHaveBeenCalledWith('price:0xweth');
  });

  it('returns null-safe bigint on cache miss (mocked chain)', async () => {
    mockCache.get.mockResolvedValue(null);
    mockCache.set.mockResolvedValue(undefined);
    // Mock Chainlink call
    jest
      .spyOn(service as any, 'fetchFromChainlink')
      .mockResolvedValue(BigInt('200000000000'));
    const price = await service.getPrice('0xWETH');
    expect(price).toBe(BigInt('200000000000'));
  });

  it('caches the fetched price with a 30s (30_000ms) TTL on cache miss', async () => {
    mockCache.get.mockResolvedValue(null);
    mockCache.set.mockResolvedValue(undefined);
    jest
      .spyOn(service as any, 'fetchFromChainlink')
      .mockResolvedValue(BigInt('200000000000'));
    await service.getPrice('0xWETH');
    expect(mockCache.set).toHaveBeenCalledWith(
      'price:0xweth',
      '200000000000',
      30_000,
    );
  });
});
