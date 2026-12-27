import { Inject, Post, Body, Logger } from '@midwayjs/core';
import {
  BaseController,
  CoolController,
  CoolTag,
  TagTypes,
} from '@cool-midway/core';
import { ILogger } from '@midwayjs/logger';
import { MallOpenStaffService } from '../../service/open/staff';
import { STAFF_BIND_WECOM_SCOPE } from '../../open_mall_contract';
import {
  OpenCredential,
  requireScope,
  respondOpenError,
} from '../../open_error';

/**
 * 商城开放通道员工身份绑定 - 开放API
 * 自动路由前缀：/open/mall/staff/*
 * 接口作用域（fail-closed，方法入口 requireScope）：bind_wecom_identity → write:person_bind
 * 错误语义：service 抛 OpenChannelError，此处统一捕获直写
 * ctx.status + {error:{code,message}}（不可抛给全局异常过滤器，会破坏契约错误结构）
 */
@CoolController({
  description: '开放API - 员工企微身份绑定',
})
export class OpenMallStaffController extends BaseController {
  @Inject()
  mallOpenStaffService: MallOpenStaffService;

  @Logger()
  logger: ILogger;

  /** 凭据信息（签名中间件挂载） */
  private get credential(): OpenCredential {
    return (this as any).baseCtx.credential;
  }

  /**
   * POST /open/mall/staff/bind_wecom_identity 企微身份绑定写回
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/bind_wecom_identity')
  async bindWecomIdentity(@Body() params: unknown) {
    try {
      requireScope(this.credential, STAFF_BIND_WECOM_SCOPE);
      return await this.mallOpenStaffService.bindWecomIdentity(
        params,
        this.credential
      );
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }
}
