import { isLiquidationProfitable } from '../../src/commons/utils/helper';

describe('isLiquidationProfitable', () => {
  it('profitable when bonus > gas cost', () => {
    // $50 bonus, $20 gas → profitable
    expect(
      isLiquidationProfitable(BigInt('5000000000'), BigInt('2000000000')),
    ).toBe(true);
  });

  it('not profitable when gas > bonus', () => {
    // $2 bonus, $20 gas → not profitable
    expect(
      isLiquidationProfitable(BigInt('200000000'), BigInt('2000000000')),
    ).toBe(false);
  });

  it('not profitable when equal', () => {
    expect(
      isLiquidationProfitable(BigInt('1000000000'), BigInt('1000000000')),
    ).toBe(false);
  });
});
