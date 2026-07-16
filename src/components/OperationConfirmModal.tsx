import { Alert, Descriptions, Input, Modal, Tag } from 'antd';
import { useEffect, useState } from 'react';
import { getActionMeta } from '../domain/demoState';
import type { OperationPreview } from '../domain/billing';
import type { BusinessAction, EscrowGroup, Transaction } from '../domain/types';

interface OperationConfirmModalProps {
  action: BusinessAction | null;
  group: EscrowGroup;
  transaction: Transaction | null;
  requestedAmount: number;
  preview: OperationPreview | null;
  submitting: boolean;
  onConfirm: (forcedReason: string) => void;
  onCancel: () => void;
}

function formatMoney(amount: number): string {
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 }).format(amount);
}

export default function OperationConfirmModal({
  action,
  group,
  transaction,
  requestedAmount,
  preview,
  submitting,
  onConfirm,
  onCancel
}: OperationConfirmModalProps) {
  const [forcedReason, setForcedReason] = useState('');
  const meta = action ? getActionMeta(action) : null;
  const isRefund = meta?.operationAction === 'refund';
  const addressMismatch = isRefund && preview?.addressMatches === false;

  useEffect(() => setForcedReason(''), [action, transaction?.hash]);

  if (!action || !transaction || !preview || !meta) {
    return null;
  }

  const currentDeposit = meta.role === 'supplier' ? group.supplierDeposit : group.clientDeposit;
  const actionAmount = meta.operationAction === 'deposit' || meta.operationAction === 'topUp'
    ? transaction.amount
    : requestedAmount;
  const actionLabel = meta.operationAction === 'deposit' ? '本次上押' : meta.operationAction === 'topUp' ? '本次加押' : meta.operationAction === 'decrease' ? '本次押金扣减' : '本次退押金额';
  const balanceLabel = meta.role === 'supplier' ? '供方当前押金' : '需方当前押金';
  const originalAddress = meta.role === 'supplier' ? group.supplierOriginalAddress : group.clientOriginalAddress;

  return (
    <Modal
      centered
      open
      title={`${meta.label}确认`}
      okText={addressMismatch ? '强制确认' : `确认${meta.operationAction === 'decrease' ? '减押' : '记录'}`}
      cancelText={addressMismatch ? '返回检查' : '取消'}
      confirmLoading={submitting}
      okButtonProps={{ disabled: !preview.valid || (addressMismatch && !forcedReason.trim()) }}
      onOk={() => onConfirm(forcedReason)}
      onCancel={onCancel}
    >
      {!preview.valid && <Alert className="modal-alert" type="error" showIcon message={preview.error} />}
      {isRefund && preview.valid && actionAmount !== currentDeposit && (
        <Alert className="modal-alert" type="warning" showIcon message="风险提示：退押金额必须等于当前角色全部押金" />
      )}
      <Descriptions bordered size="small" column={1} className="confirm-description">
        <Descriptions.Item label={balanceLabel}>{formatMoney(currentDeposit)} U</Descriptions.Item>
        <Descriptions.Item label={actionLabel}>{formatMoney(actionAmount)} U</Descriptions.Item>
        {!['deposit', 'topUp'].includes(meta.operationAction) && (
          <Descriptions.Item label="链上实际支出">{formatMoney(transaction.amount)} U</Descriptions.Item>
        )}
        <Descriptions.Item label="本次利润"><span className="amount-income">+{formatMoney(preview.profit)} U</span></Descriptions.Item>
        <Descriptions.Item label="操作后押金">{formatMoney(preview.nextDeposit)} U</Descriptions.Item>
        <Descriptions.Item label="交易 Hash"><code>{transaction.hash}</code></Descriptions.Item>
      </Descriptions>
      {isRefund && (
        <div className={addressMismatch ? 'address-warning mismatch' : 'address-warning'}>
          <Tag color={addressMismatch ? 'red' : 'green'}>{meta.role === 'supplier' ? '供方' : '需方'}原地址匹配：{addressMismatch ? '不匹配' : '匹配'}</Tag>
          {addressMismatch && (
            <>
              <p>原地址：<code>{originalAddress}</code></p>
              <p>本次退押地址：<code>{transaction.toAddress}</code></p>
              <Input.TextArea value={forcedReason} onChange={(event) => setForcedReason(event.target.value)} placeholder="请填写强制确认原因（必填）" autoSize={{ minRows: 2, maxRows: 3 }} />
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
