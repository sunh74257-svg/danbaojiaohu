import type { EscrowGroup, Transaction } from '../domain/types';

const escrowAddress = 'T-ESCROW-BILLING-WALLET';

function incomeTransaction(amount: number, hash: string, fromAddress: string, transactionTime: string): Transaction {
  return {
    id: `income-${hash}`,
    direction: 'income',
    amount,
    fromAddress,
    toAddress: escrowAddress,
    hash,
    transactionTime,
    status: 'unbound'
  };
}

function expenseTransaction(amount: number, hash: string, toAddress: string, transactionTime: string): Transaction {
  return {
    id: `expense-${hash}`,
    direction: 'expense',
    amount,
    fromAddress: escrowAddress,
    toAddress,
    hash,
    transactionTime,
    status: 'unbound'
  };
}

export function createInitialTransactions(): Transaction[] {
  return [
    incomeTransaction(100, 'HASH100', 'T-SUP-QT40-ORIGIN', '2026-07-16 09:08:12'),
    incomeTransaction(200, 'HASH200', 'T-CLIENT-QT41-ORIGIN', '2026-07-16 09:22:16'),
    incomeTransaction(500, 'HASH500', 'T-CLIENT-QT40-ORIGIN', '2026-07-16 10:05:34'),
    incomeTransaction(1000, 'HASH1000', 'T-SUP-QT40-ORIGIN', '2026-07-16 10:30:20'),
    incomeTransaction(5000, 'HASH5000', 'T-SUP-QT42-ORIGIN', '2026-07-16 10:48:08'),
    expenseTransaction(100, 'HASHOUT100', 'T-TEST-100', '2026-07-16 11:02:14'),
    expenseTransaction(480, 'HASH480', 'T-TEST-480', '2026-07-16 11:05:48'),
    expenseTransaction(950, 'HASH950', 'T-TEST-950', '2026-07-16 11:08:23'),
    { ...expenseTransaction(3000, 'HASH3000', 'T-TEST-3000', '2026-07-16 11:11:04'), status: 'processing' },
    expenseTransaction(4500, 'HASH4500', 'T-TEST-4500', '2026-07-16 11:14:29'),
    expenseTransaction(4700, 'HASH4700', 'T-CLIENT-QT40-ORIGIN', '2026-07-16 11:18:18'),
    expenseTransaction(4800, 'HASH4800', 'T-SUP-OUTGOING-WALLET', '2026-07-16 11:20:30'),
    expenseTransaction(5000, 'HASH5000OUT', 'T-TEST-5000', '2026-07-16 11:27:40'),
    {
      ...incomeTransaction(200, 'HASHBOUND', 'T-SUP-QT41-ORIGIN', '2026-07-16 08:42:10'),
      status: 'bound',
      boundGroup: 'QT41 担保群',
      boundBusinessType: '供方上押',
      operator: '管理员B'
    },
    {
      ...expenseTransaction(800, 'HASHFAILED', 'T-FAILED-ADDRESS', '2026-07-16 10:59:55'),
      status: 'failed'
    }
  ];
}

function initialMessages(groupName: string) {
  return [
    {
      id: `${groupName}-welcome`,
      kind: 'text' as const,
      sender: '担保账单机器人',
      content: '账单地址已绑定。管理员可在输入框使用内联命令查询链上交易。',
      createdAt: '10:00'
    },
    {
      id: `${groupName}-admin`,
      kind: 'text' as const,
      sender: '管理员A',
      content: '本群使用本地演示数据，不会发起真实链上交易。',
      createdAt: '10:01'
    }
  ];
}

function group(
  id: string,
  name: string,
  supplierDeposit: number,
  clientDeposit: number,
  supplierOriginalAddress: string,
  clientOriginalAddress: string
): EscrowGroup {
  return {
    id,
    name,
    memberCount: 128,
    supplierDeposit,
    clientDeposit,
    supplierProfit: 0,
    clientProfit: 0,
    supplierOriginalAddress,
    clientOriginalAddress,
    messages: initialMessages(name)
  };
}

export function createInitialGroups(): Record<string, EscrowGroup> {
  return {
    qt40: group('qt40', 'QT40 担保群', 10000, 4500, 'T-SUP-QT40-ORIGIN', 'T-CLIENT-QT40-ORIGIN'),
    qt41: group('qt41', 'QT41 担保群', 2500, 1800, 'T-SUP-QT41-ORIGIN', 'T-CLIENT-QT41-ORIGIN'),
    qt42: group('qt42', 'QT42 担保群', 800, 1200, 'T-SUP-QT42-ORIGIN', 'T-CLIENT-QT42-ORIGIN')
  };
}
