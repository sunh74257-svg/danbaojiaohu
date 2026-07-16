# Telegram 担保机器人账单原型 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local React prototype that demonstrates Telegram-style inline billing queries and the four escrow deposit flows.

**Architecture:** Keep business rules in a dependency-free domain module so deposit, profit, validation and address matching are directly testable. Render a single desktop application around that module with local transaction/group mocks and Ant Design components; React state owns transactions, active group, message history and confirmation state.

**Tech Stack:** React 18, TypeScript, Vite, Ant Design, Vitest.

## Global Constraints

- No Telegram Bot API, blockchain API, backend, network requests or persistence.
- Render in Chinese and optimise for desktop widths of at least 1440px.
- Support QT40/QT41/QT42 with isolated mutable state and a full reset.
- Income can only create deposit/top-up actions and has 0U profit.
- Expense input is positive numeric with no more than six decimals; results are expenses no greater than the requested amount.
- Every transaction Hash can bind exactly once; failed and bound transactions are not selectable.
- Withdrawal requires zero ending balance, a match warning must gate forced confirmation behind a reason, and confirmed records show operator/time.

---

### Task 1: Scaffold the Vite application and verify pure billing rules

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `index.html`
- Create: `src/main.tsx`
- Create: `src/domain/billing.ts`
- Create: `src/domain/billing.test.ts`

**Interfaces:**
- Produces `parseInlineQuery(input: string): InlineQuery` and `prepareOperation(input: OperationInput): OperationPreview`.
- `OperationInput` contains `role`, `action`, `currentDeposit`, `requestedAmount`, `actualExpense`, `sourceAddress`, and `payoutAddress`.
- `OperationPreview` returns `valid`, `error?`, `profit`, `nextDeposit`, and `addressMatches?`.

- [ ] **Step 1: Write the failing domain test**

```ts
import { describe, expect, it } from 'vitest';
import { parseInlineQuery, prepareOperation } from './billing';

describe('billing rules', () => {
  it('filters expense queries and calculates 200U profit', () => {
    expect(parseInlineQuery('@担保账单机器人 支出 5000')).toEqual({ kind: 'expense', amount: 5000 });
    expect(prepareOperation({ role: 'supplier', action: 'decrease', currentDeposit: 10000, requestedAmount: 5000, actualExpense: 4800, sourceAddress: 'T-source', payoutAddress: 'T-destination' })).toMatchObject({ valid: true, profit: 200, nextDeposit: 5000 });
  });

  it('rejects invalid expense amounts and nonzero withdrawal endings', () => {
    expect(parseInlineQuery('@担保账单机器人 支出 -10')).toMatchObject({ kind: 'invalid' });
    expect(prepareOperation({ role: 'client', action: 'refund', currentDeposit: 4500, requestedAmount: 5000, actualExpense: 4700, sourceAddress: 'T-client', payoutAddress: 'T-client' })).toMatchObject({ valid: false, error: '退押金额必须等于当前全部押金' });
  });
});
```

- [ ] **Step 2: Run the test to verify red state**

Run: `npm test -- src/domain/billing.test.ts`

Expected: FAIL because the `billing` module does not yet exist.

- [ ] **Step 3: Implement the domain module**

```ts
export type InlineQuery = { kind: 'income' } | { kind: 'expense'; amount: number } | { kind: 'invalid'; message: string } | { kind: 'none' };
export type OperationAction = 'deposit' | 'topUp' | 'decrease' | 'refund';
export type OperationInput = { role: 'supplier' | 'client'; action: OperationAction; currentDeposit: number; requestedAmount: number; actualExpense: number; sourceAddress: string; payoutAddress: string };
export type OperationPreview = { valid: boolean; error?: string; profit: number; nextDeposit: number; addressMatches?: boolean };

export function parseInlineQuery(input: string): InlineQuery {
  const text = input.trim();
  if (!text.includes('@担保账单机器人')) return { kind: 'none' };
  if (/^@担保账单机器人\s+收入$/.test(text)) return { kind: 'income' };
  const match = text.match(/^@担保账单机器人\s+支出\s+([0-9]+(?:\.[0-9]{1,6})?)$/);
  if (!match || Number(match[1]) <= 0) return { kind: 'invalid', message: '支出查询请输入大于 0、最多 6 位小数的金额' };
  return { kind: 'expense', amount: Number(match[1]) };
}

export function prepareOperation(input: OperationInput): OperationPreview {
  const income = input.action === 'deposit' || input.action === 'topUp';
  if (income) return { valid: true, profit: 0, nextDeposit: input.currentDeposit + input.actualExpense };
  if (input.requestedAmount > input.currentDeposit) return { valid: false, error: '押金余额不足', profit: 0, nextDeposit: input.currentDeposit };
  if (input.action === 'refund' && input.requestedAmount !== input.currentDeposit) return { valid: false, error: '退押金额必须等于当前全部押金', profit: 0, nextDeposit: input.currentDeposit };
  return { valid: true, profit: input.requestedAmount - input.actualExpense, nextDeposit: input.currentDeposit - input.requestedAmount, addressMatches: input.sourceAddress === input.payoutAddress };
}
```

- [ ] **Step 4: Run the domain test to verify green state**

Run: `npm test -- src/domain/billing.test.ts`

Expected: PASS with two tests.

### Task 2: Add deterministic local data and stateful operation helpers

**Files:**
- Create: `src/data/mockData.ts`
- Create: `src/domain/types.ts`
- Create: `src/domain/demoState.ts`
- Create: `src/domain/demoState.test.ts`

**Interfaces:**
- Produces `createInitialGroups(): EscrowGroup[]`, `createInitialTransactions(): Transaction[]`, `selectQueryResults(transactions, query)` and `applyConfirmedOperation(state, operation)`.
- `EscrowGroup` holds balances, profits, original deposit addresses, messages and bound hashes.

- [ ] **Step 1: Write failing tests for query filtering and a confirmed binding**

```ts
it('shows only expenses at or below the inline amount', () => {
  const results = selectQueryResults(createInitialTransactions(), { kind: 'expense', amount: 5000 });
  expect(results.every((transaction) => transaction.direction === 'expense' && transaction.amount <= 5000)).toBe(true);
  expect(results.map((transaction) => transaction.amount)).toContain(4800);
  expect(results.map((transaction) => transaction.amount)).not.toContain(5100);
});

it('binds a 4800U expense as a 5000U supplier decrease', () => {
  const next = applyConfirmedOperation(createInitialDemoState(), { groupId: 'qt40', transactionHash: 'HASH4800', action: 'supplier-decrease', requestedAmount: 5000, forcedReason: '' });
  expect(next.groups.qt40.supplierDeposit).toBe(5000);
  expect(next.groups.qt40.supplierProfit).toBe(200);
  expect(next.transactions.find((transaction) => transaction.hash === 'HASH4800')?.status).toBe('bound');
});
```

- [ ] **Step 2: Run to verify red state**

Run: `npm test -- src/domain/demoState.test.ts`

Expected: FAIL because the local data/state module does not yet exist.

- [ ] **Step 3: Implement focused mock data and immutable helpers**

```ts
export const createInitialTransactions = (): Transaction[] => [
  ...[100, 200, 500, 1000, 5000].map((amount) => incomeTransaction(amount)),
  ...[100, 480, 950, 3000, 4500, 4700, 4800, 5000].map((amount) => expenseTransaction(amount)),
  { ...incomeTransaction(200), hash: 'HASHBOUND', status: 'bound', boundGroup: 'QT41 担保群', boundBusinessType: '供方上押', operator: '管理员B' },
  { ...expenseTransaction(800), hash: 'HASHFAILED', status: 'failed' },
];

export const createInitialGroups = (): Record<string, EscrowGroup> => ({
  qt40: group('QT40 担保群', 10000, 4500, 'T-SUP-QT40-ORIGIN', 'T-CLI-QT40-ORIGIN'),
  qt41: group('QT41 担保群', 2500, 1800, 'T-SUP-QT41-ORIGIN', 'T-CLI-QT41-ORIGIN'),
  qt42: group('QT42 担保群', 800, 1200, 'T-SUP-QT42-ORIGIN', 'T-CLI-QT42-ORIGIN'),
});

export const selectQueryResults = (items: Transaction[], query: InlineQuery) =>
  query.kind === 'income' ? items.filter((item) => item.direction === 'income') :
  query.kind === 'expense' ? items.filter((item) => item.direction === 'expense' && item.amount <= query.amount) : [];
```

`applyConfirmedOperation` must reject an existing `boundGroup`, use `prepareOperation`, mutate neither argument, set the selected hash to `bound`, set the group/action/operator metadata, update the selected role balance and cumulative profit, and append one success message with the current local time.

- [ ] **Step 4: Run the complete domain suite**

Run: `npm test -- src/domain`

Expected: PASS; query filtering, duplicate protection, profit, balance and refund rules are asserted.

### Task 3: Build the Telegram-style prototype UI

**Files:**
- Create: `src/App.tsx`
- Create: `src/styles.css`
- Create: `src/components/InlineQueryPanel.tsx`
- Create: `src/components/TransactionMessageCard.tsx`
- Create: `src/components/OperationConfirmModal.tsx`
- Create: `src/components/GroupInfoPanel.tsx`

**Interfaces:**
- `InlineQueryPanel` consumes query, filtered transactions and `onSelect(transaction)`.
- `TransactionMessageCard` consumes a group message and `onAction(action)`.
- `OperationConfirmModal` consumes selected transaction/action/preview, `onConfirm(forcedReason)` and `onCancel()`.

- [ ] **Step 1: Write a failing UI smoke test**

```tsx
it('shows eligible expense cards for 支出 5000', async () => {
  render(<App />);
  await userEvent.type(screen.getByPlaceholderText('在群里发送消息…'), '@担保账单机器人 支出 5000');
  expect(await screen.findByText('-4,800.00 USDT')).toBeInTheDocument();
  expect(screen.queryByText('-5,000.01 USDT')).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Run to verify red state**

Run: `npm test -- src/App.test.tsx`

Expected: FAIL because `App` and the test runner setup do not yet exist.

- [ ] **Step 3: Implement the components and state wiring**

```tsx
const [demo, setDemo] = useState(createInitialDemoState);
const [input, setInput] = useState('');
const [pending, setPending] = useState<PendingOperation | null>(null);
const query = parseInlineQuery(input);
const results = selectQueryResults(demo.transactions, query);

function confirmOperation(forcedReason: string) {
  if (!pending) return;
  setSubmitting(true);
  window.setTimeout(() => {
    setDemo((current) => applyConfirmedOperation(current, { ...pending, forcedReason }));
    setPending(null);
    setSubmitting(false);
    message.success('担保记录已成功写入群聊');
  }, 450);
}
```

Render the left group navigator, a centre chat column with `InlineQueryPanel` above the input, and `GroupInfoPanel` at right. A transaction selection appends an unbound robot message; income messages expose only `供方上押/需方上押/供方加押/需方加押`, expense messages only `供方减押/需方减押/供方退押/需方退押`. `OperationConfirmModal` displays the calculated preview and an `Alert` plus mandatory `Input.TextArea` only when a refund address mismatches. Use Ant Design `Modal`, `Alert`, `Button`, `Tag`, `message` and `Tooltip`; button loading prevents repeat confirmation. The reset control calls `setDemo(createInitialDemoState())`.

- [ ] **Step 4: Run UI and domain tests**

Run: `npm test -- --run`

Expected: PASS with domain and UI test coverage.

### Task 4: Build and manually verify the four required flows

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/styles.css`

**Interfaces:**
- No new public interfaces; adjust only presentation or event wiring discovered by verification.

- [ ] **Step 1: Produce a production build**

Run: `npm run build`

Expected: Vite exits with code 0 and emits `dist/`.

- [ ] **Step 2: Launch locally and test the visible flow**

Run: `npm run dev -- --host 127.0.0.1`

Expected: browser-visible desktop prototype renders at the reported local URL.

- [ ] **Step 3: Verify four acceptance paths and reset**

On QT40, type `@担保账单机器人 收入`, select `+1,000.00 USDT`, choose `供方上押`, confirm and observe supplier deposit `11,000U`; repeat with `+500.00 USDT` and `需方加押` to observe client deposit `5,000U`. Type `@担保账单机器人 支出 5000`, confirm no result exceeds 5000U, select `-4,800.00 USDT`, choose `供方减押`, confirm and observe supplier `6,000U` and 200U profit. Repeat with `-4,700.00 USDT` and `需方退押`, observe matching-address status, confirm and observe client `0U` and 300U profit. Finally click reset and observe supplier/client values return to `10,000U/4,500U`.

- [ ] **Step 4: Re-run final verification**

Run: `npm test -- --run && npm run build`

Expected: both commands exit 0 without test failures or TypeScript errors.
