import { Inject, Get, Logger } from '@midwayjs/core';
import {
  BaseController,
  CoolController,
  CoolTag,
  TagTypes,
} from '@cool-midway/core';
import { ILogger } from '@midwayjs/logger';
import { MallOpenQueryService } from '../../service/open/query';
import { MallOpenPersonMapService } from '../../service/open/person_map';
import {
  OpenCredential,
  requireScope,
  respondOpenError,
} from '../../open_error';
import { QueryType } from '../../open_mall_contract';

/**
 * 商城开放通道员工范围查询 - 开放API
 * 自动路由前缀:/open/mall/query/*
 * 接口作用域(均 fail-closed):inventory→query:inventory、transfers→query:transfers、
 * performance→query:performance、overview→query:overview、products→query:products、
 * customer_activity→query:customer_activity(M3-C 顾客活动摘要)、
 * guide_overview→query:guide_overview(美导巡店与下辖门店总览)、
 * guide_stores→query:guide_stores(美导服务门店只读查询,凭据 scope 即授权/无员工操作人)、
 * person_map→query:person_map(人员主档映射增量查询,凭据 scope 即授权/无员工操作人)
 * 数据范围 = 服务端解析的操作人范围 ∩ 凭据品牌;每次调用落审计日志
 */
@CoolController({
  description: '开放API - 员工范围查询',
})
export class OpenMallQueryController extends BaseController {
  @Inject()
  mallOpenQueryService: MallOpenQueryService;

  @Inject()
  mallOpenPersonMapService: MallOpenPersonMapService;

  @Logger()
  logger: ILogger;

  /** 凭据信息(签名中间件挂载);/open/* 不受常规鉴权中间件约束 */
  private get credential(): OpenCredential {
    return (this as any).baseCtx.credential;
  }

  /** 五个查询端点的通用执行段 */
  private async doQuery(queryType: QueryType) {
    requireScope(this.credential, `query:${queryType}` as any);
    return this.mallOpenQueryService.run(
      queryType,
      this.credential,
      (this as any).baseCtx.query
    );
  }

  /**
   * GET /open/mall/query/inventory —— 范围内库存
   * (文件名 query.ts 的自动路由前缀已含 /query 段,方法路径只带子段)
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Get('/inventory')
  async inventory() {
    try {
      return await this.doQuery('inventory');
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }

  /**
   * GET /open/mall/query/transfers —— 范围内流转单
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Get('/transfers')
  async transfers() {
    try {
      return await this.doQuery('transfers');
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }

  /**
   * GET /open/mall/query/performance —— 范围内售出业绩
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Get('/performance')
  async performance() {
    try {
      return await this.doQuery('performance');
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }

  /**
   * GET /open/mall/query/overview —— 工作台概览聚合
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Get('/overview')
  async overview() {
    try {
      return await this.doQuery('overview');
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }

  /**
   * GET /open/mall/query/products —— 品牌内产品字典
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Get('/products')
  async products() {
    try {
      return await this.doQuery('products');
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }

  /**
   * GET /open/mall/query/customer_activity —— 顾客一物一码活动摘要(M3-C,按手机号)
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Get('/customer_activity')
  async customerActivity() {
    try {
      return await this.doQuery('customer_activity');
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }

  /**
   * GET /open/mall/query/store_metrics —— 门店健康度·mono 域指标聚合(H2a)
   * 服务端对服务端批量查询：无员工操作人，凭据 scope+品牌即全部鉴权；
   * 入参 dealerExternalIds 仅作查询过滤（契约见 StoreMetricsQuery/ResponseSchema）
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Get('/store_metrics')
  async storeMetrics() {
    try {
      requireScope(this.credential, 'query:store_metrics');
      return await this.mallOpenQueryService.runStoreMetrics(
        this.credential,
        (this as any).baseCtx.query
      );
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }

  /**
   * GET /open/mall/query/guide_overview —— 美导巡店与下辖门店总览(2026-12-20)
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Get('/guide_overview')
  async guideOverview() {
    try {
      return await this.doQuery('guide_overview');
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }

  /**
   * GET /open/mall/query/guide_stores —— 美导服务门店只读查询(item 124)
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Get('/guide_stores')
  async guideStores() {
    try {
      return await this.doQuery('guide_stores');
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }

  /**
   * GET /open/mall/query/person_map —— 人员主档映射增量查询(item 232)
   * 凭据 scope=query:person_map 即授权全量；since/cursor/limit 见契约
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Get('/person_map')
  async personMap() {
    try {
      requireScope(this.credential, 'query:person_map');
      return await this.mallOpenPersonMapService.personMap(
        this.credential,
        (this as any).baseCtx.query
      );
    } catch (e) {
      respondOpenError((this as any).baseCtx, e, this.logger);
    }
  }
}
