/**
 * 数据契约：对接意向弹层（components/connect-sheet）与「我的对接」页（pkg-resource/my-connect）。
 *
 * 字段与后端工单保持一致：提交对接意向 POST /api/mini/resources/{id}/connect-requests，
 * 我的对接列表 GET /api/mini/me/connect-requests，撤回 POST /api/mini/me/connect-requests/{id}/withdraw。
 * 本单用 mock 传输层先行，接口路径集中在 services/connect.ts。
 *
 * 所有示例数据均为虚构，不含任何真实企业、人员或联系方式。
 */

/** 对接状态。 */
export type ConnectStatus = 'submitted' | 'following' | 'connected' | 'closed' | 'withdrawn';

/** 「我的对接」页的状态 Tab。 */
export type ConnectTabKey = 'all' | 'ongoing' | 'connected' | 'closed' | 'withdrawn';

/** 期望对接方式。 */
export type ExpectedWay = 'online' | 'offline' | 'event';

/** 资源详情页的对接按钮状态。 */
export type ConnectState = 'can_connect' | 'requested' | 'own_resource' | 'need_auth' | 'closed';

/** 一条对接意向记录。 */
export interface ConnectRequestItem {
  /** 意向记录 id。 */
  id: string;
  /** 资源 id。 */
  resourceId: string;
  /** 资源标题。 */
  resourceTitle: string;
  /** 对方企业简称。 */
  enterpriseShortName: string;
  /** 当前状态。 */
  status: ConnectStatus;
  /** 提交时间（ISO 字符串）。 */
  submittedAt: string;
  /** 员工进展说明（对外可见部分）。 */
  staffNote: string;
}

/** 提交对接意向的请求体。 */
export interface ConnectIntentPayload {
  /** 对接诉求，10-300 字。 */
  intent: string;
  /** 期望对接方式。 */
  expectedWay: ExpectedWay;
}

/** 提交成功后的返回。 */
export interface ConnectRequestCreated {
  id: string;
  resourceId: string;
  status: ConnectStatus;
}

/** 列表分页返回。 */
export interface ConnectRequestPage {
  items: ConnectRequestItem[];
  page: number;
  pageSize: number;
  hasMore: boolean;
  total: number;
}

/** 平台返回的业务错误（HTTP 状态码 + 业务码）。 */
export class ConnectApiError extends Error {
  /** HTTP 状态码，例如 409、422。 */
  readonly status: number;
  /** 业务码，例如 DUPLICATE_REQUEST、CONTACT_NOT_ALLOWED。 */
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ConnectApiError';
    this.status = status;
    this.code = code;
  }
}