import { Provide, Inject, Logger } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, QueryRunner, LessThan, IsNull, Or, In } from 'typeorm';
import * as crypto from 'crypto';
import axios from 'axios';
import { ILogger } from '@midwayjs/logger';
import { MallEventOutboxEntity } from '../entity/outbox';
import { OpenAppCredentialEntity } from '../entity/credential';
import { BrandConfEntity } from '../../brand/entity/conf';
import { computeOpenSign } from './sign';
import { OUTBOX_EVENT_TYPES, OutboxEventType } from '../open_mall_contract';

/** 发件箱状态 */
export const OUTBOX_STATUS = {
  PENDING: 0,
  DELIVERED: 1,
  DEAD: 2,
} as const;

/** 最大重试次数(超过进死信) */
const MAX_RETRY = 7;

/** 单次投递 HTTP 超时毫秒 */
const DELIVER_TIMEOUT_MS = 10 * 1000;

/**
 * emit 入参
 */
export interface OutboxEmitParams {
  type: OutboxEventType | string;
  payload: Record<string, any>;
  /** 路由品牌:决定投递凭据与目标商城地址 */
  brandId: number;
  relatedType?: string;
  relatedId?: number;
  /** 确定性幂等键(如 transfer-12-confirmed):同键重复 emit 只落一行 */
  dedupeKey?: string;
  /** 业务事务上下文:传入则与业务同事务写行(同回滚) */
  queryRunner?: QueryRunner;
}

/**
 * 一物一码 → 商城事件发件箱服务(拆分方案 §5.5)
 *
 * 埋点调用 emit():与业务同事务(或紧随其后)写行,不依赖接收方可用;
 * schedule 每分钟调用 deliverPending() 投递,指数退避(1/2/4…分钟,上限 1 小时),
 * 连续 7 次失败置死信;死信可经 redeliver() 重发(重置计数)。
 */
@Provide()
export class MallOutboxService {
  @InjectEntityModel(MallEventOutboxEntity)
  outboxEntity: Repository<MallEventOutboxEntity>;

  @InjectEntityModel(OpenAppCredentialEntity)
  credentialEntity: Repository<OpenAppCredentialEntity>;

  @InjectEntityModel(BrandConfEntity)
  brandConfEntity: Repository<BrandConfEntity>;

  @Logger()
  logger: ILogger;

  /** 投递凭据缓存:key=appId */
  private credentialCache = new Map<
    string,
    { appSecret: string; expireAt: number }
  >();
  private static CREDENTIAL_TTL_MS = 60 * 1000;

  /** 品牌美丽俱乐部凭据缓存:key=brandId(60 秒) */
  private brandTargetCache = new Map<
    number,
    { appId: string | null; expireAt: number }
  >();

  /**
   * 埋点入口:解析目标凭据后写行;找不到接收方凭据时不建行,仅警告日志
   * (spec:无接收方不建行)
   */
  async emit(params: OutboxEmitParams): Promise<void> {
    try {
      const appId = await this.resolveTargetAppId(params.brandId);
      if (!appId) {
        this.logger.warn(
          `[事件发件箱] 品牌 ${params.brandId} 未配置美丽俱乐部凭据,事件 ${params.type} 不落库`
        );
        return;
      }
      const row: Partial<MallEventOutboxEntity> = {
        eventId: params.dedupeKey || `${params.type}-${crypto.randomUUID()}`,
        type: params.type,
        payload: params.payload,
        targetAppId: appId,
        status: OUTBOX_STATUS.PENDING,
        retryCount: 0,
        nextRetryTime: new Date(),
        relatedType: params.relatedType,
        relatedId: params.relatedId,
      };
      if (params.queryRunner) {
        // 与业务同事务:业务回滚则事件行一并回滚。
        // 事件是尽力而为:发件箱自身故障只记 error,不随业务回滚(业务优先)
        try {
          await params.queryRunner.manager.insert(MallEventOutboxEntity, row);
        } catch (e: any) {
          const dup =
            e?.code === 'ER_DUP_ENTRY' ||
            e?.errno === 1062 ||
            /duplicate/i.test(String(e?.message ?? ''));
          if (dup) {
            return; // 同 dedupeKey 事件已存在,按幂等吞掉
          }
          this.logger.error(
            `[事件发件箱] 事务内写行失败(业务不受影响),事件 ${row.eventId}`,
            e
          );
        }
      } else {
        try {
          await this.outboxEntity.insert(row as any);
        } catch (e: any) {
          // 唯一索引冲突 = 同 dedupeKey 事件已存在,按幂等吞掉
          if (
            e?.code === 'ER_DUP_ENTRY' ||
            e?.errno === 1062 ||
            /duplicate/i.test(String(e?.message ?? ''))
          ) {
            return;
          }
          throw e;
        }
      }
    } catch (e) {
      // 发件箱写行失败不阻断业务主流程(事务内时也不抛——事件尽力而为)
      if (params.queryRunner) {
        this.logger.error(
          `[事件发件箱] 事务路径 emit 异常(业务不受影响),事件 ${params.type}`,
          e
        );
        return;
      }
      this.logger.error(`[事件发件箱] 事件 ${params.type} 落库失败`, e);
    }
  }

  /**
   * 投递一轮待发事件:捞 status=0 且 nextRetryTime<=now,逐条 POST;
   * 返回 {delivered, failed}
   */
  async deliverPending(
    limit = 50
  ): Promise<{ delivered: number; failed: number }> {
    const rows = await this.outboxEntity.find({
      where: [
        { status: OUTBOX_STATUS.PENDING, nextRetryTime: LessThan(new Date()) },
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
        `[事件发件箱] 本轮投递 ${rows.length} 行:成功 ${delivered} 失败 ${failed}`
      );
    }
    return { delivered, failed };
  }

  /**
   * 投递单行:POST {mallBaseUrl}/api/open/itemcode/events,定制方案签名协议
   */
  private async deliverOne(row: MallEventOutboxEntity): Promise<boolean> {
    try {
      // 凭据(投递方签名密钥)
      const cached = this.credentialCache.get(row.targetAppId);
      let appSecret = cached?.appSecret;
      if (!cached || cached.expireAt < Date.now()) {
        const cred = await this.credentialEntity.findOneBy({
          appId: row.targetAppId,
          status: 1,
        });
        if (!cred) {
          throw new Error(`投递凭据 ${row.targetAppId} 不存在或已禁用`);
        }
        appSecret = cred.appSecret;
        this.credentialCache.set(row.targetAppId, {
          appSecret,
          expireAt: Date.now() + MallOutboxService.CREDENTIAL_TTL_MS,
        });
      }

      // 目标地址:payload.brandId → brand_conf.mallBaseUrl
      const brandId = Number(row.payload?.brandId);
      const conf = brandId
        ? await this.brandConfEntity.findOneBy({ brandId })
        : null;
      if (!conf?.mallBaseUrl) {
        throw new Error(`品牌 ${brandId || '未知'} 未配置美丽俱乐部地址`);
      }

      // 签名头(与 /open/mall 契约同协议:appId+timestamp+nonce+SHA256(body))
      const body = JSON.stringify({
        eventId: row.eventId,
        type: row.type,
        payload: row.payload,
        occurredAt: row.createTime,
      });
      const timestamp = String(Math.floor(Date.now() / 1000));
      const nonce = crypto.randomUUID().replace(/-/g, '');
      const sign = computeOpenSign(
        appSecret,
        row.targetAppId,
        timestamp,
        nonce,
        body
      );

      const res = await axios.post(
        `${conf.mallBaseUrl.replace(/\/+$/, '')}/api/open/itemcode/events`,
        body,
        {
          headers: {
            'Content-Type': 'application/json',
            'X-App-Id': row.targetAppId,
            'X-Timestamp': timestamp,
            'X-Nonce': nonce,
            'X-Sign': sign,
          },
          timeout: DELIVER_TIMEOUT_MS,
          // 保持 body 原样字符串,保证签名与请求体逐字节一致
          transformRequest: [data => data],
        }
      );
      if (res.status >= 200 && res.status < 300) {
        await this.outboxEntity.update(
          { id: row.id },
          { status: OUTBOX_STATUS.DELIVERED, lastError: null }
        );
        return true;
      }
      throw new Error(`目标商城返回 HTTP ${res.status}`);
    } catch (e: any) {
      const errMsg: Record<string, any> = {
        message: String(e?.message || e),
        status: e?.response?.status,
        body:
          typeof e?.response?.data === 'string'
            ? (e.response.data as string).slice(0, 500)
            : e?.response?.data,
      };
      const retryCount = row.retryCount + 1;
      if (retryCount >= MAX_RETRY) {
        await this.outboxEntity.update(
          { id: row.id },
          {
            status: OUTBOX_STATUS.DEAD,
            retryCount,
            lastError: errMsg,
          }
        );
        this.logger.error(
          `[事件发件箱] 事件 ${row.eventId} 连续失败 ${retryCount} 次,置死信:${errMsg.message}`
        );
      } else {
        // 指数退避:1/2/4…分钟,上限 1 小时
        const backoffMinutes = Math.min(Math.pow(2, retryCount - 1), 60);
        await this.outboxEntity.update(
          { id: row.id },
          {
            retryCount,
            nextRetryTime: new Date(Date.now() + backoffMinutes * 60 * 1000),
            lastError: errMsg,
          }
        );
      }
      return false;
    }
  }

  /**
   * 死信重发:重置为待投递并清零计数(新一轮退避)
   */
  async redeliver(eventId: string): Promise<void> {
    const row = await this.outboxEntity.findOneBy({ eventId });
    if (!row) {
      throw new Error(`事件 ${eventId} 不存在`);
    }
    if (row.status === OUTBOX_STATUS.DELIVERED) {
      return; // 已投递的保持幂等,不再重发
    }
    await this.outboxEntity.update(
      { id: row.id },
      {
        status: OUTBOX_STATUS.PENDING,
        retryCount: 0,
        nextRetryTime: new Date(),
      }
    );
  }

  /**
   * 品牌 → 美丽俱乐部凭据 appId(remark 含"美丽俱乐部"的启用凭据,
   * 品牌白名单含该品牌或 '*';60 秒缓存)
   */
  private async resolveTargetAppId(brandId: number): Promise<string | null> {
    const hit = this.brandTargetCache.get(brandId);
    if (hit && hit.expireAt > Date.now()) {
      return hit.appId;
    }
    const rows = await this.credentialEntity.find({
      where: { status: 1 },
    });
    // 对象条件不支持 LIKE,启用凭据一次取回后内存过滤备注
    const candidates = rows.filter(e =>
      (e.remark || '').includes('美丽俱乐部')
    );
    const match = candidates.find(
      e =>
        (e.brandIds || []).includes('*') ||
        (e.brandIds || []).includes(String(brandId))
    );
    const appId = match?.appId || null;
    this.brandTargetCache.set(brandId, {
      appId,
      expireAt: Date.now() + MallOutboxService.CREDENTIAL_TTL_MS,
    });
    return appId;
  }
}
