export const REPOSITORY_KEYS = {
  DATA_SOURCE: 'DATA_SOURCE',
  CHAIN_EVENT_REPOSITORY: 'CHAIN_EVENT_REPOSITORY',
  RESERVE_REPOSITORY: 'RESERVE_REPOSITORY',
  POSITION_REPOSITORY: 'POSITION_REPOSITORY',
  PRICE_SNAPSHOT_REPOSITORY: 'PRICE_SNAPSHOT_REPOSITORY',
  LIQUIDATION_REPOSITORY: 'LIQUIDATION_REPOSITORY',
  ALERT_SUBSCRIPTION_REPOSITORY: 'ALERT_SUBSCRIPTION_REPOSITORY',
};

export const QUEUES = {
  LIQUIDATION_SCAN: 'liquidation-scan',
  LIQUIDATION_EXECUTE: 'liquidation-execute',
};

export const SUPPORTED_ASSETS: Record<
  string,
  { symbol: string; decimals: number; address: string }
> = {
  WETH: {
    symbol: 'WETH',
    decimals: 18,
    address: process.env.WETH_ADDRESS ?? '',
  },
  USDC: {
    symbol: 'USDC',
    decimals: 6,
    address: process.env.USDC_ADDRESS ?? '',
  },
  WBTC: {
    symbol: 'WBTC',
    decimals: 8,
    address: process.env.WBTC_ADDRESS ?? '',
  },
};

export const RAY = BigInt('1000000000000000000000000000'); // 1e27
export const BASIS_POINTS = BigInt(10000);
export const HEALTH_FACTOR_LIQUIDATION_THRESHOLD = RAY; // 1.0 in ray
export const HEALTH_FACTOR_BOT_THRESHOLD = (RAY * BigInt(105)) / BigInt(100); // 1.05 in ray
