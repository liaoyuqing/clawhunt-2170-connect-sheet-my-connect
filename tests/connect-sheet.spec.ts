import { beforeEach, describe, expect, it } from 'vitest';
import { ConnectSheetController } from '../miniprogram/controller/connect-sheet-controller';
import type { ConnectSheetView } from '../miniprogram/controller/connect-sheet-controller';
import { resetConnectMocks } from '../miniprogram/mock/connect-data';
import { MockConnectTransport } from '../miniprogram/services/connect';
import { CONTACT_NOTE, DUPLICATE_MESSAGE, REFERENCE_SCRIPTS } from '../miniprogram/utils/connect-view';

/** 一个够 10 字、且不含任何联系方式关键字的对接诉求。 */
const VALID_INTENT = '希望联合举办会员活动，先线上沟通确认合作细节。';

function createHarness() {
  const transport = new MockConnectTransport();
  const views: ConnectSheetView[] = [];
  const submitted: Array<{ resourceId: string; requestId: string }> = [];
  const controller = new ConnectSheetController({
    transport: transport,
    apply: (view: ConnectSheetView) => {
      views.push({ ...view });
    },
    onSubmitted: (detail) => {
      submitted.push(detail);
    },
  });
  return { transport, views, submitted, controller };
}

describe('对接意向弹层', () => {
  beforeEach(() => {
    resetConnectMocks();
  });

  it('输入时实时更新字数', () => {
    const harness = createHarness();
    harness.controller.setIntent('合作');
    expect(harness.controller.view.intentChars).toBe(2);
    harness.controller.setIntent(VALID_INTENT);
    expect(harness.controller.view.intentChars).toBe(VALID_INTENT.length);
  });

  it('少于 10 字时给出提示且不发起请求', async () => {
    const harness = createHarness();
    harness.controller.setIntent('太短');
    expect(harness.controller.view.intentError).toContain('至少 10 字');
    expect(harness.controller.canSubmit()).toBe(false);
    const result = await harness.controller.submit('res-demo-0101');
    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe('INVALID_INTENT');
    expect(harness.controller.submitCount).toBe(0);
    expect(harness.transport.calls.length).toBe(0);
  });

  it('参考话术点击后直接填入输入框', () => {
    const harness = createHarness();
    harness.controller.fillReference(REFERENCE_SCRIPTS[0]);
    expect(harness.controller.view.intent).toBe(REFERENCE_SCRIPTS[0]);
    expect(harness.controller.view.intentError).toBe('');
    expect(harness.controller.canSubmit()).toBe(true);
  });

  it('期望方式选择后写回视图', () => {
    const harness = createHarness();
    harness.controller.setExpectedWay('offline');
    expect(harness.controller.view.expectedWay).toBe('offline');
  });

  it('平台说明文案包含 2 个工作日', () => {
    expect(CONTACT_NOTE).toBe('平台工作人员将在 2 个工作日内联系你，协助双方对接');
  });

  it('提交成功：走 POST 接口、进入成功态、通知详情页（AC2）', async () => {
    const harness = createHarness();
    harness.controller.setIntent(VALID_INTENT);
    const result = await harness.controller.submit('res-demo-0101');
    expect(result.ok).toBe(true);
    expect(result.success).toBe(true);
    expect(result.requestId).not.toBe('');
    expect(harness.controller.submitCount).toBe(1);
    expect(harness.transport.calls).toEqual(['/api/mini/resources/res-demo-0101/connect-requests']);
    expect(harness.controller.view.success).toBe(true);
    expect(harness.controller.view.submitting).toBe(false);
    expect(harness.submitted).toEqual([{ resourceId: 'res-demo-0101', requestId: result.requestId }]);
  });

  it('重复提交返回 409，提示「你已提交过意向」', async () => {
    const harness = createHarness();
    harness.controller.setIntent(VALID_INTENT);
    const result = await harness.controller.submit('res-demo-0102');
    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe('DUPLICATE_REQUEST');
    expect(result.message).toBe(DUPLICATE_MESSAGE);
    expect(harness.controller.view.success).toBe(false);
    expect(harness.controller.view.errorMessage).toBe('你已提交过意向');
  });

  it('409 仍通知详情页切到「已提交意向」（服务端已有该意向）', async () => {
    const harness = createHarness();
    harness.controller.setIntent(VALID_INTENT);
    await harness.controller.submit('res-demo-0102');
    expect(harness.submitted).toEqual([{ resourceId: 'res-demo-0102', requestId: '' }]);
  });

  it('422 联系方式不通知详情页，按钮保持可提交', async () => {
    const harness = createHarness();
    harness.controller.setIntent('可以加我微信详聊具体合作方式');
    await harness.controller.submit('res-demo-0101');
    expect(harness.submitted.length).toBe(0);
    expect(harness.controller.view.success).toBe(false);
  });

  it('内容含联系方式返回 422，提示勿填写联系方式', async () => {
    const harness = createHarness();
    harness.controller.setIntent('可以加我微信详聊具体合作方式');
    const result = await harness.controller.submit('res-demo-0101');
    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe('CONTACT_NOT_ALLOWED');
    expect(result.message).toContain('请勿填写联系方式');
    expect(harness.submitted.length).toBe(0);
  });

  it('超过 300 字被拦下，不发起请求', async () => {
    const harness = createHarness();
    harness.controller.setIntent('合'.repeat(301));
    expect(harness.controller.view.intentError).toContain('最多 300 字');
    const result = await harness.controller.submit('res-demo-0101');
    expect(result.ok).toBe(false);
    expect(harness.transport.calls.length).toBe(0);
  });

  it('连点提交只发一次请求', async () => {
    const harness = createHarness();
    harness.controller.setIntent(VALID_INTENT);
    const first = harness.controller.submit('res-demo-0101');
    const second = await harness.controller.submit('res-demo-0101');
    expect(second.errorCode).toBe('IN_FLIGHT');
    await first;
    expect(harness.controller.submitCount).toBe(1);
    expect(harness.transport.calls.length).toBe(1);
  });

  it('提交过程中 submitting 置为 true', async () => {
    const harness = createHarness();
    harness.controller.setIntent(VALID_INTENT);
    const promise = harness.controller.submit('res-demo-0101');
    expect(harness.controller.view.submitting).toBe(true);
    await promise;
    expect(harness.controller.view.submitting).toBe(false);
  });

  it('资源不存在返回 404 提示', async () => {
    const harness = createHarness();
    harness.controller.setIntent(VALID_INTENT);
    const result = await harness.controller.submit('res-demo-9999');
    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe('RESOURCE_NOT_FOUND');
    expect(result.message).toContain('已下线');
  });
});
