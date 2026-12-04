/**
 * 对接意向相关的接口传输层。
 *
 * 真实后端尚未在本单可用，接口路径按后端工单的契约固定下来，
 * 传输实现默认走本地 mock（MockConnectTransport）。
 * 接入真实后端时只需替换传输实现，接口路径与响应结构保持不变。
 *
 * 接口契约：
 *   POST /api/mini/resources/{id}/connect-requests  提交对接意向
 *   GET  /api/mini/me/connect-requests             我的对接列表
 *   POST /api/mini/me/connect-requests/{id}/withdraw 撤回对接意向
 */
import {
  effectiveConnectStatus,
  isResourceSubmitted,
  markResourceSubmitted,
  mockConnectItems,
  mockResource,
  overrideConnectStatus,
} from '../mock/connect-data';
import { connectScenarioStore } from '../store/connect-scenario';
import { ConnectApiError } from '../types/connect';
import type {
  ConnectIntentPayload,
  ConnectRequestCreated,
  ConnectRequestPage,
  ConnectStatus,
  ConnectTabKey,
} from '../types/connect';
import { filterByTab } from '../utils/connect-view';

/** 平台接口路径。 */
export const CONNECT_ENDPOINTS = {
  /** 提交对接意向。 */
  submit: '/api/mini/resources/{resourceId}/connect-requests',
  /** 我的对接列表。 */
  list: '/api/mini/me/connect-requests',
  /** 撤回对接意向。 */
  withdraw: '/api/mini/me/connect-requests/{id}/withdraw',
} as const;

/** 生成提交对接意向的完整路径。 */
export function submitPath(resourceId: string): string {
  return CONNECT_ENDPOINTS.submit.replace('{resourceId}', resourceId);
}

/** 生成撤回对接意向的完整路径。 */
export function withdrawPath(id: string): string {
  return CONNECT_ENDPOINTS.withdraw.replace('{id}', id);
}

/** 资源详情（弹层与详情页展示用）。 */
export interface ResourceSummary {
  resourceId: string;
  title: string;
  enterpriseShortName: string;
  summary: string;
}

/** 传输层接口：mock 实现与真实实现共用。 */
export interface ConnectTransport {
  /** GET 资源详情（用于弹层展示资源标题与对方企业简称）。 */
  fetchResource(resourceId: string): Promise<ResourceSummary | null>;
  /** POST 提交对接意向。 */
  submitConnectRequest(resourceId: string, payload: ConnectIntentPayload): Promise<ConnectRequestCreated>;
  /** GET 我的对接列表。 */
  fetchConnectRequests(tab: ConnectTabKey, page: number, pageSize: number): Promise<ConnectRequestPage>;
  /** POST 撤回对接意向。 */
  withdrawConnectRequest(id: string): Promise<ConnectStatus>;
}

/** mock 传输层：数据来自 miniprogram/mock/connect-data.ts。 */
export class MockConnectTransport implements ConnectTransport {
  /** 记录每次调用的路径，便于单元测试断言请求路径。 */
  readonly calls: string[] = [];

  async fetchResource(resourceId: string): Promise<ResourceSummary | null> {
    this.calls.push('/api/mini/resources/' + resourceId);
    await delay(60);
    const resource = mockResource(resourceId);
    if (!resource) {
      return null;
    }
    return {
      resourceId: resource.resourceId,
      title: resource.title,
      enterpriseShortName: resource.enterpriseShortName,
      summary: resource.summary,
    };
  }

  async submitConnectRequest(resourceId: string, payload: ConnectIntentPayload): Promise<ConnectRequestCreated> {
    this.calls.push(submitPath(resourceId));
    await delay(120);
    if (!mockResource(resourceId)) {
      throw new ConnectApiError(404, 'RESOURCE_NOT_FOUND', '资源不存在');
    }
    if (isResourceSubmitted(resourceId)) {
      throw new ConnectApiError(409, 'DUPLICATE_REQUEST', '已提交过意向');
    }
    if (containsContactInfo(payload.intent)) {
      throw new ConnectApiError(422, 'CONTACT_NOT_ALLOWED', '内容包含联系方式');
    }
    markResourceSubmitted(resourceId);
    return { id: 'req-demo-30' + (100 + Math.floor(Math.random() * 800)), resourceId: resourceId, status: 'submitted' };
  }

  async fetchConnectRequests(tab: ConnectTabKey, page: number, pageSize: number): Promise<ConnectRequestPage> {
    this.calls.push(CONNECT_ENDPOINTS.list + '?status=' + tab + '&page=' + page);
    await delay(80);
    const all = mockConnectItems();
    const filtered = filterByTab(all, tab);
    const start = (page - 1) * pageSize;
    const pageItems = connectScenarioStore.getScenario() === 'empty' ? [] : filtered.slice(start, start + pageSize);
    return {
      items: pageItems,
      page: page,
      pageSize: pageSize,
      hasMore: start + pageSize < filtered.length,
      total: filtered.length,
    };
  }

  async withdrawConnectRequest(id: string): Promise<ConnectStatus> {
    this.calls.push(withdrawPath(id));
    await delay(100);
    const item = mockConnectItems().filter((entry) => entry.id === id)[0];
    if (!item) {
      throw new ConnectApiError(404, 'REQUEST_NOT_FOUND', '意向记录不存在');
    }
    const current = effectiveConnectStatus(id, item.status);
    if (current !== 'submitted' && current !== 'following') {
      throw new ConnectApiError(409, 'NOT_WITHDRAWABLE', '当前状态不可撤回');
    }
    overrideConnectStatus(id, 'withdrawn');
    return 'withdrawn';
  }
}

/** 内容里出现联系方式关键字时，平台返回 422 CONTACT_NOT_ALLOWED。 */
export function containsContactInfo(intent: string): boolean {
  const keywords = ['电话', '手机', '微信', '加v', '@', 'QQ', '邮箱'];
  return keywords.some((word) => intent.indexOf(word) >= 0);
}

/** 页面当前使用的传输层；替换这一行即可对接真实后端。 */
export const connectTransport: ConnectTransport = new MockConnectTransport();

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
