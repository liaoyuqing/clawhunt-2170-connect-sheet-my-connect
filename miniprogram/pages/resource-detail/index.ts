/**
 * 资源详情页（pages/resource-detail/index）。
 *
 * 承载对接入口：点击按钮打开 components/connect-sheet 弹层；
 * 弹层提交成功后会触发 submitted 事件，页面把按钮文案切换为「已提交意向」（AC2）。
 */
import { ResourceDetailController, emptyResourceDetailView } from '../../controller/resource-detail-controller';
import type { ResourceDetailView } from '../../controller/resource-detail-controller';
import { REFERENCE_SCRIPTS } from '../../utils/connect-view';
import { ROUTES } from '../../utils/routes';

/** 页面实例上挂的控制器。 */
interface ResourceDetailHost {
  controller: ResourceDetailController;
}

/** 默认演示资源：未提交过意向，可走完整提交流程。 */
const DEFAULT_RESOURCE_ID = 'res-demo-0101';

Page({
  data: {
    ...emptyResourceDetailView(),
    /** 演示入口参数：预填第一条参考话术。 */
    prefillIntent: '',
  },

  onLoad(query: Record<string, string | undefined>) {
    const resourceId = (query && query.id) || DEFAULT_RESOURCE_ID;
    const prefillIntent = query && query.intent === 'demo' ? REFERENCE_SCRIPTS[0] : '';
    const openSheetOnLoad = Boolean(query && query.sheet === '1');
    this.setData({ prefillIntent: prefillIntent });
    const host = this as unknown as ResourceDetailHost;
    host.controller = new ResourceDetailController({
      apply: (view: ResourceDetailView) => {
        this.setData({
          resourceId: view.resourceId,
          title: view.title,
          enterpriseShortName: view.enterpriseShortName,
          summary: view.summary,
          connectState: view.connectState,
          buttonText: view.buttonText,
          sheetVisible: view.sheetVisible,
          submitted: view.submitted,
        });
      },
    });
    void host.controller.load(resourceId).then(() => {
      if (openSheetOnLoad) {
        host.controller.openSheet();
      }
    });
  },

  /** 点击对接按钮：未提交时打开弹层，已提交时给出提示。 */
  onConnectTap() {
    if (this.data.submitted || this.data.connectState === 'requested') {
      wx.showToast({ title: '你已提交过意向', icon: 'none' });
      return;
    }
    const host = this as unknown as ResourceDetailHost;
    host.controller.openSheet();
  },

  /** 弹层关闭事件。 */
  onSheetVisibleChange(event: WechatMiniprogram.CustomEvent<{ visible?: boolean }>) {
    const detail = event.detail;
    if (detail && detail.visible === false) {
      const host = this as unknown as ResourceDetailHost;
      host.controller.closeSheet();
    }
  },

  /** 弹层提交成功：按钮切换为「已提交意向」（AC2 关键路径）。 */
  onSheetSubmitted(event: WechatMiniprogram.CustomEvent<{ resourceId: string; requestId: string }>) {
    const detail = event.detail;
    const host = this as unknown as ResourceDetailHost;
    host.controller.onSubmitted(detail);
    wx.showToast({ title: '已提交意向', icon: 'none' });
  },

  /** 成功态里的「查看我的对接」。 */
  onViewMyConnect() {
    wx.navigateTo({ url: ROUTES.myConnect });
  },
});
