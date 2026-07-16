import type { OperationAction, OperationPreview } from './billing';

export type TransactionDirection = 'income' | 'expense';
export type TransactionStatus = 'unbound' | 'bound' | 'processing' | 'failed';
export type Role = 'supplier' | 'client';

export type BusinessAction =
  | 'supplier-deposit'
  | 'client-deposit'
  | 'supplier-topup'
  | 'client-topup'
  | 'supplier-decrease'
  | 'client-decrease'
  | 'supplier-refund'
  | 'client-refund';

export interface Transaction {
  id: string;
  direction: TransactionDirection;
  amount: number;
  fromAddress: string;
  toAddress: string;
  hash: string;
  transactionTime: string;
  status: TransactionStatus;
  boundGroup?: string;
  boundBusinessType?: string;
  operator?: string;
}

export interface ChatMessage {
  id: string;
  kind: 'text' | 'transaction' | 'success' | 'guide';
  sender: string;
  content: string;
  transactionHash?: string;
  requestedAmount?: number;
  businessAction?: BusinessAction;
  operationPreview?: OperationPreview;
  createdAt: string;
}

export interface EscrowGroup {
  id: string;
  name: string;
  memberCount: number;
  supplierDeposit: number;
  clientDeposit: number;
  supplierProfit: number;
  clientProfit: number;
  supplierOriginalAddress: string;
  clientOriginalAddress: string;
  messages: ChatMessage[];
}

export interface DemoState {
  groups: Record<string, EscrowGroup>;
  transactions: Transaction[];
}

export interface SendTransactionInput {
  groupId: string;
  transactionHash: string;
  requestedAmount?: number;
}

export interface ConfirmOperationInput extends SendTransactionInput {
  action: BusinessAction;
  requestedAmount: number;
  forcedReason: string;
}

export interface OperationResult {
  state: DemoState;
  preview?: OperationPreview;
  error?: string;
}

export interface ActionMeta {
  role: Role;
  operationAction: OperationAction;
  label: string;
}
