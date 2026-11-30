import { Inject, Get, Post, Body, Query, Logger } from '@midwayjs/core';
import {
  BaseController,
  CoolController,
  CoolTag,
  TagTypes,
} from '@cool-midway/core';
import { ILogger } from '@midwayjs/logger';
import { MallOpenCodeService } from '../../service/open/code';
import {
  OpenCredential,
  requireScope,
  respondOpenError,
} from '../../open_error';

/**
 * 商城开放通道码服务 - 开放API
 * 自动路由前缀：/open/mall/code/*
 * 接口作用域（fail-closed，方法入口 requireScope）：inspect→code:inspect、
 * verify→code:verify、claim 与 claim.get→code:claim
 * 错误语义：service 抛 OpenChannelError，此处统一捕获直写
 * ctx.status + {error:{code,message}}（不可抛给全局异常过滤器，会破坏契约错误结构）
 */
@CoolController({
  description: '开放API - 商城码服务',
})
export class OpenMallCodeController extends BaseController {
  @Inject()
  mallOpenCodeService: MallOpenCodeService;

  @Logger()
  logger: ILogger;

  /** 凭据信息（签名中间件挂载） */
  private get credential(): OpenCredential {
    return (this as any).baseCtx.credential;
  }

  /**
   * POST /open/mall/code/inspect 查码品牌（只解密，不写流水）
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/inspect')
  async inspect(@Body() params: unknown) {
    try {
      requireScope(this.credential, 'code:inspect');
      return await this.mallOpenCodeService.inspect(params, this.credential);
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }

  /**
   * POST /open/mall/code/verify 验真（写验真流水 + 窜货预警）
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/verify')
  async verify(@Body() params: unknown) {
    try {
      requireScope(this.credential, 'code:verify');
      return await this.mallOpenCodeService.verify(params, this.credential);
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }

  /**
   * POST /open/mall/code/claim 核销（幂等键 claimRequestId）
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/claim')
  async claim(@Body() params: unknown) {
    try {
      requireScope(this.credential, 'code:claim');
      return await this.mallOpenCodeService.claim(params, this.credential);
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }

  /**
   * GET /open/mall/code/claim.get 查核销（claimRequestId 或 claimId）
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Get('/claim.get')
  async claimGet(@Query() query: Record<string, any>) {
    try {
      requireScope(this.credential, 'code:claim');
      return await this.mallOpenCodeService.claimGet(query, this.credential);
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }
}
