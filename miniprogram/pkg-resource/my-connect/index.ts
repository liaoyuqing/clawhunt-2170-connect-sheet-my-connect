/**
 * 「我的对接」分包页（pkg-resource/my-connect/index）。
 *
 * 五个状态 Tab：全部、进行中、已促成、未促成、已撤回。
 * 列表项展示资源标题、对方企业简称、状态标签、提交时间与员工进展说明；
 * 进行中的意向可撤回，撤回前必须经过 t-dialog 二次确认；
 * 支持上拉加载（onReachBottom）与下拉刷新（onPullDownRefresh）；
 * 无数据时展示 t-empty 空态并引导「去资源大厅看看」。
 */
import { MyConnectController, emptyMyConnectViewData } from '../../controller/my-connect-controller';
import type { MyConnectViewData } from '../../controller/my-connect-controller';
import { connectScenarioStore, normalizeConnectScenario } from '../../store/connect-scenario';
import type { ConnectTabKey } from '../../types/connect';
import { EMPTY_ACTION_TEXT } from '../../utils/connect-view';
import { ROUTES, resourceDetailRoute } from '../../utils/routes';

/** 页面实例上挂的控制器。 */
interface MyConnectHost {
  controller: MyConnectController;
}

/** 页面初始数据。 */
const INITIAL_DATA = {
  ...emptyMyConnectViewData(),
  emptyActionText: EMPTY_ACTION_TEXT,
};

Page({
  data: INITIAL_DATA,

  onLoad(query: Record<string, string | undefined>) {
    connectScenarioStore.setScenario(normalizeConnectScenario(query && query.scenario));
    const host = this as unknown as MyConnectHost;
    host.controller = new MyConnectController({
      apply: (data: MyConnectViewData) => {
        this.setData(data);
      },
    });
  },

  /** 每次进入都按当前 Tab 重新拉取第一页：提交或撤回之后回到本页能看到最新状态。 */
  onShow() {
    const host = this as unknown as MyConnectHost;
    void host.controller.load();
  },

  /** 切换状态 Tab。 */
  onTabTap(event: WechatMiniprogram.BaseEvent) {
    const tab = event.currentTarget.dataset.key as ConnectTabKey;
    const host = this as unknown as MyConnectHost;
    void host.controller.switchTab(tab);
  },

  /** 点击列表项进入资源详情。 */
  onItemTap(event: WechatMiniprogram.BaseEvent) {
    const resourceId = event.currentTarget.dataset.resource as string;
    if (!resourceId) {
      return;
    }
    wx.navigateTo({ url: resourceDetailRoute(resourceId) });
  },

  /** 点击撤回：只打开二次确认弹窗，不调用接口。 */
  onWithdrawTap(event: WechatMiniprogram.BaseEvent) {
    const id = event.currentTarget.dataset.id as string;
    const host = this as unknown as MyConnectHost;
    host.controller.requestWithdraw(id);
  },

  /** 二次确认弹窗：确认撤回。成功才提示已撤回，失败提示失败原因并保留原状态。 */
  onConfirmWithdraw() {
    const host = this as unknown as MyConnectHost;
    void host.controller.confirmWithdraw().then((data: MyConnectViewData) => {
      if (host.controller.lastWithdrawOk) {
        wx.showToast({ title: '已撤回', icon: 'none' });
        return;
      }
      wx.showToast({ title: data.withdrawError || '撤回失败，请稍后重试', icon: 'none' });
    });
  },

  /** 二次确认弹窗：取消。 */
  onCancelWithdraw() {
    const host = this as unknown as MyConnectHost;
    host.controller.cancelWithdraw();
  },

  /** 空态引导：去资源大厅。 */
  onGoHall() {
    wx.navigateTo({ url: ROUTES.resourceHall });
  },

  /** 上拉加载更多。 */
  onReachBottom() {
    const host = this as unknown as MyConnectHost;
    void host.controller.loadMore();
  },

  /** 下拉刷新。 */
  onPullDownRefresh() {
    const host = this as unknown as MyConnectHost;
    void host.controller.refresh().then(() => {
      wx.stopPullDownRefresh();
    });
  },
});
