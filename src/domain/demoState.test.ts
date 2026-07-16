import { describe, expect, it } from 'vitest';
import { parseInlineQuery } from './billing';
import {
  applyConfirmedOperation,
  createInitialDemoState,
  selectQueryResults,
  sendTransactionToGroup
} from './demoState';

describe('demo state', () => {
  it('returns only expenses at or below the requested inline amount', () => {
    const state = createInitialDemoState();
    const query = parseInlineQuery('@担保账单机器人 支出 5000');
    const results = selectQueryResults(state.transactions, query);

    expect(results).not.toHaveLength(0);
    expect(results.every((transaction) => transaction.direction === 'expense' && transaction.amount <= 5000)).toBe(true);
    expect(results.map((transaction) => transaction.hash)).toContain('HASH4800');
    expect(results.map((transaction) => transaction.hash)).not.toContain('HASH5100');
    expect(state.transactions.some((transaction) => transaction.status === 'processing')).toBe(true);
  });

  it('runs the four QT40 demonstration flows in sequence', () => {
    let state = createInitialDemoState();

    state = sendTransactionToGroup(state, { groupId: 'qt40', transactionHash: 'HASH1000' });
    state = applyConfirmedOperation(state, { groupId: 'qt40', transactionHash: 'HASH1000', action: 'supplier-deposit', requestedAmount: 1000, forcedReason: '' }).state;
    expect(state.groups.qt40.supplierDeposit).toBe(11000);

    state = sendTransactionToGroup(state, { groupId: 'qt40', transactionHash: 'HASH500' });
    state = applyConfirmedOperation(state, { groupId: 'qt40', transactionHash: 'HASH500', action: 'client-topup', requestedAmount: 500, forcedReason: '' }).state;
    expect(state.groups.qt40.clientDeposit).toBe(5000);

    state = sendTransactionToGroup(state, { groupId: 'qt40', transactionHash: 'HASH4800', requestedAmount: 5000 });
    const decrease = applyConfirmedOperation(state, { groupId: 'qt40', transactionHash: 'HASH4800', action: 'supplier-decrease', requestedAmount: 5000, forcedReason: '' });
    state = decrease.state;
    expect(state.groups.qt40).toMatchObject({ supplierDeposit: 6000, supplierProfit: 200 });
    const latestMessage = state.groups.qt40.messages[state.groups.qt40.messages.length - 1];
    expect(latestMessage?.content).toContain('押金扣减：5,000U');
    expect(latestMessage?.content).toContain('实际支出：4,800U');

    state = sendTransactionToGroup(state, { groupId: 'qt40', transactionHash: 'HASH4700', requestedAmount: 5000 });
    const outcome = applyConfirmedOperation(state, { groupId: 'qt40', transactionHash: 'HASH4700', action: 'client-refund', requestedAmount: 5000, forcedReason: '' });
    expect(outcome.error).toBeUndefined();
    expect(outcome.preview?.addressMatches).toBe(true);
    expect(outcome.state.groups.qt40).toMatchObject({ clientDeposit: 0, clientProfit: 300 });
  });

  it('does not bind a transaction hash twice', () => {
    const state = createInitialDemoState();
    const first = applyConfirmedOperation(state, { groupId: 'qt40', transactionHash: 'HASH1000', action: 'supplier-deposit', requestedAmount: 1000, forcedReason: '' });
    const duplicate = applyConfirmedOperation(first.state, { groupId: 'qt41', transactionHash: 'HASH1000', action: 'supplier-deposit', requestedAmount: 1000, forcedReason: '' });

    expect(duplicate.error).toBe('该交易已绑定，不能重复选择');
    expect(duplicate.state.groups.qt41.supplierDeposit).toBe(2500);
  });
});
