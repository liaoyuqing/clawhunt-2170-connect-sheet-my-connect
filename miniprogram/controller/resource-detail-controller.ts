/**
 * 资源详情页控制器（pages/resource-detail/index）。
 *
 * 负责：拉取资源详情、打开/关闭对接意向弹层，
 * 并在弹层提交成功后把对接按钮切换为「已提交意向」（AC2）。
 */
import { isResourceSubmitted } from '../mock/connect-data';
import { connectTransport } from '../services/connect';
import type { ConnectTransport } from '../services/connect';
import type { ConnectState } from '../types/connect';
import { detailButtonText } from '../utils/connect-view';

/** 详情页视图数据。 */
export interface ResourceDetailView {
  resourceId: string;
  title: string;
  enterpriseShortName: string;
  summary: string;
  /** 对接按钮状态。 */
  connectState: ConnectState;
  /** 对接按钮文案。 */
  buttonText: string;
  /** 弹层是否展开。 */
  sheetVisible: boolean;
  /** 本次会话是否提交成功。 */
  submitted: boolean;
}

/** 控制器选项。 */
export interface ResourceDetailControllerOptions {
  transport?: ConnectTransport;
  apply?: (view: ResourceDetailView) => void;
}

/** 初始视图数据。 */
export function emptyResourceDetailView(): ResourceDetailView {
  return {
    resourceId: '',
    title: '',
    enterpriseShortName: '',
    summary: '',
    connectState: 'can_connect',
    buttonText: detailButtonText('can_connect'),
    sheetVisible: false,
    submitted: false,
  };
}

export class ResourceDetailController {
  private readonly transport: ConnectTransport;

  private readonly applyCallback: (view: ResourceDetailView) => void;

  /** 当前视图数据。 */
  view: ResourceDetailView = emptyResourceDetailView();

  constructor(options: ResourceDetailControllerOptions = {}) {
    this.transport = options.transport || connectTransport;
    this.applyCallback = options.apply || (() => undefined);
  }

  /** 拉取资源详情，并根据是否已提交过意向决定按钮初始文案。 */
  async load(resourceId: string): Promise<ResourceDetailView> {
    const resource = await this.transport.fetchResource(resourceId);
    const connectState: ConnectState = isResourceSubmitted(resourceId) ? 'requested' : 'can_connect';
    this.view = {
      ...this.view,
      resourceId: resourceId,
      title: resource ? resource.title : '资源不存在或已下线',
      enterpriseShortName: resource ? resource.enterpriseShortName : '',
      summary: resource ? resource.summary : '该资源可能已被删除，可回到资源大厅看看其他资源。',
      connectState: connectState,
      buttonText: detailButtonText(connectState),
    };
    this.applyCallback(this.view);
    return this.view;
  }

  /** 打开对接意向弹层。 */
  openSheet(): ResourceDetailView {
    this.view = { ...this.view, sheetVisible: true };
    this.applyCallback(this.view);
    return this.view;
  }

  /** 关闭对接意向弹层。 */
  closeSheet(): ResourceDetailView {
    this.view = { ...this.view, sheetVisible: false };
    this.applyCallback(this.view);
    return this.view;
  }

  /**
   * 弹层提交成功回调：按钮切换为「已提交意向」。
   *
   * 这是 AC2 的关键路径，单元测试直接调用它断言按钮文案变化。
   */
  onSubmitted(detail: { resourceId: string; requestId: string }): ResourceDetailView {
    this.view = {
      ...this.view,
      resourceId: detail.resourceId || this.view.resourceId,
      connectState: 'requested',
      buttonText: detailButtonText('requested'),
      submitted: true,
      // 弹层保持展开，由用户看完成功态后自行关闭；按钮文案已经切换为「已提交意向」。
      sheetVisible: true,
    };
    this.applyCallback(this.view);
    return this.view;
  }
}
