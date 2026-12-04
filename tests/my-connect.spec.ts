import { beforeEach, describe, expect, it } from 'vitest';
import { MyConnectController, formatSubmittedAt } from '../miniprogram/controller/my-connect-controller';
import { resetConnectMocks } from '../miniprogram/mock/connect-data';
import { MockConnectTransport, withdrawPath } from '../miniprogram/services/connect';
import { ConnectApiError } from '../miniprogram/types/connect';
import { connectScenarioStore } from '../miniprogram/store/connect-scenario';

function createHarness() {
  const transport = new MockConnectTransport();
  const controller = new MyConnectController({ transport: transport });
  return { transport, controller };
}

describe('我的对接列表', () => {
  beforeEach(() => {
    resetConnectMocks();
    connectScenarioStore.setScenario('default');
  });

  it('首次加载拿到全部对接记录', async () => {
    const harness = createHarness();
    const data = await harness.controller.load();
    expect(data.loading).toBe(false);
    expect(data.items.length).toBe(5);
    expect(data.empty).toBe(false);
    expect(data.currentTab).toBe('all');
    expect(harness.transport.calls[0]).toBe('/api/mini/me/connect-requests?status=all&page=1');
  });

  it('列表项带资源标题、企业简称、状态标签、提交时间与进展说明', async () => {
    const harness = createHarness();
    const data = await harness.controller.load();
    const first = data.items[0];
    expect(first.resourceTitle).toBe('智能制造联合展示厅（示例）');
    expect(first.enterpriseShortName).toBe('示例智造');
    expect(first.statusLabel).toBe('员工跟进中');
    expect(first.submittedAtText).toBe('2026-11-28 09:20');
    expect(first.staffNote).toContain('示例进展');
  });

  it('提交时间格式化：ISO 转 YYYY-MM-DD HH:mm', () => {
    expect(formatSubmittedAt('2026-11-30T15:05:00+08:00')).toBe('2026-11-30 15:05');
    expect(formatSubmittedAt('2026-11-30')).toBe('2026-11-30');
  });

  it('切换 Tab 会按状态重新拉取', async () => {
    const harness = createHarness();
    await harness.controller.load();
    const ongoing = await harness.controller.switchTab('ongoing');
    expect(ongoing.items.map((item) => item.status)).toEqual(['following', 'submitted']);
    const connected = await harness.controller.switchTab('connected');
    expect(connected.items.length).toBe(1);
    const closed = await harness.controller.switchTab('closed');
    expect(closed.items.map((item) => item.status)).toEqual(['closed']);
    const withdrawn = await harness.controller.switchTab('withdrawn');
    expect(withdrawn.items.map((item) => item.status)).toEqual(['withdrawn']);
  });

  it('重复切换同一个 Tab 不重复请求', async () => {
    const harness = createHarness();
    await harness.controller.load();
    const before = harness.transport.calls.length;
    await harness.controller.switchTab('all');
    expect(harness.transport.calls.length).toBe(before);
  });

  it('上拉加载更多：按页追加', async () => {
    const harness = createHarness();
    harness.controller.pageSize = 2;
    const first = await harness.controller.load();
    expect(first.items.length).toBe(2);
    expect(first.hasMore).toBe(true);
    const second = await harness.controller.loadMore();
    expect(second.items.length).toBe(4);
    expect(harness.controller.page).toBe(2);
  });

  it('下拉刷新会重新拉第一页', async () => {
    const harness = createHarness();
    await harness.controller.load();
    const data = await harness.controller.refresh();
    expect(harness.controller.refreshCount).toBe(1);
    expect(data.refreshing).toBe(false);
    expect(data.items.length).toBe(5);
  });

  it('无数据时置空态（no-data）', async () => {
    connectScenarioStore.setScenario('empty');
    const harness = createHarness();
    const data = await harness.controller.load();
    expect(data.items.length).toBe(0);
    expect(data.empty).toBe(true);
    expect(data.emptyDescription).toBe('暂无对接记录');
  });

  it('筛选无结果与总空态文案不同，避免误导', async () => {
    connectScenarioStore.setScenario('empty');
    const harness = createHarness();
    const allEmpty = await harness.controller.load();
    expect(allEmpty.empty).toBe(true);
    expect(allEmpty.emptyDescription).toBe('暂无对接记录');
    const filtered = await harness.controller.switchTab('ongoing');
    expect(filtered.empty).toBe(true);
    expect(filtered.emptyDescription).toBe('该状态下暂无对接记录');
  });
});

describe('撤回对接意向（AC3：二次确认）', () => {
  beforeEach(() => {
    resetConnectMocks();
    connectScenarioStore.setScenario('default');
  });

  it('点击撤回只打开二次确认，不发请求、不改状态', async () => {
    const harness = createHarness();
    await harness.controller.load();
    const callsBefore = harness.transport.calls.length;
    const data = harness.controller.requestWithdraw('req-demo-2001');
    expect(data.withdrawVisible).toBe(true);
    expect(data.withdrawTargetId).toBe('req-demo-2001');
    expect(data.withdrawTargetTitle).toBe('智能制造联合展示厅（示例）');
    expect(harness.transport.calls.length).toBe(callsBefore);
    const item = data.items.filter((entry) => entry.id === 'req-demo-2001')[0];
    expect(item.status).toBe('following');
    expect(item.statusLabel).toBe('员工跟进中');
  });

  it('取消确认：关闭弹窗、不发请求、状态不变', async () => {
    const harness = createHarness();
    await harness.controller.load();
    const callsBefore = harness.transport.calls.length;
    harness.controller.requestWithdraw('req-demo-2001');
    const data = harness.controller.cancelWithdraw();
    expect(data.withdrawVisible).toBe(false);
    expect(data.withdrawTargetId).toBe('');
    expect(harness.transport.calls.length).toBe(callsBefore);
    expect(data.items.filter((entry) => entry.id === 'req-demo-2001')[0].status).toBe('following');
  });

  it('确认后调用撤回接口，列表项状态变为已撤回', async () => {
    const harness = createHarness();
    await harness.controller.load();
    harness.controller.requestWithdraw('req-demo-2001');
    const data = await harness.controller.confirmWithdraw();
    expect(harness.transport.calls).toContain(withdrawPath('req-demo-2001'));
    const item = data.items.filter((entry) => entry.id === 'req-demo-2001')[0];
    expect(item.status).toBe('withdrawn');
    expect(item.statusLabel).toBe('已撤回');
    expect(item.withdrawable).toBe(false);
    expect(data.withdrawVisible).toBe(false);
    expect(data.withdrawTargetId).toBe('');
  });

  it('已撤回的记录不能再次发起撤回', async () => {
    const harness = createHarness();
    await harness.controller.load();
    const data = harness.controller.requestWithdraw('req-demo-2005');
    expect(data.withdrawVisible).toBe(false);
    expect(data.withdrawTargetId).toBe('');
  });

  it('没有待撤回目标时确认不会发请求', async () => {
    const harness = createHarness();
    await harness.controller.load();
    const callsBefore = harness.transport.calls.length;
    const data = await harness.controller.confirmWithdraw();
    expect(harness.transport.calls.length).toBe(callsBefore);
    expect(data.withdrawVisible).toBe(false);
  });

  it('撤回接口失败：保留原状态与撤回入口，并给出失败提示', async () => {
    const transport = new MockConnectTransport();
    transport.withdrawConnectRequest = async () => {
      throw new ConnectApiError(409, 'NOT_WITHDRAWABLE', '当前状态不可撤回');
    };
    const controller = new MyConnectController({ transport: transport });
    await controller.load();
    controller.requestWithdraw('req-demo-2001');
    const data = await controller.confirmWithdraw();
    const item = data.items.filter((entry) => entry.id === 'req-demo-2001')[0];
    expect(controller.lastWithdrawOk).toBe(false);
    expect(item.status).toBe('following');
    expect(item.statusLabel).toBe('员工跟进中');
    expect(item.withdrawable).toBe(true);
    expect(data.withdrawVisible).toBe(false);
    expect(data.withdrawError).toBe('当前状态不可撤回，请下拉刷新后重试');
  });

  it('撤回接口网络异常：同样不改成本地已撤回', async () => {
    const transport = new MockConnectTransport();
    transport.withdrawConnectRequest = async () => {
      throw new Error('network down');
    };
    const controller = new MyConnectController({ transport: transport });
    await controller.load();
    controller.requestWithdraw('req-demo-2002');
    const data = await controller.confirmWithdraw();
    const item = data.items.filter((entry) => entry.id === 'req-demo-2002')[0];
    expect(item.status).toBe('submitted');
    expect(item.withdrawable).toBe(true);
    expect(data.withdrawError).toBe('撤回失败，请稍后重试');
  });

  it('撤回成功时 lastWithdrawOk 为 true 且失败提示清空', async () => {
    const harness = createHarness();
    await harness.controller.load();
    harness.controller.requestWithdraw('req-demo-2001');
    const data = await harness.controller.confirmWithdraw();
    expect(harness.controller.lastWithdrawOk).toBe(true);
    expect(data.withdrawError).toBe('');
  });

  it('撤回之后重新加载，状态仍然是已撤回', async () => {
    const harness = createHarness();
    await harness.controller.load();
    harness.controller.requestWithdraw('req-demo-2002');
    await harness.controller.confirmWithdraw();
    const reloaded = await harness.controller.load();
    const item = reloaded.items.filter((entry) => entry.id === 'req-demo-2002')[0];
    expect(item.status).toBe('withdrawn');
  });
});
