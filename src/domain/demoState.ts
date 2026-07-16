import { prepareOperation, type InlineQuery, type OperationPreview } from './billing';
import { createInitialGroups, createInitialTransactions } from '../data/mockData';
import type {
  ActionMeta,
  BusinessAction,
  ConfirmOperationInput,
  DemoState,
  EscrowGroup,
  OperationResult,
  SendTransactionInput,
  Transaction
} from './types';

const actionMeta: Record<BusinessAction, ActionMeta> = {
  'supplier-deposit': { role: 'supplier', operationAction: 'deposit', label: '供方上押' },
  'client-deposit': { role: 'client', operationAction: 'deposit', label: '需方上押' },
  'supplier-topup': { role: 'supplier', operationAction: 'topUp', label: '供方加押' },
  'client-topup': { role: 'client', operationAction: 'topUp', label: '需方加押' },
  'supplier-decrease': { role: 'supplier', operationAction: 'decrease', label: '供方减押' },
  'client-decrease': { role: 'client', operationAction: 'decrease', label: '需方减押' },
  'supplier-refund': { role: 'supplier', operationAction: 'refund', label: '供方退押' },
  'client-refund': { role: 'client', operationAction: 'refund', label: '需方退押' }
};

export function createInitialDemoState(): DemoState {
  return { groups: createInitialGroups(), transactions: createInitialTransactions() };
}

export function getActionMeta(action: BusinessAction): ActionMeta {
  return actionMeta[action];
}

export function selectQueryResults(transactions: Transaction[], query: InlineQuery): Transaction[] {
  if (query.kind === 'income') {
    return transactions.filter((transaction) => transaction.direction === 'income');
  }

  if (query.kind === 'expense') {
    return transactions.filter(
      (transaction) => transaction.direction === 'expense' && transaction.amount <= query.amount
    );
  }

  return [];
}

export function sendTransactionToGroup(state: DemoState, input: SendTransactionInput): DemoState {
  const transaction = state.transactions.find((item) => item.hash === input.transactionHash);
  const group = state.groups[input.groupId];

  if (!transaction || !group || transaction.status !== 'unbound') {
    return state;
  }

  const alreadySent = group.messages.some(
    (message) => message.kind === 'transaction' && message.transactionHash === transaction.hash
  );
  if (alreadySent) {
    return state;
  }

  const message = {
    id: `transaction-${group.id}-${transaction.hash}`,
    kind: 'transaction' as const,
    sender: '担保账单机器人',
    content: transaction.direction === 'income' ? '📋 收入账单绑定' : '📋 支出账单绑定',
    transactionHash: transaction.hash,
    requestedAmount: input.requestedAmount,
    createdAt: currentTime()
  };

  const demoGuide = {
    id: `guide-${group.id}-${transaction.hash}`,
    kind: 'guide' as const,
    sender: '演示指引',
    content: '演示步骤 2 / 3 · 账单已发送到担保群\n下一步：点击下方业务归属按钮。正常账单会直接写入押金与利润，无需二次确认。',
    transactionHash: transaction.hash,
    createdAt: currentTime()
  };

  return {
    ...state,
    groups: {
      ...state.groups,
      [group.id]: { ...group, messages: [...group.messages, demoGuide, message] }
    }
  };
}

export function previewBusinessOperation(
  group: EscrowGroup,
  transaction: Transaction,
  action: BusinessAction,
  requestedAmount: number
) {
  const meta = getActionMeta(action);
  const currentDeposit = meta.role === 'supplier' ? group.supplierDeposit : group.clientDeposit;
  const originalAddress = meta.role === 'supplier' ? group.supplierOriginalAddress : group.clientOriginalAddress;

  return prepareOperation({
    action: meta.operationAction,
    currentDeposit,
    requestedAmount,
    actualExpense: transaction.amount,
    originalAddress,
    payoutAddress: transaction.toAddress
  });
}

export function applyConfirmedOperation(state: DemoState, input: ConfirmOperationInput): OperationResult {
  const transaction = state.transactions.find((item) => item.hash === input.transactionHash);
  const group = state.groups[input.groupId];

  if (!transaction || !group) {
    return { state, error: '未找到对应账单或担保群' };
  }

  if (transaction.status !== 'unbound') {
    return { state, error: '该交易已绑定，不能重复选择' };
  }

  const meta = getActionMeta(input.action);
  const incomeAction = meta.operationAction === 'deposit' || meta.operationAction === 'topUp';
  if ((incomeAction && transaction.direction !== 'income') || (!incomeAction && transaction.direction !== 'expense')) {
    return { state, error: '当前账单不支持该业务操作' };
  }

  const preview = previewBusinessOperation(group, transaction, input.action, input.requestedAmount);
  if (!preview.valid) {
    return { state, preview, error: preview.error };
  }

  if (meta.operationAction === 'refund' && preview.addressMatches === false && !input.forcedReason.trim()) {
    return { state, preview, error: '地址不匹配，强制确认时必须填写原因' };
  }

  const updatedGroup = updateGroup(group, transaction, meta, preview, input.action, input.requestedAmount);
  const updatedTransaction: Transaction = {
    ...transaction,
    status: 'bound',
    boundGroup: group.name,
    boundBusinessType: meta.label,
    operator: '管理员A'
  };

  return {
    preview,
    state: {
      groups: { ...state.groups, [group.id]: updatedGroup },
      transactions: state.transactions.map((item) => (item.hash === transaction.hash ? updatedTransaction : item))
    }
  };
}

function updateGroup(
  group: EscrowGroup,
  transaction: Transaction,
  meta: ActionMeta,
  preview: OperationPreview,
  action: BusinessAction,
  requestedAmount: number
): EscrowGroup {
  const supplier = meta.role === 'supplier';
  const successContent = successText(meta.label, meta.operationAction, transaction, requestedAmount, preview, supplier);
  const nextGroup: EscrowGroup = {
    ...group,
    supplierDeposit: supplier ? preview.nextDeposit : group.supplierDeposit,
    clientDeposit: supplier ? group.clientDeposit : preview.nextDeposit,
    supplierProfit: supplier ? group.supplierProfit + preview.profit : group.supplierProfit,
    clientProfit: supplier ? group.clientProfit : group.clientProfit + preview.profit,
    messages: [
      ...group.messages,
      {
        id: `success-${group.id}-${transaction.hash}`,
        kind: 'success',
        sender: '担保账单机器人',
        content: successContent,
        transactionHash: transaction.hash,
        businessAction: action,
        operationPreview: preview,
        createdAt: currentTime()
      }
    ]
  };

  if (meta.operationAction === 'deposit') {
    return supplier
      ? { ...nextGroup, supplierOriginalAddress: transaction.fromAddress }
      : { ...nextGroup, clientOriginalAddress: transaction.fromAddress };
  }

  return nextGroup;
}

function successText(
  label: string,
  operationAction: ActionMeta['operationAction'],
  transaction: Transaction,
  requestedAmount: number,
  preview: { profit: number; nextDeposit: number },
  supplier: boolean
): string {
  const balanceLabel = supplier ? '供方当前押金' : '需方当前押金';
  const amountLabel = operationAction === 'deposit' ? '本次上押' : operationAction === 'topUp' ? '本次加押' : operationAction === 'decrease' ? '押金扣减' : '退押金额';
  const amount = operationAction === 'deposit' || operationAction === 'topUp' ? transaction.amount : requestedAmount;
  const expenseLine = operationAction === 'decrease' || operationAction === 'refund' ? `\n实际支出：${formatAmount(transaction.amount)}U` : '';
  return `✅ ${label}记录成功\n${amountLabel}：${formatAmount(amount)}U${expenseLine}\n本次利润：${formatAmount(preview.profit)}U\n${balanceLabel}：${formatAmount(preview.nextDeposit)}U\n操作人：管理员A`;
}

function currentTime(): string {
  return new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit' }).format(new Date());
}

function formatAmount(amount: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 }).format(amount);
}
