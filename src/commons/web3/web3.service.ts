import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ethers } from 'ethers';
import * as LendingPoolABI from '../configs/abis/LendingPool.json';

@Injectable()
export class Web3Service implements OnModuleInit {
  private readonly logger = new Logger(Web3Service.name);
  private provider: ethers.WebSocketProvider;
  private httpProvider: ethers.JsonRpcProvider;
  private lendingPool: ethers.Contract;
  private botSigner: ethers.Wallet;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    const wsUrl = this.configService.get<string>('ALCHEMY_SEPOLIA_WS_URL');
    const apiKey = this.configService.get<string>('ALCHEMY_API_KEY');
    const botKey = this.configService.get<string>('BOT_PRIVATE_KEY');
    const poolAddress = this.configService.get<string>('LENDING_POOL_ADDRESS');

    this.httpProvider = new ethers.JsonRpcProvider(
      `https://eth-sepolia.g.alchemy.com/v2/${apiKey}`,
    );
    this.provider = new ethers.WebSocketProvider(wsUrl);
    this.botSigner = new ethers.Wallet(botKey, this.httpProvider);
    this.lendingPool = new ethers.Contract(
      poolAddress,
      LendingPoolABI,
      this.botSigner,
    );

    this.logger.log(
      `Web3Service initialized. Bot wallet: ${this.botSigner.address}`,
    );
  }

  getProvider(): ethers.WebSocketProvider {
    return this.provider;
  }
  getHttpProvider(): ethers.JsonRpcProvider {
    return this.httpProvider;
  }
  getLendingPool(): ethers.Contract {
    return this.lendingPool;
  }
  getBotSigner(): ethers.Wallet {
    return this.botSigner;
  }

  getLendingPoolAddress(): string {
    return this.configService.get<string>('LENDING_POOL_ADDRESS');
  }
}
