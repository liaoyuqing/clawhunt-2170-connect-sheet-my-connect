/**
 * 对接意向弹层与「我的对接」页的纯逻辑：字数校验、状态标签、Tab 过滤、错误映射。
 *
 * 本文件不依赖任何 wx API，因此单元测试可以在 node 环境下直接覆盖全部规则。
 */
import { ConnectApiError } from '../types/connect';
import type { ConnectRequestItem, ConnectState, ConnectStatus, ConnectTabKey, ExpectedWay } from '../types/connect';

/** 对接诉求最少字数。 */
export const INTENT_MIN_LENGTH = 10;

/** 对接诉求最多字数。 */
export const INTENT_MAX_LENGTH = 300;

/** 期望对接方式的三个选项。 */
export const EXPECTED_WAY_OPTIONS: Array<{ label: string; value: ExpectedWay }> = [
  { label: '线上沟通', value: 'online' },
  { label: '线下见面', value: 'offline' },
  { label: '活动中交流', value: 'event' },
];

/** 三条虚构参考话术，点击后直接填入对接诉求输入框。 */
export const REFERENCE_SCRIPTS: string[] = [
  '我们团队正在寻找同赛道的联合活动机会，希望先线上沟通确认合作细节。',
  '希望了解该场地的档期与配套服务，计划安排一次线下实地参观交流。',
  '希望在会员活动中设置联合展台，借助平台的会员渠道共同拓展客户。',
];

/** 平台联系说明文案。 */
export const CONTACT_NOTE = '平台工作人员将在 2 个工作日内联系你，协助双方对接';

/** 重复提交（HTTP 409）提示文案。 */
export const DUPLICATE_MESSAGE = '你已提交过意向';

/** 联系方式不允许（HTTP 422 CONTACT_NOT_ALLOWED）提示文案。 */
export const CONTACT_FORBIDDEN_MESSAGE = '请勿填写联系方式，平台工作人员会通过官方渠道与你联系';

/** 空态描述文案（全部 Tab 无数据）。 */
export const EMPTY_DESCRIPTION = '暂无对接记录';

/** 筛选无结果文案：与「全部」无数据区分，避免把筛选空结果说成没有对接记录。 */
export const EMPTY_FILTERED_DESCRIPTION = '该状态下暂无对接记录';

/** 空态引导按钮文案。 */
export const EMPTY_ACTION_TEXT = '去资源大厅看看';

/** 按 Tab 取空态描述：全部 Tab 用总空态文案，其余 Tab 用筛选无结果文案。 */
export function emptyDescriptionForTab(tab: ConnectTabKey): string {
  return tab === 'all' ? EMPTY_DESCRIPTION : EMPTY_FILTERED_DESCRIPTION;
}

/** 统计对接诉求的字数（按 Unicode 码点计数，一个汉字算一个字）。 */
export function countIntentChars(text: string): number {
  return Array.from(text.trim()).length;
}

/** 对接诉求的校验结果。 */
export interface IntentValidation {
  /** 是否通过校验。 */
  ok: boolean;
  /** 当前字数。 */
  chars: number;
  /** 提示文案，空串表示没有提示。 */
  message: string;
}

/**
 * 校验对接诉求：10-300 字。
 *
 * 少于 10 字、超出 300 字、空内容都不通过。
 */
export function validateIntent(text: string): IntentValidation {
  const chars = countIntentChars(text);
  if (chars === 0) {
    return { ok: false, chars: chars, message: '请填写对接诉求' };
  }
  if (chars < INTENT_MIN_LENGTH) {
    const gap = INTENT_MIN_LENGTH - chars;
    return { ok: false, chars: chars, message: '对接诉求至少 ' + INTENT_MIN_LENGTH + ' 字，还差 ' + gap + ' 字' };
  }
  if (chars > INTENT_MAX_LENGTH) {
    const over = chars - INTENT_MAX_LENGTH;
    return { ok: false, chars: chars, message: '对接诉求最多 ' + INTENT_MAX_LENGTH + ' 字，已超出 ' + over + ' 字' };
  }
  return { ok: true, chars: chars, message: '' };
}

/** 状态标签样式。 */
export interface ConnectStatusMeta {
  /** 中文标签。 */
  label: string;
  /** TDesign tag 主题色。 */
  theme: 'default' | 'primary' | 'warning' | 'danger' | 'success';
  /** TDesign tag 样式变体。 */
  variant: 'dark' | 'light' | 'outline' | 'light-outline';
}

/** 五种对接状态的标签配置。 */
export const CONNECT_STATUS_META: Record<ConnectStatus, ConnectStatusMeta> = {
  submitted: { label: '已提交', theme: 'primary', variant: 'light' },
  following: { label: '员工跟进中', theme: 'warning', variant: 'light' },
  connected: { label: '已促成', theme: 'success', variant: 'light' },
  closed: { label: '未促成', theme: 'default', variant: 'light-outline' },
  withdrawn: { label: '已撤回', theme: 'default', variant: 'outline' },
};

/** 「我的对接」页的 Tab 定义。 */
export interface ConnectTab {
  key: ConnectTabKey;
  label: string;
}

/** 五个状态 Tab：全部、进行中、已促成、未促成、已撤回。 */
export const CONNECT_TABS: ConnectTab[] = [
  { key: 'all', label: '全部' },
  { key: 'ongoing', label: '进行中' },
  { key: 'connected', label: '已促成' },
  { key: 'closed', label: '未促成' },
  { key: 'withdrawn', label: '已撤回' },
];

/** 进行中的状态：已提交、员工跟进中。 */
export const ONGOING_STATUSES: ConnectStatus[] = ['submitted', 'following'];

/** 判断某状态是否落在指定 Tab 下。 */
export function tabMatchesStatus(tab: ConnectTabKey, status: ConnectStatus): boolean {
  if (tab === 'all') {
    return true;
  }
  if (tab === 'ongoing') {
    return ONGOING_STATUSES.indexOf(status) >= 0;
  }
  return status === tab;
}

/** 按 Tab 过滤对接意向列表。 */
export function filterByTab(items: ConnectRequestItem[], tab: ConnectTabKey): ConnectRequestItem[] {
  return items.filter((item) => tabMatchesStatus(tab, item.status));
}

/** 进行中的意向可以撤回。 */
export function canWithdraw(item: ConnectRequestItem): boolean {
  return ONGOING_STATUSES.indexOf(item.status) >= 0;
}

/** 资源详情页的对接按钮文案。 */
export const CONNECT_STATE_BUTTON_TEXT: Record<ConnectState, string> = {
  can_connect: '申请对接',
  requested: '已提交意向',
  own_resource: '我发布的资源',
  need_auth: '完成企业认证',
  closed: '该资源已关闭',
};

/** 详情页按钮文案。 */
export function detailButtonText(state: ConnectState): string {
  return CONNECT_STATE_BUTTON_TEXT[state] || CONNECT_STATE_BUTTON_TEXT.can_connect;
}

/** 取业务错误码。 */
export function connectErrorCode(error: unknown): string {
  if (error instanceof ConnectApiError) {
    return error.code;
  }
  return 'UNKNOWN';
}

/** 把平台错误映射为页面提示文案。 */
export function connectErrorMessage(error: unknown): string {
  if (error instanceof ConnectApiError) {
    if (error.code === 'DUPLICATE_REQUEST') {
      return DUPLICATE_MESSAGE;
    }
    if (error.code === 'CONTACT_NOT_ALLOWED') {
      return CONTACT_FORBIDDEN_MESSAGE;
    }
    if (error.code === 'OWN_RESOURCE') {
      return '这是你所在企业发布的资源，无需提交对接意向';
    }
    if (error.code === 'DAILY_LIMIT') {
      return '今日提交意向次数已达上限，请明天再试';
    }
    if (error.code === 'RESOURCE_NOT_FOUND') {
      return '该资源已下线，暂时无法提交对接意向';
    }
  }
  return '提交失败，请稍后重试';
}

/** 撤回失败（例如状态已变、记录已删除、网络失败）的提示文案。 */
export function withdrawErrorMessage(error: unknown): string {
  if (error instanceof ConnectApiError) {
    if (error.code === 'NOT_WITHDRAWABLE') {
      return '当前状态不可撤回，请下拉刷新后重试';
    }
    if (error.code === 'REQUEST_NOT_FOUND') {
      return '这条意向已不存在，请下拉刷新后重试';
    }
  }
  return '撤回失败，请稍后重试';
}
