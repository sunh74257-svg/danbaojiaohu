export type InlineQuery =
  | { kind: 'income' }
  | { kind: 'expense'; amount: number }
  | { kind: 'invalid'; message: string }
  | { kind: 'none' };

export type OperationAction = 'deposit' | 'topUp' | 'decrease' | 'refund';

export interface OperationInput {
  action: OperationAction;
  currentDeposit: number;
  requestedAmount: number;
  actualExpense: number;
  originalAddress: string;
  payoutAddress: string;
}

export interface OperationPreview {
  valid: boolean;
  error?: string;
  profit: number;
  nextDeposit: number;
  addressMatches?: boolean;
}

const EXPENSE_COMMAND = /^@担保账单机器人\s+支出\s+([0-9]+(?:\.[0-9]{1,6})?)$/;

export function parseInlineQuery(input: string): InlineQuery {
  const text = input.trim();

  if (!text.includes('@担保账单机器人')) {
    return { kind: 'none' };
  }

  if (/^@担保账单机器人\s+收入$/.test(text)) {
    return { kind: 'income' };
  }

  const match = text.match(EXPENSE_COMMAND);
  if (!match || Number(match[1]) <= 0) {
    return { kind: 'invalid', message: '支出查询请输入大于 0、最多 6 位小数的金额' };
  }

  return { kind: 'expense', amount: Number(match[1]) };
}

export function prepareOperation(input: OperationInput): OperationPreview {
  const isIncome = input.action === 'deposit' || input.action === 'topUp';

  if (isIncome) {
    return {
      valid: true,
      profit: 0,
      nextDeposit: input.currentDeposit + input.actualExpense
    };
  }

  if (input.action === 'refund' && input.requestedAmount !== input.currentDeposit) {
    return {
      valid: false,
      error: '退押金额必须等于当前全部押金',
      profit: 0,
      nextDeposit: input.currentDeposit
    };
  }

  if (input.requestedAmount > input.currentDeposit) {
    return {
      valid: false,
      error: '押金余额不足',
      profit: 0,
      nextDeposit: input.currentDeposit
    };
  }

  return {
    valid: true,
    profit: input.requestedAmount - input.actualExpense,
    nextDeposit: input.currentDeposit - input.requestedAmount,
    ...(input.action === 'refund'
      ? { addressMatches: input.originalAddress === input.payoutAddress }
      : {})
  };
}
