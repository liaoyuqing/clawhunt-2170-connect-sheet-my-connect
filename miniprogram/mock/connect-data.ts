/**
 * Mock 数据：资源详情、对接意向列表。
 *
 * 全部为虚构演示数据，不含任何真实企业名称、人员姓名或联系方式。
 *
 * 模块同时保存可变的 mock 状态：
 *  - submittedResources：已经提交过意向的资源（再次提交返回 409）；
 *  - statusOverrides：对接意向的状态覆盖表（撤回后状态变为已撤回）。
 */
import type { ConnectRequestItem, ConnectStatus } from '../types/connect';

/** 资源详情页的演示资源。 */
export interface MockResource {
  resourceId: string;
  title: string;
  enterpriseShortName: string;
  summary: string;
}

/** 演示资源列表（虚构）。 */
export const MOCK_RESOURCES: MockResource[] = [
  {
    resourceId: 'res-demo-0101',
    title: '智能制造联合展示厅（示例）',
    enterpriseShortName: '示例智造',
    summary: '面向会员企业开放的联合展示与路演场地，含路演厅与样机试制区。',
  },
  {
    resourceId: 'res-demo-0102',
    title: '城市马拉松公益名额（示例）',
    enterpriseShortName: '示例运动',
    summary: '面向会员企业的品牌活动名额，可用于品牌露出与客户答谢。',
  },
  {
    resourceId: 'res-demo-0103',
    title: '行业供需对接会席位（示例）',
    enterpriseShortName: '示例会展',
    summary: '年度行业对接会的展示席位，含展位与洽谈时段。',
  },
];

/** 默认已经提交过意向的资源（演示「重复提交」提示）。 */
export const PRE_SUBMITTED_RESOURCE_IDS: string[] = ['res-demo-0102'];

/** 按资源 id 查找演示资源。 */
export function mockResource(resourceId: string): MockResource | undefined {
  return MOCK_RESOURCES.filter((item) => item.resourceId === resourceId)[0];
}

/** 初始对接意向列表（虚构，覆盖五种状态）。 */
const BASE_ITEMS: ConnectRequestItem[] = [
  {
    id: 'req-demo-2001',
    resourceId: 'res-demo-0101',
    resourceTitle: '智能制造联合展示厅（示例）',
    enterpriseShortName: '示例智造',
    status: 'following',
    submittedAt: '2026-11-28T09:20:00+08:00',
    staffNote: '示例进展：平台工作人员已与对方初步沟通，约本周内安排线上会议。',
  },
  {
    id: 'req-demo-2002',
    resourceId: 'res-demo-0102',
    resourceTitle: '城市马拉松公益名额（示例）',
    enterpriseShortName: '示例运动',
    status: 'submitted',
    submittedAt: '2026-11-30T15:05:00+08:00',
    staffNote: '示例进展：意向已受理，等待平台工作人员分配对接专员。',
  },
  {
    id: 'req-demo-2003',
    resourceId: 'res-demo-0103',
    resourceTitle: '行业供需对接会席位（示例）',
    enterpriseShortName: '示例会展',
    status: 'connected',
    submittedAt: '2026-11-12T10:00:00+08:00',
    staffNote: '示例进展：双方已完成签约，会展资源已投入使用。',
  },
  {
    id: 'req-demo-2004',
    resourceId: 'res-demo-0104',
    resourceTitle: '社区公益课程合作（示例）',
    enterpriseShortName: '示例公益',
    status: 'closed',
    submittedAt: '2026-10-20T14:30:00+08:00',
    staffNote: '示例进展：本期资源名额已满，本轮未能促成，可关注后续批次。',
  },
  {
    id: 'req-demo-2005',
    resourceId: 'res-demo-0105',
    resourceTitle: '产业园闲置厂房（示例）',
    enterpriseShortName: '示例园区',
    status: 'withdrawn',
    submittedAt: '2026-10-08T11:10:00+08:00',
    staffNote: '示例进展：会员已主动撤回该意向。',
  },
];

/** 状态覆盖表：意向 id -> 状态。 */
const statusOverrides = new Map<string, ConnectStatus>();

/** 已经提交过意向的资源 id 集合。 */
const submittedResources = new Set<string>(PRE_SUBMITTED_RESOURCE_IDS);

/** 全部演示意向（应用状态覆盖）。 */
export function mockConnectItems(): ConnectRequestItem[] {
  return BASE_ITEMS.map((item) => ({
    ...item,
    status: statusOverrides.get(item.id) || item.status,
  }));
}

/** 清空所有 mock 状态（单元测试与模拟器复位使用）。 */
export function resetConnectMocks(): void {
  statusOverrides.clear();
  submittedResources.clear();
  PRE_SUBMITTED_RESOURCE_IDS.forEach((id) => {
    submittedResources.add(id);
  });
}

/** 覆盖某条意向的状态。 */
export function overrideConnectStatus(id: string, status: ConnectStatus): void {
  statusOverrides.set(id, status);
}

/** 读取某条意向的当前状态。 */
export function effectiveConnectStatus(id: string, fallback: ConnectStatus): ConnectStatus {
  return statusOverrides.get(id) || fallback;
}

/** 标记某资源已提交过意向（再次提交返回 409）。 */
export function markResourceSubmitted(resourceId: string): void {
  submittedResources.add(resourceId);
}

/** 某资源是否已提交过意向。 */
export function isResourceSubmitted(resourceId: string): boolean {
  return submittedResources.has(resourceId);
}
