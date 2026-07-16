import { CheckCircleFilled, CopyOutlined, SendOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Tag, Tooltip } from 'antd';
import type { InlineQuery } from '../domain/billing';
import type { Transaction } from '../domain/types';

interface InlineQueryPanelProps {
  query: InlineQuery;
  transactions: Transaction[];
  onSelect: (transaction: Transaction) => void;
}

const statusMeta = {
  unbound: { label: '未绑定', color: 'default' },
  bound: { label: '已绑定', color: 'blue' },
  processing: { label: '处理中', color: 'gold' },
  failed: { label: '交易失败', color: 'red' }
} as const;

function formatMoney(amount: number): string {
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 }).format(amount);
}

function shortHash(value: string): string {
  return value.length > 15 ? `${value.slice(0, 7)}…${value.slice(-5)}` : value;
}

function CopyValue({ value }: { value: string }) {
  return (
    <Tooltip title="复制完整内容">
      <button
        className="copy-value"
        aria-label={`复制 ${value}`}
        onClick={(event) => {
          event.stopPropagation();
          void navigator.clipboard?.writeText(value);
        }}
      >
        <span>{shortHash(value)}</span>
        <CopyOutlined />
      </button>
    </Tooltip>
  );
}

export default function InlineQueryPanel({ query, transactions, onSelect }: InlineQueryPanelProps) {
  if (query.kind === 'none') {
    return null;
  }

  if (query.kind === 'invalid') {
    return <Alert className="inline-alert" showIcon type="warning" message={query.message} />;
  }

  const isIncome = query.kind === 'income';

  return (
    <section className="inline-query-panel" aria-label="内联账单查询结果">
      <div className="inline-query-header">
        <div>
          <p className="eyebrow">担保账单机器人 · 内联查询</p>
          <h3>{isIncome ? '最近收入交易' : `支出交易 ≤ ${formatMoney(query.amount)} U`}</h3>
        </div>
        <span className="result-count">{transactions.length} 笔结果</span>
      </div>

      <div className="transaction-result-list">
        {transactions.map((transaction) => {
          const selectable = transaction.status === 'unbound';
          const status = statusMeta[transaction.status];
          const sign = transaction.direction === 'income' ? '+' : '-';
          const profit = query.kind === 'expense' ? query.amount - transaction.amount : 0;

          return (
            <Card
              key={transaction.id}
              className={`inline-transaction-card ${transaction.direction} ${selectable ? 'is-selectable' : 'is-disabled'}`}
              size="small"
              onClick={() => selectable && onSelect(transaction)}
            >
              <div className="card-heading-row">
                <div className="bill-notice">
                  <CheckCircleFilled />
                  <span>账单地址交易通知</span>
                </div>
                <Tag color={status.color}>{status.label}</Tag>
              </div>
              <div className="transaction-value-row">
                <div>
                  <span className="field-label">交易类型</span>
                  <strong>{transaction.direction === 'income' ? '收入' : '支出'}</strong>
                </div>
                <div className={transaction.direction === 'income' ? 'amount-income' : 'amount-expense'}>
                  {sign}{formatMoney(transaction.amount)} USDT
                </div>
              </div>
              {query.kind === 'expense' && (
                <div className="profit-estimate">预计利润 +{formatMoney(profit)} U</div>
              )}
              <div className="transaction-meta-grid">
                <span>转出地址 <CopyValue value={transaction.fromAddress} /></span>
                <span>转入地址 <CopyValue value={transaction.toAddress} /></span>
                <span>交易 Hash <CopyValue value={transaction.hash} /></span>
                <span>交易时间 <b>{transaction.transactionTime}</b></span>
              </div>
              {transaction.status === 'bound' && (
                <p className="bound-detail">已绑定：{transaction.boundBusinessType} · {transaction.boundGroup} · {transaction.operator}</p>
              )}
              {selectable && (
                <Button className="send-bill-button" type="primary" size="small" icon={<SendOutlined />}>
                  发送到当前担保群
                </Button>
              )}
            </Card>
          );
        })}
      </div>
    </section>
  );
}
