import { beforeEach, describe, expect, it } from 'vitest';
import { ResourceDetailController } from '../miniprogram/controller/resource-detail-controller';
import { resetConnectMocks } from '../miniprogram/mock/connect-data';
import { MockConnectTransport } from '../miniprogram/services/connect';

function createHarness() {
  const transport = new MockConnectTransport();
  const controller = new ResourceDetailController({ transport: transport });
  return { transport, controller };
}

describe('资源详情页的对接入口（AC2）', () => {
  beforeEach(() => {
    resetConnectMocks();
  });

  it('未提交过意向时按钮为「申请对接」', async () => {
    const harness = createHarness();
    const view = await harness.controller.load('res-demo-0101');
    expect(view.title).toBe('智能制造联合展示厅（示例）');
    expect(view.enterpriseShortName).toBe('示例智造');
    expect(view.connectState).toBe('can_connect');
    expect(view.buttonText).toBe('申请对接');
  });

  it('已经提交过的资源按钮直接是「已提交意向」', async () => {
    const harness = createHarness();
    const view = await harness.controller.load('res-demo-0102');
    expect(view.connectState).toBe('requested');
    expect(view.buttonText).toBe('已提交意向');
  });

  it('点击按钮打开弹层，关闭后收回', async () => {
    const harness = createHarness();
    await harness.controller.load('res-demo-0101');
    expect(harness.controller.openSheet().sheetVisible).toBe(true);
    expect(harness.controller.closeSheet().sheetVisible).toBe(false);
  });

  it('弹层提交成功后按钮切换为「已提交意向」（AC2 关键断言）', async () => {
    const harness = createHarness();
    const before = await harness.controller.load('res-demo-0101');
    expect(before.buttonText).toBe('申请对接');
    harness.controller.openSheet();
    const after = harness.controller.onSubmitted({ resourceId: 'res-demo-0101', requestId: 'req-demo-3100' });
    expect(after.connectState).toBe('requested');
    expect(after.buttonText).toBe('已提交意向');
    expect(after.submitted).toBe(true);
    expect(after.sheetVisible).toBe(true);
  });

  it('资源不存在时给出兜底文案', async () => {
    const harness = createHarness();
    const view = await harness.controller.load('res-demo-9999');
    expect(view.title).toBe('资源不存在或已下线');
    expect(view.summary).toContain('资源大厅');
  });
});
