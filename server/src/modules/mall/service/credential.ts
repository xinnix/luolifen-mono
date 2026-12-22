import { Provide, Inject, InjectClient } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { CachingFactory, MidwayCache } from '@midwayjs/cache-manager';
import * as crypto from 'crypto';
import { OpenAppCredentialEntity } from '../entity/credential';
import { OPEN_SCOPES, OPEN_SCOPE_OPTIONS, OpenScope } from '../open_error';

/**
 * 开放通道凭据服务
 * secret 明文落库（HMAC 验签需原始值）；list/info/分页全部剥离，
 * 仅在生成/重置响应中出现一次。加密存储挂账（随 §6.6 密钥治理）。
 */
@Provide()
export class MallCredentialService extends BaseService {
  @InjectEntityModel(OpenAppCredentialEntity)
  openAppCredentialEntity: Repository<OpenAppCredentialEntity>;

  @InjectClient(CachingFactory, 'default')
  midwayCache: MidwayCache;

  /** 凭据缓存 key（60s，重置/更新后主动失效） */
  private cacheKey(appId: string) {
    return `mall:open:credential:${appId}`;
  }

  /**
   * simple-array 归一：cool 的 page/info 走 getRawMany，不经过实体 transformer，
   * 逗号串（如 "dict:read,code:claim"）需在此转为数组；空串归一为空数组（fail-closed 语义）
   */
  private normalizeAuthorization(row: Record<string, any>) {
    const toArr = (v: unknown) =>
      Array.isArray(v)
        ? v
        : typeof v === 'string'
        ? v.split(',').filter(Boolean)
        : [];
    if (row) {
      row.brandIds = toArr(row.brandIds);
      row.scopes = toArr(row.scopes);
    }
    return row;
  }

  /**
   * 分页：剥离 secret（controller select 已做）+ 授权字段归一为数组。
   * 注意透传 pageQueryOp/connectionName（cool controller 以 3 参调用）
   */
  async page(params?: any, pageQueryOp?: any, connectionName?: string) {
    const res = (await super.page(params, pageQueryOp, connectionName)) as {
      list: Record<string, any>[];
      pagination: { page: number; size: number; total: number };
    };
    res.list.forEach(row => this.normalizeAuthorization(row));
    return res;
  }

  /**
   * 详情：同 page 归一（编辑弹窗的数据源）；infoIgnoreProperty 必须透传以剥离 secret
   */
  async info(id: any, ignoreProperty?: string[]) {
    const row = (await super.info(id, ignoreProperty)) as Record<string, any>;
    return this.normalizeAuthorization(row);
  }

  /**
   * 接口作用域字典（管理端凭据页选项）：值与标签均与后端 OPEN_SCOPES 同源，
   * 返回副本避免调用方改写常量
   */
  async scopes() {
    return OPEN_SCOPE_OPTIONS.map(o => ({ ...o }));
  }

  /**
   * 验签热路径查询：带缓存
   */
  async getCachedCredential(
    appId: string
  ): Promise<OpenAppCredentialEntity | null> {
    const cached = (await this.midwayCache.get(this.cacheKey(appId))) as
      | OpenAppCredentialEntity
      | null
      | undefined;
    if (cached) return cached;
    const credential = await this.openAppCredentialEntity.findOneBy({ appId });
    if (credential) {
      await this.midwayCache.set(this.cacheKey(appId), credential, 60);
    }
    return credential;
  }

  /**
   * 生成 AppId：mall_ + 16 位 hex
   */
  private genAppId(): string {
    return `mall_${crypto.randomBytes(8).toString('hex')}`;
  }

  /**
   * 生成 AppSecret：64 位 hex
   */
  private genSecret(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * 签发凭据。授权 fail-closed：brandIds/scopes 必须显式给出（brandIds 可含 '*' 表示全部品牌），
   * 空集合的凭据无法访问任何数据；appId/secret 未传时自动生成，返回值含 secret（仅此一次）
   */
  async add(params: {
    brandIds: string[];
    scopes: string[];
    appId?: string;
    appSecret?: string;
    status?: number;
    remark?: string;
  }) {
    this.assertAuthorization(params.brandIds, params.scopes);
    const entity = new OpenAppCredentialEntity();
    entity.brandIds = params.brandIds;
    entity.scopes = params.scopes;
    entity.appId = params.appId?.trim() || this.genAppId();
    entity.appSecret = params.appSecret?.trim() || this.genSecret();
    entity.status = params.status ?? 1;
    entity.remark = params.remark ?? null;
    await this.openAppCredentialEntity.insert(entity);
    return {
      id: entity.id,
      brandIds: entity.brandIds,
      scopes: entity.scopes,
      appId: entity.appId,
      appSecret: entity.appSecret,
    };
  }

  /**
   * 授权字段校验：brandIds/scopes 必须为非空数组（'*' 仅 brandIds 支持）
   */
  private assertAuthorization(
    brandIds: unknown,
    scopes: unknown
  ): asserts brandIds is string[] {
    const okBrands =
      Array.isArray(brandIds) &&
      brandIds.length > 0 &&
      brandIds.every(b => b === '*' || /^\d+$/.test(String(b)));
    const okScopes =
      Array.isArray(scopes) &&
      scopes.length > 0 &&
      scopes.every(s => OPEN_SCOPES.includes(String(s) as OpenScope));
    if (!okBrands || !okScopes) {
      throw new CoolCommException(
        '授权不完整：品牌集合（含 * 表示全部）与接口集合均必须至少勾选一项'
      );
    }
  }

  /**
   * 更新凭据：appId/appSecret 禁改（只能重置）；brandIds/scopes/status/remark 可改，
   * 改后主动失效验签缓存（授权变更立即生效，不等 60s）
   */
  async update(params: Record<string, any>) {
    if (params.id) {
      const before = await this.openAppCredentialEntity.findOneBy({
        id: params.id,
      });
      if (!before) {
        throw new CoolCommException('凭据不存在');
      }
      if (params.brandIds !== undefined || params.scopes !== undefined) {
        this.assertAuthorization(
          params.brandIds ?? before.brandIds,
          params.scopes ?? before.scopes
        );
      }
      delete params.appSecret;
      delete params.appId;
      await this.openAppCredentialEntity.update(params.id, params);
      await this.midwayCache.del(this.cacheKey(before.appId));
    }
  }

  /**
   * 重置 secret：替换为随机值，仅本次响应展示
   */
  async resetSecret(params: { id: number }) {
    const credential = await this.openAppCredentialEntity.findOneBy({
      id: params.id,
    });
    if (!credential) {
      throw new CoolCommException('凭据不存在');
    }
    const appSecret = this.genSecret();
    await this.openAppCredentialEntity.update(credential.id, { appSecret });
    await this.midwayCache.del(this.cacheKey(credential.appId));
    return {
      appId: credential.appId,
      appSecret,
    };
  }
}
