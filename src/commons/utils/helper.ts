import { IResponse } from '../interfaces';
import { RAY, BASIS_POINTS } from '../constants';

export function successResponse<T>(data: T, message: string): IResponse<T> {
  return { status: true, message, data };
}

export function errorResponse(error: any, message: string): IResponse<null> {
  return {
    status: false,
    message: message || error?.message || 'An error occurred',
    data: null,
  };
}

/**
 * Computes health factor in ray (1e27 = 1.0).
 * collateralUsd and debtUsd are bigints with 8 decimal precision (Chainlink format).
 * liqThresholdBps is the liquidation threshold in basis points (e.g. 8250 = 82.5%).
 */
export function computeHealthFactor(
  collateralUsd: bigint,
  liqThresholdBps: bigint,
  debtUsd: bigint,
): bigint {
  if (debtUsd === BigInt(0))
    return BigInt(
      '0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
    );
  const effectiveCollateral = (collateralUsd * liqThresholdBps) / BASIS_POINTS;
  return (effectiveCollateral * RAY) / debtUsd;
}

/**
 * Returns true if position is profitable to liquidate.
 * bonusUsd is the USD value of the liquidation bonus (8 decimals).
 * estimatedGasCostUsd is the estimated gas cost in USD (8 decimals).
 */
export function isLiquidationProfitable(
  bonusUsd: bigint,
  estimatedGasCostUsd: bigint,
): boolean {
  return bonusUsd > estimatedGasCostUsd;
}

export function rayToDecimal(ray: bigint): number {
  return Number(ray) / Number(RAY);
}
