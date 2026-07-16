import { MenuFoldOutlined, MoreOutlined, PaperClipOutlined, SearchOutlined, SendOutlined, SmileOutlined } from '@ant-design/icons';
import { Avatar, Button, ConfigProvider, Input, Tooltip, message } from 'antd';
import { useMemo, useState } from 'react';
import InlineQueryPanel from './components/InlineQueryPanel';
import OperationConfirmModal from './components/OperationConfirmModal';
import GroupInfoPanel from './components/GroupInfoPanel';
import TransactionMessageCard from './components/TransactionMessageCard';
import { parseInlineQuery } from './domain/billing';
import {
  applyConfirmedOperation,
  createInitialDemoState,
  getActionMeta,
  previewBusinessOperation,
  selectQueryResults,
  sendTransactionToGroup
} from './domain/demoState';
import type { BusinessAction, Transaction } from './domain/types';

interface PendingOperation {
  transactionHash: string;
  action: BusinessAction;
  requestedAmount: number;
}

function groupInitials(name: string): string {
  return name.slice(2, 4);
}

export default function App() {
  const [demo, setDemo] = useState(createInitialDemoState);
  const [activeGroupId, setActiveGroupId] = useState('qt40');
  const [input, setInput] = useState('');
  const [pending, setPending] = useState<PendingOperation | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [messageApi, contextHolder] = message.useMessage();
  const activeGroup = demo.groups[activeGroupId];
  const query = parseInlineQuery(input);
  const results = useMemo(() => selectQueryResults(demo.transactions, query), [demo.transactions, query]);
  const pendingTransaction = pending ? demo.transactions.find((transaction) => transaction.hash === pending.transactionHash) ?? null : null;
  const pendingPreview = pending && pendingTransaction
    ? previewBusinessOperation(activeGroup, pendingTransaction, pending.action, pending.requestedAmount)
    : null;

  function selectTransaction(transaction: Transaction) {
    if (transaction.status !== 'unbound') {
      messageApi.warning('已绑定或失败的账单不能再次选择');
      return;
    }
    setDemo((current) => sendTransactionToGroup(current, {
      groupId: activeGroupId,
      transactionHash: transaction.hash,
      ...(query.kind === 'expense' ? { requestedAmount: query.amount } : {})
    }));
    setInput('');
    messageApi.success('账单已发送到当前担保群');
  }

  function chooseAction(transactionHash: string, requestedAmount: number | undefined, action: BusinessAction) {
    if (submitting) {
      return;
    }

    const transaction = demo.transactions.find((item) => item.hash === transactionHash);
    if (!transaction || transaction.status !== 'unbound') {
      messageApi.warning('该账单已完成绑定');
      return;
    }
    const meta = getActionMeta(action);
    const operation = {
      transactionHash,
      action,
      requestedAmount: meta.operationAction === 'deposit' || meta.operationAction === 'topUp' ? transaction.amount : requestedAmount ?? transaction.amount
    };
    const preview = previewBusinessOperation(activeGroup, transaction, action, operation.requestedAmount);

    if (!preview.valid) {
      messageApi.error(preview.error ?? '当前账单无法完成该操作');
      return;
    }

    if (meta.operationAction === 'refund' && preview.addressMatches === false) {
      setPending(operation);
      messageApi.warning('退押地址不匹配，需要填写强制确认原因');
      return;
    }

    runOperation(operation, '');
  }

  function runOperation(operation: PendingOperation, forcedReason: string) {
    if (submitting) return;
    setSubmitting(true);
    window.setTimeout(() => {
      setDemo((current) => {
        const outcome = applyConfirmedOperation(current, {
          groupId: activeGroupId,
          transactionHash: operation.transactionHash,
          action: operation.action,
          requestedAmount: operation.requestedAmount,
          forcedReason
        });
        if (outcome.error) {
          messageApi.error(outcome.error);
          return outcome.state;
        }
        messageApi.success('担保记录成功，已同步更新演示数据');
        return outcome.state;
      });
      setPending(null);
      setSubmitting(false);
    }, 480);
  }

  function confirmOperation(forcedReason: string) {
    if (!pending) return;
    runOperation(pending, forcedReason);
  }

  function resetDemo() {
    setDemo(createInitialDemoState());
    setInput('');
    setPending(null);
    messageApi.success('演示数据已重置');
  }

  return (
    <ConfigProvider theme={{ token: { colorPrimary: '#3390ec', borderRadius: 10, fontFamily: 'Inter, "PingFang SC", "Microsoft YaHei", sans-serif' } }}>
      {contextHolder}
      <main className="telegram-shell">
        <aside className="chat-list-panel">
          <div className="chat-list-topbar">
            <Button type="text" shape="circle" icon={<MenuFoldOutlined />} />
            <div className="brand-lockup"><span className="brand-dot" /><b>Telegram</b></div>
            <Button type="text" shape="circle" icon={<MoreOutlined />} />
          </div>
          <Input className="chat-search" prefix={<SearchOutlined />} placeholder="搜索" />
          <p className="list-label">担保群组</p>
          <div className="group-list">
            {Object.values(demo.groups).map((group) => {
              const active = group.id === activeGroupId;
              const latest = group.messages[group.messages.length - 1];
              return (
                <button key={group.id} className={`group-list-item ${active ? 'active' : ''}`} onClick={() => { setActiveGroupId(group.id); setInput(''); setPending(null); }}>
                  <Avatar className="group-list-avatar">{groupInitials(group.name)}</Avatar>
                  <span className="group-list-copy"><b>{group.name}</b><small>{latest?.content.split('\n')[0]}</small></span>
                  <span className="group-list-time">{latest?.createdAt}</span>
                </button>
              );
            })}
          </div>
          <div className="demo-hint"><b>演示提示</b><span>在输入框键入“@担保账单机器人 收入”或“@担保账单机器人 支出 5000”。</span></div>
        </aside>

        <section className="chat-panel">
          <header className="chat-header">
            <Avatar className="header-avatar">40</Avatar>
            <div><h1>{activeGroup.name}</h1><p>{activeGroup.memberCount} 位成员，2 位管理员</p></div>
            <div className="header-actions"><Button type="text" shape="circle" icon={<SearchOutlined />} /><Button type="text" shape="circle" icon={<MoreOutlined />} /></div>
          </header>
          <div className="chat-scroll-area">
            <div className="chat-date-pill">今天</div>
            {activeGroup.messages.map((chatMessage) => {
              if (chatMessage.kind === 'transaction' && chatMessage.transactionHash) {
                const transaction = demo.transactions.find((item) => item.hash === chatMessage.transactionHash);
                return transaction ? (
                  <div className="chat-message robot-message" key={chatMessage.id}>
                    <span className="sender-name">担保账单机器人</span>
                    <TransactionMessageCard message={chatMessage} transaction={transaction} submitting={submitting} onAction={(action) => chooseAction(transaction.hash, chatMessage.requestedAmount, action)} />
                    <span className="bubble-time">{chatMessage.createdAt}</span>
                  </div>
                ) : null;
              }
              if (chatMessage.kind === 'guide') {
                const [heading, ...steps] = chatMessage.content.split('\n');
                return (
                  <div className="demo-guide-message" key={chatMessage.id}>
                    <strong>{heading}</strong>
                    <p>{steps.join(' ')}</p>
                    <span>{chatMessage.createdAt}</span>
                  </div>
                );
              }
              return (
                <div className={`chat-message ${chatMessage.kind === 'success' ? 'success-message robot-message' : chatMessage.sender === '管理员A' ? 'own-message' : 'robot-message'}`} key={chatMessage.id}>
                  {chatMessage.sender !== '管理员A' && <span className="sender-name">{chatMessage.sender}</span>}
                  <p>{chatMessage.content}</p>
                  <span className="bubble-time">{chatMessage.createdAt}</span>
                </div>
              );
            })}
          </div>
          <div className="composer-zone">
            <InlineQueryPanel query={query} transactions={results} onSelect={selectTransaction} />
            <div className="composer-row">
              <Button type="text" shape="circle" icon={<PaperClipOutlined />} />
              <Input.TextArea value={input} onChange={(event) => setInput(event.target.value)} placeholder="在群里发送消息…" autoSize={{ minRows: 1, maxRows: 3 }} />
              <Tooltip title="表情"><Button type="text" shape="circle" icon={<SmileOutlined />} /></Tooltip>
              <Button type="primary" shape="circle" icon={<SendOutlined />} aria-label="发送消息" onClick={() => input.trim() && messageApi.info('使用账单命令可展示内联结果')} />
            </div>
          </div>
        </section>

        <GroupInfoPanel group={activeGroup} transactions={demo.transactions} onReset={resetDemo} />
        <OperationConfirmModal
          action={pending?.action ?? null}
          group={activeGroup}
          transaction={pendingTransaction}
          requestedAmount={pending?.requestedAmount ?? 0}
          preview={pendingPreview}
          submitting={submitting}
          onConfirm={confirmOperation}
          onCancel={() => !submitting && setPending(null)}
        />
      </main>
    </ConfigProvider>
  );
}
