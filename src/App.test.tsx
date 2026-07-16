import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from './App';

describe('Telegram escrow prototype', () => {
  it('shows eligible expense cards for 支出 5000', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(
      screen.getByPlaceholderText('在群里发送消息…'),
      '@担保账单机器人 支出 5000'
    );

    expect(await screen.findByText('-4,800.00 USDT')).toBeInTheDocument();
    expect(screen.getByText('预计利润 +200.00 U')).toBeInTheDocument();
    expect(screen.queryByText('-5,000.01 USDT')).not.toBeInTheDocument();
  });

  it('keeps an on-screen demo guide after sending and records a normal action directly', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByPlaceholderText('在群里发送消息…'), '@担保账单机器人 收入');
    await user.click(screen.getAllByRole('button', { name: /发送到当前担保群/ })[0]);

    expect(await screen.findByText('演示步骤 2 / 3 · 账单已发送到担保群')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '供方上押' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText(/供方上押记录成功/).length).toBeGreaterThan(0));
  });
});
