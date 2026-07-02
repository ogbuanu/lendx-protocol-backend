import {
  computeHealthFactor,
  isLiquidationProfitable,
} from '../../src/commons/utils/helper';
import { RAY } from '../../src/commons/constants';

describe('computeHealthFactor', () => {
  it('returns max uint when debt is zero', () => {
    const hf = computeHealthFactor(
      BigInt('200000000000'),
      BigInt(8250),
      BigInt(0),
    );
    expect(hf).toBe(
      BigInt(
        '0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
      ),
    );
  });

  it('returns > RAY when well collateralized', () => {
    // $2000 collateral, 82.5% threshold, $1000 debt → HF = 1.65
    const hf = computeHealthFactor(
      BigInt('200000000000'),
      BigInt(8250),
      BigInt('100000000000'),
    );
    expect(hf > RAY).toBe(true);
  });

  it('returns < RAY when undercollateralized', () => {
    // $1000 collateral, 82.5% threshold, $1000 debt → HF = 0.825
    const hf = computeHealthFactor(
      BigInt('100000000000'),
      BigInt(8250),
      BigInt('100000000000'),
    );
    expect(hf < RAY).toBe(true);
  });

  it('returns exactly RAY when HF = 1.0', () => {
    // $10000 collateral, 82.5% threshold, $8250 debt → HF ≈ 1.0
    const hf = computeHealthFactor(
      BigInt('1000000000000'),
      BigInt(8250),
      BigInt('825000000000'),
    );
    expect(hf).toBe(RAY);
  });
});

describe('isLiquidationProfitable', () => {
  it('returns true when bonus exceeds gas cost', () => {
    expect(isLiquidationProfitable(BigInt('5000000'), BigInt('3000000'))).toBe(
      true,
    );
  });

  it('returns false when gas exceeds bonus', () => {
    expect(isLiquidationProfitable(BigInt('1000000'), BigInt('5000000'))).toBe(
      false,
    );
  });
});
