/**
 * 对接意向弹层控制器。
 *
 * 弹层只做「收集 + 提交」，所有判定与错误映射都放在这里，
 * 这样单元测试不需要模拟器就能覆盖 10-300 字校验、409 重复提交、
 * 422 联系方式拦截与提交成功通知详情页四条链路。
 */
import { connectTransport } from '../services/connect';
import type { ConnectTransport } from '../services/connect';
import type { ConnectIntentPayload, ExpectedWay } from '../types/connect';
import {
  connectErrorCode,
  connectErrorMessage,
  countIntentChars,
  validateIntent,
} from '../utils/connect-view';

/** 弹层视图数据。 */
export interface ConnectSheetView {
  /** 对接诉求输入框内容。 */
  intent: string;
  /** 实时字数。 */
  intentChars: number;
  /** 校验提示，空串表示没有提示。 */
  intentError: string;
  /** 当前选中的期望方式。 */
  expectedWay: ExpectedWay;
  /** 是否正在提交。 */
  submitting: boolean;
  /** 是否已经提交成功（成功态）。 */
  success: boolean;
  /** 错误提示，空串表示没有错误。 */
  errorMessage: string;
  /** 错误业务码，空串表示没有错误。 */
  errorCode: string;
}

/** 提交结果。 */
export interface ConnectSubmitResult {
  /** 是否提交成功。 */
  ok: boolean;
  /** 成功时为 true。 */
  success: boolean;
  /** 提示文案（成功或失败）。 */
  message: string;
  /** 失败时的业务码。 */
  errorCode: string;
  /** 成功时的新意向记录 id。 */
  requestId: string;
}

/** 控制器选项。 */
export interface ConnectSheetControllerOptions {
  /** 传输层，默认使用 mock。 */
  transport?: ConnectTransport;
  /** 视图数据变更回调。 */
  apply?: (view: ConnectSheetView) => void;
  /** 提交成功回调：通知详情页把按钮切换为「已提交意向」。 */
  onSubmitted?: (detail: { resourceId: string; requestId: string }) => void;
}

/** 初始视图数据。 */
export function emptyConnectSheetView(): ConnectSheetView {
  return {
    intent: '',
    intentChars: 0,
    intentError: '',
    expectedWay: 'online',
    submitting: false,
    success: false,
    errorMessage: '',
    errorCode: '',
  };
}

export class ConnectSheetController {
  private readonly transport: ConnectTransport;

  private readonly applyCallback: (view: ConnectSheetView) => void;

  private readonly submittedCallback: (detail: { resourceId: string; requestId: string }) => void;

  /** 当前视图数据。 */
  view: ConnectSheetView = emptyConnectSheetView();

  /** 提交次数，单元测试用它确认只发了一次请求。 */
  submitCount = 0;

  constructor(options: ConnectSheetControllerOptions = {}) {
    this.transport = options.transport || connectTransport;
    this.applyCallback = options.apply || (() => undefined);
    this.submittedCallback = options.onSubmitted || (() => undefined);
  }

  /** 输入对接诉求：实时更新字数并给出校验提示。 */
  setIntent(text: string): void {
    const validation = validateIntent(text);
    this.view = {
      ...this.view,
      intent: text,
      intentChars: countIntentChars(text),
      intentError: validation.ok ? '' : validation.message,
    };
    this.applyCallback(this.view);
  }

  /** 点击参考话术：直接填入输入框。 */
  fillReference(text: string): void {
    this.setIntent(text);
  }

  /** 选择期望对接方式。 */
  setExpectedWay(way: ExpectedWay): void {
    this.view = { ...this.view, expectedWay: way };
    this.applyCallback(this.view);
  }

  /** 当前是否可以提交：诉求通过校验且不在提交中。 */
  canSubmit(): boolean {
    return validateIntent(this.view.intent).ok && !this.view.submitting && !this.view.success;
  }

  /** 清空错误提示（例如用户开始重新编辑）。 */
  clearError(): void {
    if (!this.view.errorMessage && !this.view.errorCode) {
      return;
    }
    this.view = { ...this.view, errorMessage: '', errorCode: '' };
    this.applyCallback(this.view);
  }

  /**
   * 提交对接意向。
   *
   * 成功时置成功态并通知详情页；失败时把平台错误映射成中文提示，
   * 409 映射为「你已提交过意向」，422 CONTACT_NOT_ALLOWED 映射为勿填写联系方式。
   */
  async submit(resourceId: string): Promise<ConnectSubmitResult> {
    if (this.view.submitting) {
      // 连点保护：提交在途时再点不重复发请求。
      return { ok: false, success: false, message: '提交中，请稍候', errorCode: 'IN_FLIGHT', requestId: '' };
    }
    const validation = validateIntent(this.view.intent);
    if (!validation.ok) {
      this.view = { ...this.view, intentError: validation.message };
      this.applyCallback(this.view);
      return { ok: false, success: false, message: validation.message, errorCode: 'INVALID_INTENT', requestId: '' };
    }

    this.view = { ...this.view, submitting: true, errorMessage: '', errorCode: '' };
    this.applyCallback(this.view);
    this.submitCount += 1;

    const payload: ConnectIntentPayload = { intent: this.view.intent, expectedWay: this.view.expectedWay };
    try {
      const created = await this.transport.submitConnectRequest(resourceId, payload);
      this.view = { ...this.view, submitting: false, success: true, intentError: '' };
      this.applyCallback(this.view);
      this.submittedCallback({ resourceId: resourceId, requestId: created.id });
      return { ok: true, success: true, message: '提交成功', errorCode: '', requestId: created.id };
    } catch (error) {
      const code = connectErrorCode(error);
      const message = connectErrorMessage(error);
      this.view = { ...this.view, submitting: false, success: false, errorMessage: message, errorCode: code };
      this.applyCallback(this.view);
      if (code === 'DUPLICATE_REQUEST') {
        // 409 说明服务端已经有这条意向（例如另一台设备提交过），
        // 客观上已提交，因此同样通知详情页把按钮切到「已提交意向」，避免用户反复试。
        this.submittedCallback({ resourceId: resourceId, requestId: '' });
      }
      return { ok: false, success: false, message: message, errorCode: code, requestId: '' };
    }
  }
}
