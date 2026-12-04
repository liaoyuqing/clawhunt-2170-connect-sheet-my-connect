/**
 * 演示场景 store。
 *
 * 页面通过公开入口参数选择 mock 场景：
 *   pkg-resource/my-connect/index?scenario=empty   空态（列表无数据）
 *   pages/resource-detail/index?id=res-demo-0101     指定资源
 *
 * 场景只切换 mock 数据，不绕过任何校验与渲染路径。
 */

/** 演示场景。 */
export type ConnectScenario = 'default' | 'empty';

/** 场景名白名单：非法值回落到 default。 */
export function normalizeConnectScenario(value: string | undefined): ConnectScenario {
  if (value === 'empty') {
    return 'empty';
  }
  return 'default';
}

/** 场景 store。 */
export class ConnectScenarioStore {
  private scenario: ConnectScenario = 'default';

  /** 当前场景。 */
  getScenario(): ConnectScenario {
    return this.scenario;
  }

  /** 设置场景。 */
  setScenario(scenario: ConnectScenario): void {
    this.scenario = scenario;
  }
}

/** 全局场景 store 实例。 */
export const connectScenarioStore = new ConnectScenarioStore();
