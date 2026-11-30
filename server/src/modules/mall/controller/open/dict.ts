import { Inject, Get, Logger } from '@midwayjs/core';
import {
  BaseController,
  CoolController,
  CoolTag,
  TagTypes,
} from '@cool-midway/core';
import { ILogger } from '@midwayjs/logger';
import { MallOpenDictService } from '../../service/open/dict';
import {
  OpenCredential,
  requireScope,
  respondOpenError,
} from '../../open_error';

/**
 * 商城开放通道字典 - 开放API
 * 自动路由前缀：/open/mall/dict/*
 * 接口作用域：三个端点均要求 scope 'dict:read'（fail-closed）
 */
@CoolController({
  description: '开放API - 商城字典',
})
export class OpenMallDictController extends BaseController {
  @Inject()
  mallOpenDictService: MallOpenDictService;

  @Logger()
  logger: ILogger;

  /** 凭据信息（签名中间件挂载）；/open/* 不受常规鉴权中间件约束 */
  private get credential(): OpenCredential {
    return (this as any).baseCtx.credential;
  }

  /**
   * GET /open/mall/dict/dealers
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Get('/dealers')
  async dealers() {
    try {
      requireScope(this.credential, 'dict:read');
      return await this.mallOpenDictService.dealers(
        this.credential,
        (this as any).baseCtx.query
      );
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }

  /**
   * GET /open/mall/dict/experts
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Get('/experts')
  async experts() {
    try {
      requireScope(this.credential, 'dict:read');
      return await this.mallOpenDictService.experts(
        this.credential,
        (this as any).baseCtx.query
      );
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }

  /**
   * GET /open/mall/dict/products
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Get('/products')
  async products() {
    try {
      requireScope(this.credential, 'dict:read');
      return await this.mallOpenDictService.products(
        this.credential,
        (this as any).baseCtx.query
      );
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }
}
