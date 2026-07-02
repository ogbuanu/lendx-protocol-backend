export interface IResponse<T> {
  status: boolean;
  message: string;
  data: T | null;
}

export interface IAssetPrice {
  asset: string;
  symbol: string;
  priceUsd: string; // 8 decimal string (Chainlink format)
  updatedAt: Date;
}

export interface IPositionData {
  userAddress: string;
  supplies: IAssetPosition[];
  borrows: IAssetPosition[];
  healthFactor: string; // ray string (1e27 = 1.0)
  netApyBps: number;
}

export interface IAssetPosition {
  asset: string;
  symbol: string;
  amount: string; // wei string
  amountUsd: string; // 8 decimal string
  apyBps: number;
}

export interface IProtocolSummary {
  tvlUsd: string;
  totalBorrowsUsd: string;
  activeUsers: number;
  liquidations24h: number;
}
