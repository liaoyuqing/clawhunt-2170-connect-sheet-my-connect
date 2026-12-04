import { describe, expect, it } from 'vitest';
import { ConnectApiError } from '../miniprogram/types/connect';
import {
  CONNECT_STATUS_META,
  CONNECT_TABS,
  CONNECT_STATE_BUTTON_TEXT,
  CONTACT_FORBIDDEN_MESSAGE,
  DUPLICATE_MESSAGE,
  INTENT_MAX_LENGTH,
  INTENT_MIN_LENGTH,
  canWithdraw,
  connectErrorCode,
  connectErrorMessage,
  countIntentChars,
  detailButtonText,
  filterByTab,
  tabMatchesStatus,
  validateIntent,
} from '../miniprogram/utils/connect-view';
import type { ConnectRequestItem } from '../miniprogram/types/connect';

function makeItem(id: string, status: ConnectRequestItem['status']): ConnectRequestItem {
  return {
    id: id,
    resourceId: 'res-demo-0000',
    resourceTitle: '示例资源',
    enterpriseShortName: '示例企业',
    status: status,
    submittedAt: '2026-11-01T09:00:00+08:00',
    staffNote: '示例进展',
  };
}

describe('对接诉求字数校验（10-300 字）', () => {
  it('按 Unicode 码点计数，忽略首尾空白', () => {
    expect(countIntentChars('  合作  ')).toBe(2);
    expect(countIntentChars('')).toBe(0);
  });

  it('空内容提示填写对接诉求', () => {
    const result = validateIntent('   ');
    expect(result.ok).toBe(false);
    expect(result.message).toBe('请填写对接诉求');
  });

  it('少于 10 字不通过，并提示还差几个字', () => {
    const result = validateIntent('太短了');
    expect(result.ok).toBe(false);
    expect(result.chars).toBe(3);
    expect(result.message).toContain('至少 ' + INTENT_MIN_LENGTH + ' 字');
    expect(result.message).toContain('还差 7 字');
  });

  it('正好 10 字通过', () => {
    const result = validateIntent('一二三四五六七八九十');
    expect(result.ok).toBe(true);
    expect(result.message).toBe('');
  });

  it('正好 300 字通过', () => {
    const result = validateIntent('合'.repeat(INTENT_MAX_LENGTH));
    expect(result.ok).toBe(true);
    expect(result.chars).toBe(300);
  });

  it('超过 300 字不通过，并提示超出几个字', () => {
    const result = validateIntent('合'.repeat(301));
    expect(result.ok).toBe(false);
    expect(result.message).toContain('最多 ' + INTENT_MAX_LENGTH + ' 字');
    expect(result.message).toContain('已超出 1 字');
  });
});

describe('状态 Tab 与过滤', () => {
  it('五个 Tab 与需求一致', () => {
    expect(CONNECT_TABS.map((tab) => tab.label)).toEqual(['全部', '进行中', '已促成', '未促成', '已撤回']);
  });

  it('进行中包含已提交与员工跟进中', () => {
    expect(tabMatchesStatus('ongoing', 'submitted')).toBe(true);
    expect(tabMatchesStatus('ongoing', 'following')).toBe(true);
    expect(tabMatchesStatus('ongoing', 'connected')).toBe(false);
  });

  it('按 Tab 过滤列表', () => {
    const items = [makeItem('a', 'submitted'), makeItem('b', 'following'), makeItem('c', 'connected'), makeItem('d', 'closed'), makeItem('e', 'withdrawn')];
    expect(filterByTab(items, 'all').length).toBe(5);
    expect(filterByTab(items, 'ongoing').map((item) => item.id)).toEqual(['a', 'b']);
    expect(filterByTab(items, 'connected').map((item) => item.id)).toEqual(['c']);
    expect(filterByTab(items, 'closed').map((item) => item.id)).toEqual(['d']);
    expect(filterByTab(items, 'withdrawn').map((item) => item.id)).toEqual(['e']);
  });

  it('只有进行中的意向可以撤回', () => {
    expect(canWithdraw(makeItem('a', 'submitted'))).toBe(true);
    expect(canWithdraw(makeItem('b', 'following'))).toBe(true);
    expect(canWithdraw(makeItem('c', 'connected'))).toBe(false);
    expect(canWithdraw(makeItem('d', 'closed'))).toBe(false);
    expect(canWithdraw(makeItem('e', 'withdrawn'))).toBe(false);
  });

  it('五种状态的中文标签', () => {
    expect(CONNECT_STATUS_META.submitted.label).toBe('已提交');
    expect(CONNECT_STATUS_META.following.label).toBe('员工跟进中');
    expect(CONNECT_STATUS_META.connected.label).toBe('已促成');
    expect(CONNECT_STATUS_META.closed.label).toBe('未促成');
    expect(CONNECT_STATUS_META.withdrawn.label).toBe('已撤回');
  });
});

describe('详情页按钮文案', () => {
  it('已提交意向时为「已提交意向」', () => {
    expect(detailButtonText('requested')).toBe('已提交意向');
    expect(CONNECT_STATE_BUTTON_TEXT.requested).toBe('已提交意向');
  });

  it('可对接时为「申请对接」', () => {
    expect(detailButtonText('can_connect')).toBe('申请对接');
  });
});

describe('平台错误映射', () => {
  it('409 映射为「你已提交过意向」', () => {
    const error = new ConnectApiError(409, 'DUPLICATE_REQUEST', '已提交过意向');
    expect(connectErrorCode(error)).toBe('DUPLICATE_REQUEST');
    expect(connectErrorMessage(error)).toBe(DUPLICATE_MESSAGE);
    expect(DUPLICATE_MESSAGE).toBe('你已提交过意向');
  });

  it('422 CONTACT_NOT_ALLOWED 提示勿填写联系方式', () => {
    const error = new ConnectApiError(422, 'CONTACT_NOT_ALLOWED', '内容包含联系方式');
    expect(connectErrorCode(error)).toBe('CONTACT_NOT_ALLOWED');
    expect(connectErrorMessage(error)).toBe(CONTACT_FORBIDDEN_MESSAGE);
    expect(CONTACT_FORBIDDEN_MESSAGE).toContain('请勿填写联系方式');
  });

  it('未知错误回落到通用提示', () => {
    expect(connectErrorCode(new Error('x'))).toBe('UNKNOWN');
    expect(connectErrorMessage(new Error('x'))).toBe('提交失败，请稍后重试');
  });
});
