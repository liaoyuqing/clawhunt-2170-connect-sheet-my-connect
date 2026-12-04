/**
 * 资源大厅（pages/resource-hall/index）。
 *
 * 提供进入资源详情（对接入口）与「我的对接」分包页的入口，
 * 让「去资源大厅看看」的空态引导有真实落点。
 */
import { MOCK_RESOURCES } from '../../mock/connect-data';
import type { MockResource } from '../../mock/connect-data';
import { ROUTES, resourceDetailRoute } from '../../utils/routes';

Page({
  data: {
    resources: MOCK_RESOURCES as MockResource[],
    myConnectRoute: ROUTES.myConnect,
  },

  /** 点击资源进入详情页（对接入口在详情页底部）。 */
  onResourceTap(event: WechatMiniprogram.BaseEvent) {
    const resourceId = event.currentTarget.dataset.id as string;
    if (!resourceId) {
      return;
    }
    wx.navigateTo({ url: resourceDetailRoute(resourceId) });
  },

  /** 进入「我的对接」。 */
  onMyConnectTap() {
    wx.navigateTo({ url: ROUTES.myConnect });
  },
});
