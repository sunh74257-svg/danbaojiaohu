import { CopyOutlined, TransactionOutlined } from '@ant-design/icons';
import { Button, Tag, Tooltip } from 'antd';
import type { BusinessAction, ChatMessage, Transaction } from '../domain/types';

interface TransactionMessageCardProps {
  message: ChatMessage;
  transaction: Transaction;
  onAction: (action: BusinessAction) => void;
  submitting?: boolean;
}

const incomeActions: Array<{ action: BusinessAction; label: string }> = [
  { action: 'supplier-deposit', label: '供方上押' },
  { action: 'client-deposit', label: '需方上押' },
  { action: 'supplier-topup', label: '供方加押' },
  { action: 'client-topup', label: '需方加押' }
];

const expenseActions: Array<{ action: BusinessAction; label: string }> = [
  { action: 'supplier-decrease', label: '供方减押' },
  { action: 'client-decrease', label: '需方减押' },
  { action: 'supplier-refund', label: '供方退押' },
  { action: 'client-refund', label: '需方退押' }
];

function formatMoney(amount: number): string {
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 }).format(amount);
}

function CopyText({ value }: { value: string }) {
  return (
    <Tooltip title={value}>
      <button className="copy-value" onClick={() => void navigator.clipboard?.writeText(value)}>
        {value.slice(0, 8)}…{value.slice(-4)} <CopyOutlined />
      </button>
    </Tooltip>
  );
}

export default function TransactionMessageCard({ message, transaction, onAction, submitting = false }: TransactionMessageCardProps) {
  const isIncome = transaction.direction === 'income';
  const actions = isIncome ? incomeActions : expenseActions;
  const requested = message.requestedAmount ?? transaction.amount;
  const profit = requested - transaction.amount;
  const selectable = transaction.status === 'unbound';

  return (
    <article className="transaction-message-card">
      <div className="message-card-title">
        <span><TransactionOutlined /> {message.content}</span>
        <Tag color={isIncome ? 'green' : 'red'}>{isIncome ? '收入账单' : '支出账单'}</Tag>
      </div>
      {isIncome ? (
        <div className="message-amount amount-income">+{formatMoney(transaction.amount)} USDT</div>
      ) : (
        <div className="expense-summary">
          <span>输入金额 <b>{formatMoney(requested)} U</b></span>
          <span>实际支出 <b className="amount-expense">-{formatMoney(transaction.amount)} U</b></span>
          <span>本次利润 <b className="amount-income">+{formatMoney(profit)} U</b></span>
        </div>
      )}
      <div className="message-detail-list">
        <span>转出地址 <CopyText value={transaction.fromAddress} /></span>
        <span>转入地址 <CopyText value={transaction.toAddress} /></span>
        <span>交易 Hash <CopyText value={transaction.hash} /></span>
        <span>交易时间 <b>{transaction.transactionTime}</b></span>
      </div>
      {selectable ? (
        <>
          <p className="action-prompt">请选择业务归属：</p>
          <div className="business-action-grid">
            {actions.map((item) => (
              <Button key={item.action} type="primary" loading={submitting} disabled={submitting} onClick={() => onAction(item.action)}>
                {item.label}
              </Button>
            ))}
          </div>
        </>
      ) : (
        <Tag color="blue">已完成绑定：{transaction.boundBusinessType}</Tag>
      )}
    </article>
  );
}
