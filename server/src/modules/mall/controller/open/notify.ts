import { Inject, Post, Body, Logger } from '@midwayjs/core';
import {
  BaseController,
  CoolController,
  CoolTag,
  TagTypes,
} from '@cool-midway/core';
import { ILogger } from '@midwayjs/logger';
import { MallOpenNotifyService } from '../../service/open/notify';
import { NOTIFY_STAFF_WECOM_SCOPE } from '../../open_mall_contract';
import {
  OpenCredential,
  requireScope,
  respondOpenError,
} from '../../open_error';

/**
 * 商城开放通道统一员工企微通知推送 - 开放API
 * 自动路由前缀：/open/mall/notify/*
 * 接口作用域（fail-closed，方法入口 requireScope）：staff-wecom → write:staff_notify
 * 错误语义：service 抛 OpenChannelError，此处统一捕获直写
 * ctx.status + {error:{code,message}}（不可抛给全局异常过滤器，会破坏契约错误结构）
 */
@CoolController({
  description: '开放API - 员工企微通知推送',
})
export class OpenMallNotifyController extends BaseController {
  @Inject()
  mallOpenNotifyService: MallOpenNotifyService;

  @Logger()
  logger: ILogger;

  /** 凭据信息（签名中间件挂载） */
  private get credential(): OpenCredential {
    return (this as any).baseCtx.credential;
  }

  /**
   * POST /open/mall/notify/staff-wecom 统一员工企微通知推送
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/staff-wecom')
  async staffWecom(@Body() params: unknown) {
    try {
      requireScope(this.credential, NOTIFY_STAFF_WECOM_SCOPE);
      return await this.mallOpenNotifyService.sendStaffWecom(
        params,
        this.credential
      );
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }
}
