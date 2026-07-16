import { ReloadOutlined, RobotOutlined, SafetyCertificateOutlined, TeamOutlined, UserOutlined } from '@ant-design/icons';
import { Avatar, Button, Divider, Tag, Tooltip } from 'antd';
import type { EscrowGroup, Transaction } from '../domain/types';

interface GroupInfoPanelProps {
  group: EscrowGroup;
  transactions: Transaction[];
  onReset: () => void;
}

function formatMoney(amount: number): string {
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 }).format(amount);
}

export default function GroupInfoPanel({ group, transactions, onReset }: GroupInfoPanelProps) {
  const boundCount = transactions.filter((transaction) => transaction.boundGroup === group.name).length;

  return (
    <aside className="group-info-panel">
      <div className="info-hero">
        <Avatar size={70} className="group-avatar"><SafetyCertificateOutlined /></Avatar>
        <h2>{group.name}</h2>
        <p><TeamOutlined /> {group.memberCount} 位成员</p>
        <Tag color="green">担保演示运行中</Tag>
      </div>
      <Divider />
      <section className="info-section">
        <h3>演示数据面板</h3>
        <div className="metric-grid">
          <Metric label="供方当前押金" value={`${formatMoney(group.supplierDeposit)} U`} />
          <Metric label="需方当前押金" value={`${formatMoney(group.clientDeposit)} U`} />
          <Metric label="供方累计利润" value={`+${formatMoney(group.supplierProfit)} U`} positive />
          <Metric label="需方累计利润" value={`+${formatMoney(group.clientProfit)} U`} positive />
        </div>
        <div className="bound-count"><RobotOutlined /> 当前已绑定 Hash <b>{boundCount}</b></div>
        <Button block icon={<ReloadOutlined />} onClick={onReset}>重置演示数据</Button>
      </section>
      <Divider />
      <section className="info-section">
        <h3>管理员 · 2</h3>
        <Member name="管理员A" role="群主 · 当前操作人" initials="A" />
        <Member name="管理员B" role="财务审核" initials="B" />
      </section>
      <Divider />
      <section className="info-section">
        <h3>机器人 · 1</h3>
        <Member name="担保账单机器人" role="内联账单查询与记录" initials="BOT" bot />
      </section>
      <Divider />
      <section className="info-section origin-addresses">
        <h3>历史上押来源地址</h3>
        <Tooltip title={group.supplierOriginalAddress}><p>供方 <code>{group.supplierOriginalAddress}</code></p></Tooltip>
        <Tooltip title={group.clientOriginalAddress}><p>需方 <code>{group.clientOriginalAddress}</code></p></Tooltip>
      </section>
    </aside>
  );
}

function Metric({ label, value, positive = false }: { label: string; value: string; positive?: boolean }) {
  return <div className="metric-card"><span>{label}</span><strong className={positive ? 'amount-income' : ''}>{value}</strong></div>;
}

function Member({ name, role, initials, bot = false }: { name: string; role: string; initials: string; bot?: boolean }) {
  return (
    <div className="member-row">
      <Avatar className={bot ? 'member-avatar bot-avatar' : 'member-avatar'} icon={bot ? <RobotOutlined /> : <UserOutlined />}>{bot ? undefined : initials}</Avatar>
      <div><b>{name}</b><span>{role}</span></div>
    </div>
  );
}
