/**
 * 路由表：资源大厅、资源详情页、我的对接分包页。
 *
 * 集中在同一个模块里，页面、单元测试与交付正文引用同一份字符串，
 * 避免各处手写路径出错。
 */
export const ROUTES = {
  /** 资源大厅（空态「去资源大厅看看」的落点）。 */
  resourceHall: '/pages/resource-hall/index',
  /** 资源详情页（对接按钮所在页）。 */
  resourceDetail: '/pages/resource-detail/index',
  /** 我的对接分包页。 */
  myConnect: '/pkg-resource/my-connect/index',
} as const;

/** 资源详情页路由，带上资源 id。 */
export function resourceDetailRoute(resourceId: string): string {
  return ROUTES.resourceDetail + '?id=' + encodeURIComponent(resourceId);
}
