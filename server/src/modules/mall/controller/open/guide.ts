import { Inject, Post, Body, Logger } from '@midwayjs/core';
import {
  BaseController,
  CoolController,
  CoolTag,
  TagTypes,
} from '@cool-midway/core';
import { ILogger } from '@midwayjs/logger';
import { MallOpenGuideService } from '../../service/open/guide';
import {
  OpenCredential,
  requireScope,
  respondOpenError,
} from '../../open_error';

/**
 * 商城开放通道美导下辖关系管理 - 开放API
 * 自动路由前缀：/open/mall/guide/*
 * 接口作用域（fail-closed，方法入口 requireScope）：set_stores 与 set_guides → write:guide_stores
 * 错误语义：service 抛 OpenChannelError，此处统一捕获直写
 * ctx.status + {error:{code,message}}（不可抛给全局异常过滤器，会破坏契约错误结构）
 */
@CoolController({
  description: '开放API - 美导下辖门店管理',
})
export class OpenMallGuideController extends BaseController {
  @Inject()
  mallOpenGuideService: MallOpenGuideService;

  @Logger()
  logger: ILogger;

  /** 凭据信息（签名中间件挂载） */
  private get credential(): OpenCredential {
    return (this as any).baseCtx.credential;
  }

  /**
   * POST /open/mall/guide/set_stores 替换某美导的下辖门店
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/set_stores')
  async setStores(@Body() params: unknown) {
    try {
      requireScope(this.credential, 'write:guide_stores');
      return await this.mallOpenGuideService.setStores(params, this.credential);
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }

  /**
   * POST /open/mall/guide/set_guides 替换某门店在操作人可见美导集合内的绑定
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/set_guides')
  async setGuides(@Body() params: unknown) {
    try {
      requireScope(this.credential, 'write:guide_stores');
      return await this.mallOpenGuideService.setGuides(params, this.credential);
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }
}
