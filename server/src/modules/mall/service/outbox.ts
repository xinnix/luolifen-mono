import { Provide, Logger } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, QueryRunner, EntityManager, LessThanOrEqual, IsNull } from 'typeorm';
import * as crypto from 'crypto';
import axios from 'axios';
import { ILogger } from '@midwayjs/logger';
import { CoolCommException } from '@cool-midway/core';
import { OpenNotifyOutboxEntity } from '../entity/outbox';
import { OpenAppCredentialEntity } from '../entity/credential';
import { BrandConfEntity } from '../../brand/entity/conf';
import { computeOpenSign } from './sign';
import {
  OutboxEventType,
  OUTBOX_EVENT_TYPES,
  OUTBOX_PAYLOAD_CONTRACT,
} from '../open_mall_contract';
import { isStaging } from '../../../comm/env';

/** 发件箱状态 */
export const OUTBOX_STATUS = {
  PENDING: 0,
  DELIVERED: 1,
  DEAD: 2,
} as const;

/** 最大失败次数：第 7 次失败后进入死信（定制方案 §6.4） */
export const MAX_RETRY = 7;

/** 退避间隔（分钟）：1 分钟、5 分钟、30 分钟、2 小时、6 小时、24 小时 */
export const RETRY_BACKOFF_MINUTES = [1, 5, 30, 120, 360, 1440] as const;

/** 商城侧事件入站端点（D1 提供，契约与 claim-revoked 同一套 HMAC） */
export const MALL_EVENT_ENDPOINT = '/api/open/itemcode/events';

/** 单次投递 HTTP 超时毫秒 */
const DELIVER_TIMEOUT_MS = 10 * 1000;

/** 失败后的退避分钟数；retryCount 为已失败次数（1 起） */
export function getBackoffMinutes(retryCount: number): number {
  const index = Math.min(
    Math.max(retryCount - 1, 0),
    RETRY_BACKOFF_MINUTES.length - 1
  );
  return RETRY_BACKOFF_MINUTES[index];
}

/** 基底地址归一为事件端点完整 URL；已带端点时不重复拼 */
export function buildEventTarget(baseUrl?: string | null): string | null {
  const clean = String(baseUrl || '')
    .trim()
    .replace(/\/+$/, '');
  if (!clean) return null;
  return clean.endsWith(MALL_EVENT_ENDPOINT)
    ? clean
    : `${clean}${MALL_EVENT_ENDPOINT}`;
}

/** 业务方写入发件箱的入参 */
export interface OutboxEmitParams {
  type: OutboxEventType | string;
  payload: Record<string, any>;
  /** 路由品牌：决定投递凭据与目标商城地址 */
  brandId: number;
  relatedType?: string;
  relatedId?: number;
  /** 确定性幂等键（如 transfer-12-confirmed）：同键重复 emit 只落一行 */
  dedupeKey?: string;
  /** 业务事务上下文：传入则用同一 queryRunner 写行（同提交/同回滚）。
   * M3-R：也接受 EntityManager（dataSource.transaction 回调形态，如美导业绩登记），
   * 二者都直接落同一事务连接。 */
  queryRunner?: QueryRunner | EntityManager;
}

interface OutboxTarget {
  appId: string | null;
  target: string | null;
}

/**
 * 一物一码 → 美丽俱乐部事件发件箱服务。
 *
 * 埋点调用 emit()：与业务同事务写行，不依赖即发即忘的事件总线；
 * schedule 每分钟调用 deliverPending() 投递，按定制方案固定退避表重试，
 * 7 次失败或非重试型 4xx 进入死信；死信可经 redeliver() 手工重发。
 * 投递签名复用开放通道凭据与 computeOpenSign，与 claim-revoked 入站先例一致。
 */
@Provide()
export class MallOutboxService {
  @InjectEntityModel(OpenNotifyOutboxEntity)
  outboxEntity: Repository<OpenNotifyOutboxEntity>;

  @InjectEntityModel(OpenAppCredentialEntity)
  credentialEntity: Repository<OpenAppCredentialEntity>;

  @InjectEntityModel(BrandConfEntity)
  brandConfEntity: Repository<BrandConfEntity>;

  @Logger()
  logger: ILogger;

  /** 投递凭据缓存：key=appId */
  private credentialCache = new Map<
    string,
    { appSecret: string; expireAt: number }
  >();
  private static CREDENTIAL_TTL_MS = 60 * 1000;

  /** 品牌 → 目标商城凭据/地址缓存：key=brandId（60 秒） */
  private brandTargetCache = new Map<
    number,
    { appId: string | null; target: string | null; expireAt: number }
  >();

  /**
   * 埋点入口：解析目标凭据与端点后写行。
   * 未配置凭据/地址时仍落行并告警，由派发器按重试/死信路径处理，
   * 避免 D1 未就绪或配置缺失时静默丢事件；写行故障不阻断业务。
   */
  async emit(params: OutboxEmitParams): Promise<void> {
    let resolved: OutboxTarget = { appId: null, target: null };
    try {
      resolved = await this.resolveTarget(params.brandId, params.queryRunner);
    } catch (e) {
      this.logger.warn(
        `[事件发件箱] 品牌 ${params.brandId} 目标解析失败，事件 ${params.type} 仍落库`,
        e
      );
    }
    if (!resolved.appId || !resolved.target) {
      this.logger.warn(
        `[事件发件箱] 品牌 ${params.brandId} 未完成美丽俱乐部凭据/地址配置，事件 ${params.type} 将进入重试或死信`
      );
    }
    await this.enqueueRow(params, resolved);
  }

  /**
   * 集团级事件入队（如 org.projection）：载荷不带 brandId、跨品牌不按品牌过滤。
   * 取启用且备注含「美丽俱乐部」的凭据（优先 brandIds 含 '*' 者），并取该凭据
   * 品牌对应的 brand_conf.mallBaseUrl（无命中则取任一配置了 mallBaseUrl 的品牌）。
   */
  async emitGroup(params: Omit<OutboxEmitParams, 'brandId'>): Promise<void> {
    let resolved: OutboxTarget = { appId: null, target: null };
    try {
      resolved = await this.resolveGroupTarget();
    } catch (e) {
      this.logger.warn(
        `[事件发件箱] 集团级事件 ${params.type} 目标解析失败，事件仍落库`,
        e
      );
    }
    if (!resolved.appId || !resolved.target) {
      this.logger.warn(
        `[事件发件箱] 集团级事件 ${params.type} 未完成美丽俱乐部凭据/地址配置，将进入重试或死信`
      );
    }
    await this.enqueueRow(params, resolved);
  }

  /** 组装发件箱行、做契约漂移告警并幂等落库（emit / emitGroup 共用） */
  private async enqueueRow(
    params: Omit<OutboxEmitParams, 'brandId'> & { brandId?: number },
    resolved: OutboxTarget
  ): Promise<void> {
    const row: Partial<OpenNotifyOutboxEntity> = {
      eventId: params.dedupeKey || `${params.type}-${crypto.randomUUID()}`,
      type: params.type,
      payload: params.payload,
      target: resolved.target,
      targetAppId: resolved.appId,
      status: OUTBOX_STATUS.PENDING,
      retryCount: 0,
      nextRetryTime: new Date(),
      deadLetterTime: null,
      lastError: null,
      relatedType: params.relatedType,
      relatedId: params.relatedId,
    };

    // M3-P0 契约守护：载荷键超出商城声明契约时告警（键漂移会让商城整包拒收进死信）。
    // 只告警不阻断业务；契约以 open_mall_contract OUTBOX_PAYLOAD_CONTRACT 为准。
    const contractKeys =
      OUTBOX_PAYLOAD_CONTRACT[params.type as OutboxEventType];
    if (contractKeys) {
      const unknownKeys = Object.keys(params.payload ?? {}).filter(
        k => !contractKeys.includes(k)
      );
      if (unknownKeys.length > 0) {
        this.logger.warn(
          `[事件发件箱] 事件 ${
            row.eventId
          } 载荷键超出商城契约: ${unknownKeys.join(
            ','
          )}，请同步 open_mall_contract OUTBOX_PAYLOAD_CONTRACT`
        );
      }
    }

    try {
      await this.insertRow(row, params.queryRunner);
    } catch (e: any) {
      const dup =
        e?.code === 'ER_DUP_ENTRY' ||
        e?.errno === 1062 ||
        /duplicate/i.test(String(e?.message ?? ''));
      if (dup) {
        return; // 同 dedupeKey 事件已存在，按幂等吞掉
      }
      this.logger.error(
        `[事件发件箱] 事件 ${row.eventId} 落库失败（业务不受影响）`,
        e
      );
    }
  }

  /** 同事务写行：有事务上下文时绝不落到仓户外。
   * QueryRunner 与 EntityManager 都归一成 manager 落行。 */
  private async insertRow(
    row: Partial<OpenNotifyOutboxEntity>,
    tx?: QueryRunner | EntityManager
  ): Promise<void> {
    const manager: EntityManager | undefined =
      (tx as QueryRunner | undefined)?.manager ?? (tx as EntityManager | undefined);
    if (manager) {
      await manager.insert(OpenNotifyOutboxEntity, row);
    } else {
      await this.outboxEntity.insert(row as any);
    }
  }

  /**
   * 投递一轮待发事件：捞 status=待投递 且 nextRetryTime<=now，逐条 POST；
   * 返回 {delivered, failed}。异常由 deliverOne 消化，不向定时任务抛。
   */
  async deliverPending(
    limit = 50
  ): Promise<{ delivered: number; failed: number }> {
    const rows = await this.outboxEntity.find({
      where: [
        {
          status: OUTBOX_STATUS.PENDING,
          nextRetryTime: LessThanOrEqual(new Date()),
        },
        { status: OUTBOX_STATUS.PENDING, nextRetryTime: IsNull() },
      ],
      order: { id: 'ASC' },
      take: limit,
    });
    let delivered = 0;
    let failed = 0;
    for (const row of rows) {
      const ok = await this.deliverOne(row);
      ok ? delivered++ : failed++;
    }
    if (rows.length > 0) {
      this.logger.info(
        `[事件发件箱] 本轮投递 ${rows.length} 行：成功 ${delivered} 失败 ${failed}`
      );
    }
    return { delivered, failed };
  }

  /** 投递单行：POST 目标商城事件端点，定制方案签名协议 */
  private async deliverOne(row: OpenNotifyOutboxEntity): Promise<boolean> {
    if (row.status !== OUTBOX_STATUS.PENDING) {
      return true; // 已投递/死信不重复投递
    }
    try {
      // 集团级事件（org.projection）载荷不带 brandId：若落行时凭据尚未配置，
      // 投递时按集团凭据口径补解析一次，避免配置补齐后旧行仍永久失败。
      let targetAppId = row.targetAppId;
      let groupTarget: string | null = null;
      if (!targetAppId && row.type === OUTBOX_EVENT_TYPES.ORG_PROJECTION) {
        const group = await this.resolveGroupTarget();
        targetAppId = group.appId;
        groupTarget = group.target;
      }
      if (!targetAppId) {
        throw new Error('目标商城凭据 AppId 未配置');
      }
      const cached = this.credentialCache.get(targetAppId);
      let appSecret = cached?.appSecret;
      if (!cached || cached.expireAt < Date.now()) {
        const cred = await this.credentialEntity.findOneBy({
          appId: targetAppId,
          status: 1,
        });
        if (!cred) {
          throw new Error(`投递凭据 ${targetAppId} 不存在或已禁用`);
        }
        appSecret = cred.appSecret;
        this.credentialCache.set(targetAppId, {
          appSecret,
          expireAt: Date.now() + MallOutboxService.CREDENTIAL_TTL_MS,
        });
      }

      let target = groupTarget || (await this.resolveDeliveryTarget(row));
      if (!target && row.type === OUTBOX_EVENT_TYPES.ORG_PROJECTION) {
        target = (await this.resolveGroupTarget()).target;
      }
      if (!target) {
        throw new Error(
          `品牌 ${row.payload?.brandId || '未知'} 未配置美丽俱乐部地址`
        );
      }

      const occurredAt =
        row.createTime instanceof Date
          ? row.createTime.toISOString()
          : row.createTime;
      const body = JSON.stringify({
        eventId: row.eventId,
        type: row.type,
        payload: row.payload,
        occurredAt,
      });
      const timestamp = String(Math.floor(Date.now() / 1000));
      const nonce = crypto.randomUUID().replace(/-/g, '');
      const sign = computeOpenSign(
        appSecret,
        targetAppId,
        timestamp,
        nonce,
        body
      );
      const headers = {
        'Content-Type': 'application/json',
        'X-App-Id': targetAppId,
        'X-Timestamp': timestamp,
        'X-Nonce': nonce,
        'X-Sign': sign,
        'X-Request-Id': crypto.randomUUID(),
      };

      // 线上测试环境不得把数据带出系统：只留日志，模拟投递成功。
      if (isStaging()) {
        this.logger.info(
          `[事件发件箱] staging 已拦截真实外发，未发送 eventId=${row.eventId} type=${row.type}`
        );
        await this.outboxEntity.update(
          { id: row.id },
          {
            status: OUTBOX_STATUS.DELIVERED,
            lastError: null,
            nextRetryTime: null,
            deadLetterTime: null,
          }
        );
        return true;
      }

      const res = await axios.post(target, body, {
        headers,
        timeout: DELIVER_TIMEOUT_MS,
        // 保持 body 原样字符串，保证签名与请求体逐字节一致
        transformRequest: [(data: any) => data],
      });
      if (res.status >= 200 && res.status < 300) {
        await this.outboxEntity.update(
          { id: row.id },
          {
            status: OUTBOX_STATUS.DELIVERED,
            lastError: null,
            nextRetryTime: null,
            deadLetterTime: null,
          }
        );
        return true;
      }
      throw new Error(`目标商城返回 HTTP ${res.status}`);
    } catch (e: any) {
      const status = e?.response?.status;
      const errMsg: Record<string, any> = {
        message: String(e?.message || e),
        status,
        body:
          typeof e?.response?.data === 'string'
            ? (e.response.data as string).slice(0, 500)
            : e?.response?.data,
      };
      const retryCount = row.retryCount + 1;
      // 未知事件类型/载荷非法等 4xx 是终态错误，直接死信；404 留给 D1 并行上线。
      const nonRetryable =
        typeof status === 'number' &&
        status >= 400 &&
        status < 500 &&
        ![404, 408, 429].includes(status);
      if (nonRetryable || retryCount >= MAX_RETRY) {
        await this.outboxEntity.update(
          { id: row.id },
          {
            status: OUTBOX_STATUS.DEAD,
            retryCount,
            nextRetryTime: null,
            deadLetterTime: new Date(),
            lastError: errMsg,
          }
        );
        this.logger.error(
          `[事件发件箱] 事件 ${
            row.eventId
          } 进入死信（失败 ${retryCount} 次，status=${status ?? 'network'}）：${
            errMsg.message
          }`
        );
      } else {
        const backoffMinutes = getBackoffMinutes(retryCount);
        await this.outboxEntity.update(
          { id: row.id },
          {
            retryCount,
            nextRetryTime: new Date(Date.now() + backoffMinutes * 60 * 1000),
            deadLetterTime: null,
            lastError: errMsg,
          }
        );
        this.logger.warn(
          `[事件发件箱] 事件 ${row.eventId} 第 ${retryCount} 次投递失败，${backoffMinutes} 分钟后重试：${errMsg.message}`
        );
      }
      return false;
    }
  }

  /** 优先用行内目标；旧表迁移过来的行按 payload.brandId 回退到品牌配置 */
  private async resolveDeliveryTarget(
    row: OpenNotifyOutboxEntity
  ): Promise<string | null> {
    const direct = buildEventTarget(row.target);
    if (direct) return direct;
    const brandId = Number(row.payload?.brandId);
    if (!brandId) return null;
    const conf = await this.brandConfEntity.findOneBy({ brandId });
    return buildEventTarget(conf?.mallBaseUrl);
  }

  /**
   * 死信重发：重置为待投递并清零计数（新一轮退避）；已投递保持幂等。
   */
  async redeliver(eventId: string): Promise<void> {
    const row = await this.outboxEntity.findOneBy({ eventId });
    if (!row) {
      throw new CoolCommException(`事件 ${eventId} 不存在`);
    }
    if (row.status === OUTBOX_STATUS.DELIVERED) {
      return;
    }
    if (row.status !== OUTBOX_STATUS.DEAD) {
      throw new CoolCommException('仅死信事件可手工重发');
    }
    await this.outboxEntity.update(
      { id: row.id },
      {
        status: OUTBOX_STATUS.PENDING,
        retryCount: 0,
        nextRetryTime: new Date(),
        deadLetterTime: null,
        lastError: null,
      }
    );
  }

  /**
   * 集团级目标解析（不按品牌过滤，口径与 P0 person_map 一致）：
   * 启用凭据中优先 remark 含「美丽俱乐部」且 brandIds 含 '*' 的凭据，
   * 其次含任意品牌的；再取对应（或任一已配置）brand_conf.mallBaseUrl。
   */
  async resolveGroupTarget(): Promise<OutboxTarget> {
    const creds =
      (await this.credentialEntity.find({
        where: { status: 1 },
        order: { id: 'ASC' },
      })) || [];
    const candidates = creds.filter(e =>
      (e.remark || '').includes('美丽俱乐部')
    );
    if (candidates.length === 0) return { appId: null, target: null };
    const match =
      candidates.find(e => (e.brandIds || []).includes('*')) ||
      candidates.find(e => (e.brandIds || []).length > 0) ||
      candidates[0];
    const numericBrandIds = (match.brandIds || [])
      .map(v => Number(v))
      .filter(n => Number.isFinite(n) && n > 0);
    const confs =
      (await this.brandConfEntity.find({ order: { id: 'ASC' } })) || [];
    let conf = confs.find(
      c =>
        numericBrandIds.includes(Number(c.brandId)) &&
        buildEventTarget(c.mallBaseUrl)
    );
    if (!conf) conf = confs.find(c => buildEventTarget(c.mallBaseUrl));
    return {
      appId: match.appId || null,
      target: buildEventTarget(conf?.mallBaseUrl),
    };
  }

  /** 品牌 → 美丽俱乐部凭据 appId + 事件端点完整 URL */
  private async resolveTarget(
    brandId: number,
    tx?: QueryRunner | EntityManager
  ): Promise<OutboxTarget> {
    const manager: EntityManager | undefined =
      (tx as QueryRunner | undefined)?.manager ?? (tx as EntityManager | undefined);
    if (!manager) {
      const hit = this.brandTargetCache.get(brandId);
      if (hit && hit.expireAt > Date.now()) {
        return { appId: hit.appId, target: hit.target };
      }
    }

    const credentialRepo = manager
      ? manager.getRepository(OpenAppCredentialEntity)
      : this.credentialEntity;
    const brandConfRepo = manager
      ? manager.getRepository(BrandConfEntity)
      : this.brandConfEntity;

    const rows = await credentialRepo.find({ where: { status: 1 } });
    // 对象条件不支持 LIKE，启用凭据一次取回后内存过滤备注
    const candidates = rows.filter(e =>
      (e.remark || '').includes('美丽俱乐部')
    );
    const match = candidates.find(
      e =>
        (e.brandIds || []).includes('*') ||
        (e.brandIds || []).includes(String(brandId))
    );
    const conf = await brandConfRepo.findOneBy({ brandId });
    const result: OutboxTarget = {
      appId: match?.appId || null,
      target: buildEventTarget(conf?.mallBaseUrl),
    };

    if (!manager) {
      this.brandTargetCache.set(brandId, {
        ...result,
        expireAt: Date.now() + MallOutboxService.CREDENTIAL_TTL_MS,
      });
    }
    return result;
  }
}
