/**
 * 对接意向半屏弹层（components/connect-sheet）。
 *
 * 对外契约：
 *   - visible: Boolean，是否展示弹层；
 *   - resourceId: String，资源 id，提交时拼进 POST /api/mini/resources/{id}/connect-requests；
 *   - resourceTitle: String，资源标题；
 *   - enterpriseShortName: String，对方企业简称；
 *   - 事件 bind:visible-change，detail = { visible }，关闭弹层；
 *   - 事件 bind:submitted，detail = { resourceId, requestId }，提交成功后通知详情页把按钮切换为「已提交意向」；
 *   - 事件 bind:view-my-connect，提交成功后在成功态点击「查看我的对接」。
 *
 * 弹层内部使用 ConnectSheetController，所有校验与错误映射都可被单元测试覆盖。
 */
import { ConnectSheetController } from '../../controller/connect-sheet-controller';
import type { ConnectSheetView } from '../../controller/connect-sheet-controller';
import type { ExpectedWay } from '../../types/connect';
import { CONTACT_NOTE, EXPECTED_WAY_OPTIONS, REFERENCE_SCRIPTS } from '../../utils/connect-view';

/** 组件实例上挂的控制器。 */
interface ConnectSheetHost {
  controller: ConnectSheetController;
}

Component({
  options: {
    multipleSlots: false,
    styleIsolation: 'apply-shared',
  },

  properties: {
    /** 是否展示弹层。 */
    visible: {
      type: Boolean,
      value: false,
    },
    /** 资源 id。 */
    resourceId: {
      type: String,
      value: '',
    },
    /** 资源标题。 */
    resourceTitle: {
      type: String,
      value: '',
    },
    /** 对方企业简称。 */
    enterpriseShortName: {
      type: String,
      value: '',
    },
    /** 预填的对接诉求（演示入口参数用，仍走 setIntent 的同一校验路径）。 */
    prefillIntent: {
      type: String,
      value: '',
    },
  },

  data: {
    intent: '',
    intentChars: 0,
    intentError: '',
    expectedWay: 'online' as ExpectedWay,
    submitting: false,
    success: false,
    errorMessage: '',
    errorCode: '',
    contactNote: CONTACT_NOTE,
    referenceScripts: REFERENCE_SCRIPTS,
    expectedWayOptions: EXPECTED_WAY_OPTIONS,
  },

  lifetimes: {
    attached() {
      const host = this as unknown as ConnectSheetHost;
      host.controller = new ConnectSheetController({
        apply: (view: ConnectSheetView) => {
          this.setData(view);
        },
        onSubmitted: (detail) => {
          this.triggerEvent('submitted', detail);
        },
      });
      if (this.data.prefillIntent) {
        host.controller.setIntent(this.data.prefillIntent);
      }
    },
  },

  methods: {
    /** 关闭弹层。 */
    onClose() {
      this.triggerEvent('visible-change', { visible: false });
    },

    /** 输入对接诉求：实时更新字数。 */
    onIntentInput(event: WechatMiniprogram.CustomEvent<{ value?: string }>) {
      const detail = event.detail;
      const host = this as unknown as ConnectSheetHost;
      host.controller.setIntent(detail.value || '');
    },

    /** 点击参考话术：直接填入输入框。 */
    onReferenceTap(event: WechatMiniprogram.BaseEvent) {
      const index = Number((event.currentTarget.dataset.index as number | undefined) || 0);
      const host = this as unknown as ConnectSheetHost;
      host.controller.fillReference(REFERENCE_SCRIPTS[index]);
    },

    /** 选择期望对接方式。 */
    onExpectedWayChange(event: WechatMiniprogram.CustomEvent<{ value?: ExpectedWay }>) {
      const detail = event.detail;
      const host = this as unknown as ConnectSheetHost;
      host.controller.setExpectedWay(detail.value || 'online');
    },

    /** 提交对接意向。 */
    onSubmit() {
      const host = this as unknown as ConnectSheetHost;
      void host.controller.submit(this.data.resourceId);
    },

    /** 成功态里的「查看我的对接」。 */
    onViewMyConnect() {
      this.triggerEvent('view-my-connect', { resourceId: this.data.resourceId });
    },
  },
});
