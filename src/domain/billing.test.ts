import { describe, expect, it } from 'vitest';
import { parseInlineQuery, prepareOperation } from './billing';

describe('inline billing rules', () => {
  it('parses income and positive expense commands with six decimal places', () => {
    expect(parseInlineQuery('@担保账单机器人 收入')).toEqual({ kind: 'income' });
    expect(parseInlineQuery('@担保账单机器人 支出 5000.123456')).toEqual({
      kind: 'expense',
      amount: 5000.123456
    });
  });

  it('rejects missing, negative, nonnumeric, or over-precise expense amounts', () => {
    expect(parseInlineQuery('@担保账单机器人 支出')).toMatchObject({ kind: 'invalid' });
    expect(parseInlineQuery('@担保账单机器人 支出 -10')).toMatchObject({ kind: 'invalid' });
    expect(parseInlineQuery('@担保账单机器人 支出 twelve')).toMatchObject({ kind: 'invalid' });
    expect(parseInlineQuery('@担保账单机器人 支出 1.1234567')).toMatchObject({ kind: 'invalid' });
  });

  it('calculates decrease profit from the requested amount and actual expense', () => {
    expect(
      prepareOperation({
        action: 'decrease',
        currentDeposit: 10000,
        requestedAmount: 5000,
        actualExpense: 4800,
        originalAddress: 'T-SUPPLIER',
        payoutAddress: 'T-OUT'
      })
    ).toEqual({ valid: true, profit: 200, nextDeposit: 5000 });
  });

  it('requires a full balance for refund and reports the address comparison', () => {
    expect(
      prepareOperation({
        action: 'refund',
        currentDeposit: 4500,
        requestedAmount: 5000,
        actualExpense: 4700,
        originalAddress: 'T-CLIENT',
        payoutAddress: 'T-CLIENT'
      })
    ).toMatchObject({ valid: false, error: '退押金额必须等于当前全部押金' });

    expect(
      prepareOperation({
        action: 'refund',
        currentDeposit: 5000,
        requestedAmount: 5000,
        actualExpense: 4700,
        originalAddress: 'T-CLIENT',
        payoutAddress: 'T-ANOTHER'
      })
    ).toEqual({ valid: true, profit: 300, nextDeposit: 0, addressMatches: false });
  });

  it('adds an income amount without profit', () => {
    expect(
      prepareOperation({
        action: 'deposit',
        currentDeposit: 0,
        requestedAmount: 1000,
        actualExpense: 1000,
        originalAddress: 'T-CLIENT',
        payoutAddress: 'T-ESCROW'
      })
    ).toEqual({ valid: true, profit: 0, nextDeposit: 1000 });
  });
});
