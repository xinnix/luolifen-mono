import { Provide, Inject, Logger } from '@midwayjs/core';
import { InjectEntityModel, InjectDataSource } from '@midwayjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { ILogger } from '@midwayjs/logger';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';
import { UserGuideEntity } from '../../../user/entity/guide';
import { UserGuideStoreEntity } from '../../../user/entity/guideStore';
import { OpenMallQueryLogEntity } from '../../entity/open_query_log';
import { StaffScopeService, StaffScope } from '../../../staff/service/scope';
import {
  GuideSetStoresRequestSchema,
  GuideSetStoresResponse,
  GuideSetGuidesRequestSchema,
  GuideSetGuidesResponse,
} from '../../open_mall_contract';
import { OpenCredential, openError, parseOpenInput } from '../../open_error';

/**
 * 美导下辖门店/下辖美导调整（item 113，开放通道写接口）
 *
 * 路由：POST /open/mall/guide/set_stores、POST /open/mall/guide/set_guides
 * 权限：
 *   - 凭据 scope 校验在 controller 入口（write:guide_stores）；
 *   - 操作人范围：仅 HQ/DEALER；DEALER 只能操作 dealerSubtree(scope.dealerId) 子树内的
 *     门店与美导（归属解析与 guide_overview 的 resolveOwnerDealerId 口径一致），
 *     越权 403 SCOPE_DENIED、无效实体 422 INVALID_PARAM；
 *   - HQ：全部有效门店与存活美导。
 * 审计：复用 open_mall_query_log（queryType=guide_set_stores/guide_set_guides，
 * 结果/参数/耗时/操作人照常落行），并同步 logger.info 结构化审计行，写失败不阻塞主流程。
 */
@Provide()
export class MallOpenGuideService {
  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(UserGuideEntity)
  userGuideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(UserGuideStoreEntity)
  userGuideStoreEntity: Repository<UserGuideStoreEntity>;

  @InjectEntityModel(OpenMallQueryLogEntity)
  openMallQueryLogEntity: Repository<OpenMallQueryLogEntity>;

  @InjectDataSource()
  dataSource: DataSource;

  @Inject()
  staffScopeService: StaffScopeService;

  @Logger()
  logger: ILogger;

  /**
   * POST /open/mall/guide/set_stores
   * 整体替换某美导的 user_guide_store 绑定（事务内先删后插，去重）
   */
  async setStores(
    rawParams: unknown,
    credential: OpenCredential
  ): Promise<GuideSetStoresResponse> {
    const q = parseOpenInput(GuideSetStoresRequestSchema, rawParams);
    const storeExtIds = this.uniqueSorted(q.storeExtIds);
    const start = Date.now();
    let scope: StaffScope | null = null;
    let result = 'OK';
    let rowCount = 0;
    try {
      scope = await this.requireOperatorScope(q.staffUserId);
      const { allDealers, dealerMap } = await this.loadDealers();
      const subtree = this.subtreeSetFor(scope, allDealers);

      // 美导必须存活；DEALER 还须归属在子树内
      const guide = await this.userGuideEntity.findOneBy({
        id: q.guideExtId,
      });
      if (!this.isAliveGuide(guide)) {
        throw openError(
          422,
          'INVALID_PARAM',
          `美导不存在或已删除：${q.guideExtId}`
        );
      }
      if (subtree) {
        const ownerId = this.resolveOwnerDealerId(dealerMap, guide.dealerId);
        if (ownerId == null || !subtree.has(ownerId)) {
          throw openError(403, 'SCOPE_DENIED', '美导超出操作人范围');
        }
      }

      // 门店必须有效；DEALER 还须 parentId 在子树内
      for (const storeId of storeExtIds) {
        const store = dealerMap.get(storeId);
        if (!this.isValidStore(store)) {
          throw openError(
            422,
            'INVALID_PARAM',
            `门店不存在或不是有效门店：${storeId}`
          );
        }
        if (subtree) {
          const parentId =
            store.parentId != null ? Number(store.parentId) : null;
          if (parentId == null || !subtree.has(parentId)) {
            throw openError(
              403,
              'SCOPE_DENIED',
              `门店超出操作人范围：${storeId}`
            );
          }
        }
      }

      const createBy = `open:${credential.appId}:${q.staffUserId}`;
      await this.dataSource.transaction(async manager => {
        await manager.delete(UserGuideStoreEntity, { guideId: q.guideExtId });
        if (storeExtIds.length > 0) {
          const rows = storeExtIds.map(storeId =>
            manager.create(UserGuideStoreEntity, {
              guideId: q.guideExtId,
              storeId,
              createBy,
            })
          );
          await manager.save(UserGuideStoreEntity, rows);
        }
      });

      rowCount = storeExtIds.length;
      return { ok: true, guideExtId: q.guideExtId, storeExtIds };
    } catch (e: any) {
      result = e?.code || 'INTERNAL_ERROR';
      throw e;
    } finally {
      await this.writeAudit({
        credential,
        queryType: 'guide_set_stores',
        staffUserId: q.staffUserId,
        params: rawParams,
        scope,
        rowCount,
        start,
        result,
      });
    }
  }

  /**
   * POST /open/mall/guide/set_guides
   * 替换某门店在「操作人可见美导集合」内的绑定：
   *   - HQ 可见 = 全部存活美导；DEALER 可见 = 归属在子树内的存活美导；
   *   - 先删这些可见美导在该门店的旧绑定，再插入 guideExtIds；
   *   - 操作人不可见的美导绑定（如 DEALER 操作时总部美导的绑定）原样保留。
   */
  async setGuides(
    rawParams: unknown,
    credential: OpenCredential
  ): Promise<GuideSetGuidesResponse> {
    const q = parseOpenInput(GuideSetGuidesRequestSchema, rawParams);
    const guideExtIds = this.uniqueSorted(q.guideExtIds);
    const start = Date.now();
    let scope: StaffScope | null = null;
    let result = 'OK';
    let rowCount = 0;
    try {
      scope = await this.requireOperatorScope(q.staffUserId);
      const { allDealers, dealerMap } = await this.loadDealers();
      const subtree = this.subtreeSetFor(scope, allDealers);

      // 门店必须有效；DEALER 还须 parentId 在子树内
      const store = dealerMap.get(q.storeExtId);
      if (!this.isValidStore(store)) {
        throw openError(
          422,
          'INVALID_PARAM',
          `门店不存在或不是有效门店：${q.storeExtId}`
        );
      }
      if (subtree) {
        const parentId =
          store.parentId != null ? Number(store.parentId) : null;
        if (parentId == null || !subtree.has(parentId)) {
          throw openError(403, 'SCOPE_DENIED', '门店超出操作人范围');
        }
      }

      // 存活美导 + 操作人可见美导集合
      const allGuides = await this.userGuideEntity.find({
        select: ['id', 'dealerId', 'isDeleted'],
      });
      const aliveGuides = (allGuides || []).filter(g =>
        this.isAliveGuide(g)
      );
      const aliveGuideIds = new Set<number>(
        aliveGuides.map(g => Number(g.id))
      );
      const visibleGuideIds = aliveGuides
        .filter(g => {
          if (!subtree) return true;
          const ownerId = this.resolveOwnerDealerId(dealerMap, g.dealerId);
          return ownerId != null && subtree.has(ownerId);
        })
        .map(g => Number(g.id));
      const visibleSet = new Set<number>(visibleGuideIds);

      // 目标美导：不存在/已删 → 422；存活但 DEALER 范围外 → 403
      for (const guideId of guideExtIds) {
        if (!aliveGuideIds.has(guideId)) {
          throw openError(
            422,
            'INVALID_PARAM',
            `美导不存在或已删除：${guideId}`
          );
        }
        if (!visibleSet.has(guideId)) {
          throw openError(
            403,
            'SCOPE_DENIED',
            `美导超出操作人范围：${guideId}`
          );
        }
      }

      const createBy = `open:${credential.appId}:${q.staffUserId}`;
      let savedGuideIds: number[] = [];
      await this.dataSource.transaction(async manager => {
        if (visibleGuideIds.length > 0) {
          await manager.delete(UserGuideStoreEntity, {
            storeId: q.storeExtId,
            guideId: In(visibleGuideIds),
          });
        }
        if (guideExtIds.length > 0) {
          const rows = guideExtIds.map(guideId =>
            manager.create(UserGuideStoreEntity, {
              guideId,
              storeId: q.storeExtId,
              createBy,
            })
          );
          await manager.save(UserGuideStoreEntity, rows);
        }
        // 保存后该门店的全部绑定美导（含保留的操作人不可见绑定）
        const saved = await manager.find(UserGuideStoreEntity, {
          where: { storeId: q.storeExtId },
        });
        savedGuideIds = this.uniqueSorted(
          (saved || []).map((r: any) => Number(r.guideId))
        );
      });

      rowCount = guideExtIds.length;
      return { ok: true, storeExtId: q.storeExtId, guideExtIds: savedGuideIds };
    } catch (e: any) {
      result = e?.code || 'INTERNAL_ERROR';
      throw e;
    } finally {
      await this.writeAudit({
        credential,
        queryType: 'guide_set_guides',
        staffUserId: q.staffUserId,
        params: rawParams,
        scope,
        rowCount,
        start,
        result,
      });
    }
  }

  /** 操作人范围：不存在/停用 404；非 HQ/DEALER 403 */
  private async requireOperatorScope(staffUserId: number): Promise<StaffScope> {
    const scope = await this.staffScopeService.resolveByStaffUserId(
      staffUserId
    );
    if (!scope) {
      throw openError(404, 'SCOPE_NOT_FOUND', '操作人不存在或已停用');
    }
    if (scope.scopeType !== 'HQ' && scope.scopeType !== 'DEALER') {
      throw openError(403, 'SCOPE_DENIED', '仅总部或经销商可调整美导下辖关系');
    }
    return scope;
  }

  /** 全量经销商一次取回内存索引（与 guide_overview 同口径） */
  private async loadDealers(): Promise<{
    allDealers: any[];
    dealerMap: Map<number, any>;
  }> {
    const allDealers = (await this.dealerDealerEntity.find()) || [];
    const dealerMap = new Map<number, any>();
    for (const d of allDealers) {
      dealerMap.set(Number(d.id), d);
    }
    return { allDealers, dealerMap };
  }

  /**
   * DEALER 的可见经销商子树集合（本级+下级）；HQ 返回 null 表示不过滤。
   * 权限判断实时展开，不复用查询侧 60s 缓存，避免改树后短暂越权。
   */
  private subtreeSetFor(
    scope: StaffScope,
    allDealers: any[]
  ): Set<number> | null {
    if (scope.scopeType === 'HQ') return null;
    return new Set(this.dealerSubtree(allDealers, scope.dealerId));
  }

  /** 经销商子树（本级+下级）：全量 dealer 内存展开 */
  private dealerSubtree(allDealers: any[], rootId: number): number[] {
    const childrenMap = new Map<number, number[]>();
    for (const d of allDealers) {
      if (d.parentId == null) continue;
      const parentId = Number(d.parentId);
      const list = childrenMap.get(parentId) || [];
      list.push(Number(d.id));
      childrenMap.set(parentId, list);
    }
    const ids: number[] = [];
    const stack = [Number(rootId)];
    const guardLimit = 10000;
    while (stack.length > 0 && ids.length < guardLimit) {
      const cur = stack.pop();
      ids.push(cur);
      const children = childrenMap.get(cur);
      if (children) stack.push(...children);
    }
    return ids;
  }

  /**
   * 美导归属解析（与 guide_overview 的 resolveOwnerDealerId 同口径）：
   * 指向门店行时向上取到非门店经销商，保证不丢人
   */
  private resolveOwnerDealerId(
    dealerMap: Map<number, any>,
    dealerId: any
  ): number | null {
    let cur = dealerId != null ? Number(dealerId) : NaN;
    let guard = 20;
    while (Number.isInteger(cur) && cur > 0 && guard-- > 0) {
      const d = dealerMap.get(cur);
      if (!d) return cur;
      if (Number(d.isStore) !== 1) return cur;
      if (d.parentId == null) return null;
      cur = Number(d.parentId);
    }
    return null;
  }

  /** 有效门店：isStore=1 且 isDeleted=0 */
  private isValidStore(d: any): boolean {
    return !!d && Number(d.isStore) === 1 && Number(d.isDeleted) === 0;
  }

  /** 存活美导：未删除（isDeleted 为 0 或 NULL） */
  private isAliveGuide(g: any): boolean {
    return !!g && (g.isDeleted == null || Number(g.isDeleted) === 0);
  }

  /** 去重升序 */
  private uniqueSorted(ids: number[]): number[] {
    return [...new Set(ids.map(Number))].sort((a, b) => a - b);
  }

  /**
   * 写操作审计：落 open_mall_query_log（queryType=写操作名，列宽足够）
   * 并同步 logger.info 结构化行；审计写失败不阻塞主流程
   */
  private async writeAudit(entry: {
    credential: OpenCredential;
    queryType: 'guide_set_stores' | 'guide_set_guides';
    staffUserId: number;
    params: unknown;
    scope: StaffScope | null;
    rowCount: number;
    start: number;
    result: string;
  }): Promise<void> {
    const costMs = Date.now() - entry.start;
    try {
      this.logger?.info?.(
        `[开放通道审计] ${JSON.stringify({
          queryType: entry.queryType,
          appId: entry.credential.appId,
          credentialId: entry.credential.credentialId,
          staffUserId: entry.staffUserId,
          scopeType: entry.scope?.scopeType ?? null,
          result: entry.result,
          rowCount: entry.rowCount,
          costMs,
        })}`
      );
    } catch (e) {
      // ignore
    }
    try {
      await this.openMallQueryLogEntity.insert({
        credentialId: entry.credential.credentialId,
        appId: entry.credential.appId,
        adminUserId: entry.scope?.adminId,
        staffUserId: entry.staffUserId,
        queryType: entry.queryType,
        scopeType: entry.scope?.scopeType,
        query: entry.params as any,
        rowCount: entry.rowCount,
        costMs,
        result: entry.result,
      });
    } catch (e) {
      // ignore
    }
  }
}
