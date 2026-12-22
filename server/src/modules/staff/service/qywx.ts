import { BaseService, CoolCommException } from '@cool-midway/core';
import { Inject, ILogger, Logger, Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import axios from 'axios';
import * as crypto from 'crypto';
import { Repository } from 'typeorm';
import { BrandConfEntity } from '../../brand/entity/conf';
import { OpenAppCredentialEntity } from '../../mall/entity/credential';
import { computeOpenSign } from '../../mall/service/sign';
import {
  MALL_NOTIFY_ENDPOINTS,
  StaffWecomSessionQuerySchema,
  StaffWecomSessionResponseSchema,
} from '../../mall/open_mall_contract';
import { StaffStaffEntity } from '../entity/staff';
import { isStaging } from '../../../comm/env';

/**
 * 企业微信登录未绑定员工账号业务码（不签发 token，前端据此回落原登录方式）
 */
export const QYWX_NOT_BOUND = 'QYWX_NOT_BOUND';

/**
 * 企业微信登录不可用（meiliclub 未配置/不可达/返回异常）：
 * 独立异常类型供上层识别并回落微信或账号密码登录，不让登录整体 500
 */
export class StaffQywxUnavailableError extends CoolCommException {
  constructor(message = '企业微信登录不可用，请使用微信或账号密码登录') {
    super(message);
  }
}

/** 单次外呼超时（5–10 秒，登录链路不能被慢上游拖住） */
const WECOM_SESSION_TIMEOUT_MS = 8000;

/** 凭据 + 商城地址缓存时长（60 秒，同 outbox/ticket 口径） */
const TARGET_CACHE_TTL_MS = 60 * 1000;

interface WecomTarget {
  appId: string;
  appSecret: string;
  mallBaseUrl: string;
}

/**
 * 员工端企业微信登录（wx.qy.login -> meiliclub 开放查询 staff_wecom_session -> userid）
 *
 * 流程：小程序在企微内调 wx.qy.login 得 code -> 本服务用开放通道签名协议
 * 调 meiliclub POST /api/open/staff/wecom-session 换企微成员 userid
 * （企微凭据与 qyapi 调用统一收在美丽俱乐部，mono 不再持有企微配置）。
 *
 * 出站签名与凭据沿用开放通道现有口径：open_app_credential（备注含美丽俱乐部、启用）
 * 取 appId/appSecret，brand_conf.mallBaseUrl 作基底地址，签名算法同
 * mall/service/sign.ts 的 computeOpenSign；rawBody 即发送的 JSON 原文。
 */
@Provide()
export class StaffQywxService extends BaseService {
  @InjectEntityModel(OpenAppCredentialEntity)
  credentialEntity: Repository<OpenAppCredentialEntity>;

  @InjectEntityModel(BrandConfEntity)
  brandConfEntity: Repository<BrandConfEntity>;

  @InjectEntityModel(StaffStaffEntity)
  staffStaffEntity: Repository<StaffStaffEntity>;

  @Logger()
  logger: ILogger;

  /**
   * code -> userid 短期缓存：qywx 登录接口换过一次的 code 是一次性的，
   * 原登录接口携带同一 qywxCode 做绑定时直接复用结果，避免重复消费失败。
   */
  private codeCache = new Map<string, { userId: string; expireAt: number }>();
  private static CODE_CACHE_TTL_MS = 5 * 60 * 1000;

  /** 凭据 + 美丽俱乐部地址缓存（60 秒，避免每次登录查库） */
  private targetCache: { target: WecomTarget | null; expireAt: number } | null =
    null;

  /**
   * 解析出呼目标：美丽俱乐部启用的开放通道凭据 + 品牌配置里的 mallBaseUrl。
   * 登录发生在用户身份确认之前，没有品牌上下文：优先按凭据 brandIds 里第一个
   * 具体品牌匹配 brand_conf，匹配不到（如 '*' 通配）取 mallBaseUrl 最小的有效品牌配置。
   * 任一缺失返回 null（fail-closed，不发起外呼）。
   */
  async resolveTarget(): Promise<WecomTarget | null> {
    const now = Date.now();
    if (this.targetCache && this.targetCache.expireAt > now) {
      return this.targetCache.target;
    }
    const credentialRows = await this.credentialEntity.find({
      where: { status: 1 },
    });
    // simple-array 无法用 LIKE，启用凭据一次取回后内存过滤备注（同 outbox）
    const credentials = (credentialRows || []).filter(e =>
      (e.remark || '').includes('美丽俱乐部')
    );
    const confRows = (await this.brandConfEntity.find()) || [];
    const withUrl = confRows
      .map(conf => ({
        brandId: Number(conf.brandId),
        url: String(conf.mallBaseUrl || '')
          .trim()
          .replace(/\/+$/, ''),
      }))
      .filter(item => item.url)
      .sort((a, b) => a.brandId - b.brandId);

    let target: WecomTarget | null = null;
    for (const cred of credentials) {
      const brandIds = (cred.brandIds || []).filter(Boolean);
      const concreteBrandIds = brandIds
        .filter(id => id !== '*')
        .map(id => Number(id))
        .filter(id => Number.isFinite(id) && id > 0);
      const conf =
        withUrl.find(item => concreteBrandIds.includes(item.brandId)) ||
        withUrl[0];
      if (conf) {
        target = {
          appId: cred.appId,
          appSecret: cred.appSecret,
          mallBaseUrl: conf.url,
        };
        break;
      }
    }
    this.targetCache = {
      target,
      expireAt: now + TARGET_CACHE_TTL_MS,
    };
    return target;
  }

  /**
   * 用小程序 code 换企微成员 userid（优先命中短期缓存）
   */
  async code2UserId(code: string): Promise<string> {
    if (!code) {
      throw new CoolCommException('缺少企业微信登录凭证');
    }
    const hit = this.codeCache.get(code);
    if (hit && hit.expireAt > Date.now()) {
      return hit.userId;
    }
    const parsedQuery = StaffWecomSessionQuerySchema.safeParse({ code });
    if (!parsedQuery.success) {
      throw new CoolCommException('企业微信登录凭证不合法');
    }
    const target = await this.resolveTarget();
    if (!target) {
      this.logger.warn(
        '企业微信登录不可用：未配置美丽俱乐部开放通道凭据或 mallBaseUrl'
      );
      throw new StaffQywxUnavailableError();
    }
    // 线上测试环境不得把数据带出系统：不发起外呼，模拟失败由上层回落原登录
    if (isStaging()) {
      this.logger.info(
        '[企微登录] staging 已拦截真实外发，未请求 staff_wecom_session'
      );
      throw new StaffQywxUnavailableError();
    }

    try {
      const rawBody = JSON.stringify(parsedQuery.data);
      const timestamp = String(Math.floor(Date.now() / 1000));
      const nonce = crypto.randomUUID().replace(/-/g, '');
      const sign = computeOpenSign(
        target.appSecret,
        target.appId,
        timestamp,
        nonce,
        rawBody
      );
      const url = `${target.mallBaseUrl}${MALL_NOTIFY_ENDPOINTS.staffWecomSession}`;
      const res = await axios.post(url, rawBody, {
        headers: {
          'Content-Type': 'application/json',
          'X-App-Id': target.appId,
          'X-Timestamp': timestamp,
          'X-Nonce': nonce,
          'X-Sign': sign,
          'X-Request-Id': crypto.randomUUID(),
        },
        timeout: WECOM_SESSION_TIMEOUT_MS,
        // 保持 body 原样字符串，保证签名与请求体逐字节一致
        transformRequest: [(data: any) => data],
      });
      const userId = this.parseWecomSession(res?.data);
      this.cacheCode(code, userId);
      return userId;
    } catch (err: any) {
      const status = err?.response?.status;
      const message = err?.response?.data?.message;
      this.logger.warn(
        `企业微信登录换取 userid 失败: 上游 ${status ?? '无响应'} ${
          JSON.stringify(err?.response?.data)?.slice(0, 200) ?? ''
        } ${err?.message || err}`
      );
      // 统一转成可识别业务异常（非 500），上层回落原登录方式
      if (err instanceof StaffQywxUnavailableError) {
        throw err;
      }
      throw new StaffQywxUnavailableError(
        typeof message === 'string' && message
          ? `企业微信登录不可用：${message}`
          : undefined
      );
    }
  }

  /**
   * 解析 staff_wecom_session 响应（{ userid }）。
   * 美丽俱乐部有全局响应包装 { success, statusCode, data: { userid } }，
   * 兼容裸 { userid } 形状（同 staff/service/voice.ts）。
   */
  parseWecomSession(data: any): string {
    const rawUserId = data?.data?.userid ?? data?.userid;
    const parsed = StaffWecomSessionResponseSchema.safeParse({
      userid: rawUserId,
    });
    if (!parsed.success) {
      throw new CoolCommException(
        `企业微信登录失败：${data?.message || '获取企业微信身份失败'}`
      );
    }
    return parsed.data.userid;
  }

  /**
   * 记录 code -> userid 缓存，顺带清理过期项防止长期驻留
   */
  cacheCode(code: string, userId: string) {
    const now = Date.now();
    if (this.codeCache.size > 2000) {
      for (const [key, item] of this.codeCache) {
        if (item.expireAt <= now) {
          this.codeCache.delete(key);
        }
      }
    }
    this.codeCache.set(code, {
      userId,
      expireAt: now + StaffQywxService.CODE_CACHE_TTL_MS,
    });
  }

  /**
   * 原登录（微信 code / 账号密码）携带 qywxCode 时顺手绑定：
   * 换 userid 失败只记日志，不影响正常登录
   */
  async bindStaff(staffUserId: number, qywxCode?: string): Promise<void> {
    if (!qywxCode || !staffUserId) {
      return;
    }
    try {
      const userId = await this.code2UserId(qywxCode);
      await this.saveStaffQywxUserId(staffUserId, userId);
    } catch (err) {
      this.logger.warn(
        `员工 ${staffUserId} 绑定企业微信失败: ${err?.message || err}`
      );
    }
  }

  /**
   * 写入员工行 qywxUserId
   */
  async saveStaffQywxUserId(staffUserId: number, userId: string) {
    await this.staffStaffEntity.update(
      { id: staffUserId },
      { qywxUserId: userId }
    );
  }
}
