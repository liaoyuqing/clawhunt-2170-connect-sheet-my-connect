/**
 * 「我的对接」页控制器（pkg-resource/my-connect/index）。
 *
 * 负责：Tab 切换、按 Tab 拉取列表、上拉加载更多、下拉刷新、撤回（带二次确认）。
 * 二次确认由页面用 t-dialog 承接：requestWithdraw() 只打开确认态，
 * 只有用户确认之后 confirmWithdraw() 才会调用撤回接口。
 */
import { connectTransport } from '../services/connect';
import type { ConnectTransport } from '../services/connect';
import type { ConnectRequestItem, ConnectStatus, ConnectTabKey } from '../types/connect';
import { canWithdraw, CONNECT_STATUS_META, CONNECT_TABS, emptyDescriptionForTab, ONGOING_STATUSES, withdrawErrorMessage } from '../utils/connect-view';

/** 列表项视图数据。 */
export interface ConnectListItemView {
  id: string;
  resourceId: string;
  resourceTitle: string;
  enterpriseShortName: string;
  status: string;
  statusLabel: string;
  statusTheme: string;
  statusVariant: string;
  submittedAt: string;
  submittedAtText: string;
  staffNote: string;
  withdrawable: boolean;
}

/** 页面视图数据。 */
export interface MyConnectViewData {
  loading: boolean;
  refreshing: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  currentTab: ConnectTabKey;
  tabs: typeof CONNECT_TABS;
  items: ConnectListItemView[];
  empty: boolean;
  /** 空态描述：全部 Tab 与筛选无结果用不同文案。 */
  emptyDescription: string;
  /** 二次确认弹窗：待撤回的意向。 */
  withdrawVisible: boolean;
  withdrawTargetId: string;
  withdrawTargetTitle: string;
  /** 撤回失败提示，空串表示没有错误。 */
  withdrawError: string;
}

/** 控制器选项。 */
export interface MyConnectControllerOptions {
  transport?: ConnectTransport;
  apply?: (data: MyConnectViewData) => void;
}

/** 初始视图数据。 */
export function emptyMyConnectViewData(): MyConnectViewData {
  return {
    loading: true,
    refreshing: false,
    loadingMore: false,
    hasMore: false,
    currentTab: 'all',
    tabs: CONNECT_TABS,
    items: [],
    empty: false,
    emptyDescription: emptyDescriptionForTab('all'),
    withdrawVisible: false,
    withdrawTargetId: '',
    withdrawTargetTitle: '',
    withdrawError: '',
  };
}

/** 把提交时间格式化为「YYYY-MM-DD HH:mm」。 */
export function formatSubmittedAt(value: string): string {
  const matched = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!matched) {
    return value;
  }
  return matched[1] + '-' + matched[2] + '-' + matched[3] + ' ' + matched[4] + ':' + matched[5];
}

/** 把意向记录转换为列表项视图数据。 */
export function toListItemView(item: ConnectRequestItem): ConnectListItemView {
  const meta = CONNECT_STATUS_META[item.status];
  return {
    id: item.id,
    resourceId: item.resourceId,
    resourceTitle: item.resourceTitle,
    enterpriseShortName: item.enterpriseShortName,
    status: item.status,
    statusLabel: meta.label,
    statusTheme: meta.theme,
    statusVariant: meta.variant,
    submittedAt: item.submittedAt,
    submittedAtText: formatSubmittedAt(item.submittedAt),
    staffNote: item.staffNote,
    withdrawable: canWithdraw(item),
  };
}

export class MyConnectController {
  private readonly transport: ConnectTransport;

  private readonly applyCallback: (data: MyConnectViewData) => void;

  /** 当前视图数据。 */
  data: MyConnectViewData = emptyMyConnectViewData();

  /** 当前页码，从 1 开始。 */
  page = 1;

  /** 每页条数。 */
  pageSize = 10;

  /** 刷新次数，单元测试用它确认下拉刷新真的重新拉了数据。 */
  refreshCount = 0;

  /** 最近一次确认撤回是否成功；页面据此决定 toast 文案。 */
  lastWithdrawOk = false;

  constructor(options: MyConnectControllerOptions = {}) {
    this.transport = options.transport || connectTransport;
    this.applyCallback = options.apply || (() => undefined);
  }

  /** 首次加载。 */
  async load(): Promise<MyConnectViewData> {
    this.data = { ...this.data, loading: true };
    this.applyCallback(this.data);
    return this.fetchPage(1, false);
  }

  /** 切换 Tab：重新从第一页拉取。 */
  async switchTab(tab: ConnectTabKey): Promise<MyConnectViewData> {
    if (this.data.currentTab === tab) {
      return this.data;
    }
    this.data = { ...this.data, currentTab: tab };
    this.applyCallback(this.data);
    return this.fetchPage(1, false);
  }

  /** 下拉刷新：回到第一页并重新拉取。 */
  async refresh(): Promise<MyConnectViewData> {
    this.refreshCount += 1;
    this.data = { ...this.data, refreshing: true };
    this.applyCallback(this.data);
    const result = await this.fetchPage(1, false);
    this.data = { ...this.data, refreshing: false };
    this.applyCallback(this.data);
    return result;
  }

  /** 上拉加载更多。 */
  async loadMore(): Promise<MyConnectViewData> {
    if (!this.data.hasMore || this.data.loadingMore || this.data.loading) {
      return this.data;
    }
    this.data = { ...this.data, loadingMore: true };
    this.applyCallback(this.data);
    return this.fetchPage(this.page + 1, true);
  }

  /** 拉取某一页并合并到列表。 */
  private async fetchPage(page: number, append: boolean): Promise<MyConnectViewData> {
    try {
      const result = await this.transport.fetchConnectRequests(this.data.currentTab, page, this.pageSize);
      const views = result.items.map(toListItemView);
      const items = append ? this.data.items.concat(views) : views;
      this.page = page;
      this.data = {
        ...this.data,
        loading: false,
        refreshing: false,
        loadingMore: false,
        hasMore: result.hasMore,
        items: items,
        empty: items.length === 0,
        emptyDescription: emptyDescriptionForTab(this.data.currentTab),
      };
    } catch (error) {
      this.data = { ...this.data, loading: false, refreshing: false, loadingMore: false };
    }
    this.applyCallback(this.data);
    return this.data;
  }

  /** 点击撤回：先打开二次确认弹窗，不直接调用接口。 */
  requestWithdraw(id: string): MyConnectViewData {
    const target = this.data.items.filter((item) => item.id === id)[0];
    if (!target || !target.withdrawable) {
      return this.data;
    }
    this.data = {
      ...this.data,
      withdrawVisible: true,
      withdrawTargetId: id,
      withdrawTargetTitle: target.resourceTitle,
      withdrawError: '',
    };
    this.applyCallback(this.data);
    return this.data;
  }

  /** 关闭二次确认弹窗，不做任何接口调用。 */
  cancelWithdraw(): MyConnectViewData {
    this.data = { ...this.data, withdrawVisible: false, withdrawTargetId: '', withdrawTargetTitle: '', withdrawError: '' };
    this.applyCallback(this.data);
    return this.data;
  }

  /**
   * 确认撤回：调用撤回接口并把列表项状态改为已撤回。
   *
   * 只有二次确认之后才会走到这里。
   */
  async confirmWithdraw(): Promise<MyConnectViewData> {
    const id = this.data.withdrawTargetId;
    if (!id) {
      return this.cancelWithdraw();
    }
    let status: ConnectStatus;
    try {
      status = await this.transport.withdrawConnectRequest(id);
    } catch (error) {
      // 撤回失败时必须保留原状态与撤回入口：把列表项改成本地「已撤回」等于失败也报成功。
      const message = withdrawErrorMessage(error);
      this.lastWithdrawOk = false;
      this.data = {
        ...this.data,
        withdrawVisible: false,
        withdrawTargetId: '',
        withdrawTargetTitle: '',
        withdrawError: message,
      };
      this.applyCallback(this.data);
      return this.data;
    }
    this.lastWithdrawOk = true;
    const meta = CONNECT_STATUS_META[status];
    const items = this.data.items.map((item) =>
      item.id === id
        ? {
            ...item,
            status: status,
            statusLabel: meta.label,
            statusTheme: meta.theme,
            statusVariant: meta.variant,
            withdrawable: ONGOING_STATUSES.indexOf(status) >= 0,
          }
        : item,
    );
    this.data = {
      ...this.data,
      items: items,
      withdrawVisible: false,
      withdrawTargetId: '',
      withdrawTargetTitle: '',
      withdrawError: '',
    };
    this.applyCallback(this.data);
    return this.data;
  }
}
