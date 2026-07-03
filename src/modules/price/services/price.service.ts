import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { ethers } from 'ethers';
import { Web3Service } from '../../../commons/web3/web3.service';

// Chainlink feed addresses on Sepolia
const CHAINLINK_FEEDS: Record<string, string> = {
  '0x7b79995e5f793A07Bc00c21412e50Ecae098E7f9':
    '0x694AA1769357215DE4FAC081bf1f309aDC325306', // WETH/USD
  '0x94a9D9AC8a22534E3FaCa9F4e7F2E2cf85d5E4C8':
    '0xA2F78ab2355fe2f984D808B5CeE7FD0A93D5270B', // USDC/USD
  '0x29f2D40B0605204364af54EC677bD022dA425d03':
    '0x1b44F3514812d835EB1BDB0acB33d3fA3351Ee43', // WBTC/USD
};

const CHAINLINK_ABI = [
  'function latestRoundData() external view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)',
];

const PRICE_CACHE_TTL_MS = 30_000; // 30 seconds — cache-manager v7 TTLs are in milliseconds
const STALENESS_THRESHOLD = 3600; // 1 hour

@Injectable()
export class PriceService {
  private readonly logger = new Logger(PriceService.name);

  constructor(
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
    private readonly web3Service: Web3Service,
    private readonly configService: ConfigService,
  ) {}

  async getPrice(assetAddress: string): Promise<bigint> {
    const cacheKey = `price:${assetAddress.toLowerCase()}`;
    const cached = await this.cache.get<string>(cacheKey);
    if (cached) return BigInt(cached);

    const price = await this.fetchFromChainlink(assetAddress);
    await this.cache.set(cacheKey, price.toString(), PRICE_CACHE_TTL_MS);
    return price;
  }

  async getPrices(assetAddresses: string[]): Promise<Map<string, bigint>> {
    const result = new Map<string, bigint>();
    await Promise.all(
      assetAddresses.map(async (addr) => {
        const price = await this.getPrice(addr);
        result.set(addr.toLowerCase(), price);
      }),
    );
    return result;
  }

  private async fetchFromChainlink(assetAddress: string): Promise<bigint> {
    const feedAddress = CHAINLINK_FEEDS[assetAddress];
    if (!feedAddress)
      throw new Error(`No Chainlink feed for asset: ${assetAddress}`);

    const provider = this.web3Service.getHttpProvider();
    const feed = new ethers.Contract(feedAddress, CHAINLINK_ABI, provider);
    const [, answer, , updatedAt] = await feed.latestRoundData();

    if (answer <= 0n)
      throw new Error(`Invalid price from Chainlink for ${assetAddress}`);
    if (Date.now() / 1000 - Number(updatedAt) > STALENESS_THRESHOLD) {
      throw new Error(`Stale Chainlink price for ${assetAddress}`);
    }

    return BigInt(answer.toString());
  }
}
