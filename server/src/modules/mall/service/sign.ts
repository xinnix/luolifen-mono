import { Provide, Inject, Logger, Scope, ScopeEnum } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { ILogger } from '@midwayjs/logger';
import {
  buildSignaturePayload,
  SIGN_TIMESTAMP_WINDOW_SECONDS,
} from '../open_mall_contract';
import { OpenAppNonceEntity } from '../entity/nonce';
import { MallCredentialService } from './credential';
import { OpenCredential } from '../open_error';

// ============================================
// 纯函数（契约 §1 签名算法，供单测与中间件复用）
// ============================================

/**
 * SHA256 hex 小写；rawBody 为空（GET）时对空串取哈希
 */
export function sha256Hex(data: string): string {
  return crypto
    .createHash('sha256')
    .update(data ?? '', 'utf8')
    .digest('hex');
}

/**
 * X-Sign = HMAC_SHA256(secret, appId + "\n" + timestamp + "\n" + nonce + "\n" + SHA256(rawBody))，hex 小写
 */
export function computeOpenSign(
  secret: string,
  appId: string,
  timestamp: string,
  nonce: string,
  rawBody: string
): string {
  const payload = buildSignaturePayload(
    appId,
    timestamp,
    nonce,
    sha256Hex(rawBody)
  );
  return crypto
    .createHmac('sha256', secret)
    .update(payload, 'utf8')
    .digest('hex');
}

/**
 * 常数时间比较验签；收到串先归一小写，长度不等直接失败（timingSafeEqual 会抛错）
 */
export function verifyOpenSign(
  secret: string,
  appId: string,
  timestamp: string,
  nonce: string,
  rawBody: string,
  receivedSign: string
): boolean {
  if (!receivedSign) return false;
  const expected = Buffer.from(
    computeOpenSign(secret, appId, timestamp, nonce, rawBody),
    'utf8'
  );
  const received = Buffer.from(receivedSign.toLowerCase(), 'utf8');
  if (expected.length !== received.length) return false;
  return crypto.timingSafeEqual(expected, received);
}

/**
 * 时间戳窗口校验：unix 秒，±5 分钟
 */
export function isTimestampInWindow(
  timestamp: string,
  nowSec = Math.floor(Date.now() / 1000),
  windowSeconds = SIGN_TIMESTAMP_WINDOW_SECONDS
): boolean {
  if (!/^\d{1,12}$/.test(timestamp)) return false;
  return Math.abs(nowSec - Number(timestamp)) <= windowSeconds;
}

// ============================================
// 验签编排（凭据缓存 → 时间窗 → HMAC → nonce 防重放）
// ============================================

// 判别用 kind 字符串字面量：本项目 tsconfig 未开 strictNullChecks，
// 布尔字面量判别联合在 TS 5.8 下不收窄
export type SignVerifyResult =
  | { kind: 'ok'; credential: OpenCredential }
  | { kind: 'error'; status: number; code: string; message: string };

/**
 * 开放通道验签服务
 * 单例中间件注入：降级为单例可用（内部只用 midwayCache 与仓储，无请求态字段）
 */
@Provide()
@Scope(ScopeEnum.Request, { allowDowngrade: true })
export class MallSignService {
  @Inject()
  mallCredentialService: MallCredentialService;

  @InjectEntityModel(OpenAppNonceEntity)
  openAppNonceEntity: Repository<OpenAppNonceEntity>;

  @Logger()
  logger: ILogger;

  /**
   * 校验签名请求头。失败返回结构化结果（不抛异常），
   * 调用方（中间件/open controller）直写契约错误体。
   */
  async verifyRequest(ctx: {
    get: (key: string) => string;
    request?: { rawBody?: string };
  }): Promise<SignVerifyResult> {
    const fail = (
      status: number,
      code: string,
      message: string
    ): SignVerifyResult => ({ kind: 'error', status, code, message });

    const appId = ctx.get('x-app-id');
    const timestamp = ctx.get('x-timestamp');
    const nonce = ctx.get('x-nonce');
    const sign = ctx.get('x-sign');
    if (!appId || !timestamp || !nonce || !sign) {
      return fail(401, 'SIGN_INVALID', '缺少签名请求头');
    }

    // 凭据（60s 缓存）；禁用凭据按未知处理，不泄露存在性差异
    const credential = await this.mallCredentialService.getCachedCredential(
      appId
    );
    if (!credential || credential.status !== 1) {
      return fail(401, 'UNKNOWN_APP_ID', '凭据不存在或已禁用');
    }

    // 时间窗
    if (!isTimestampInWindow(timestamp)) {
      return fail(401, 'SIGN_EXPIRED', '时间戳超出允许窗口');
    }
    if (nonce.length > 64) {
      return fail(401, 'SIGN_INVALID', 'nonce 不合法');
    }

    // HMAC 验签：rawBody 缺失（GET/无 body）按空串处理，与契约一致
    const rawBody =
      typeof ctx.request?.rawBody === 'string' ? ctx.request.rawBody : '';
    if (
      !verifyOpenSign(
        credential.appSecret,
        appId,
        timestamp,
        nonce,
        rawBody,
        sign
      )
    ) {
      return fail(401, 'SIGN_INVALID', '签名不匹配');
    }

    // 防重放：唯一索引冲突即重复。先验签后插 nonce，垃圾请求无法消耗 nonce 空间
    try {
      await this.openAppNonceEntity.insert({ appId, nonce });
    } catch (e: any) {
      const dup =
        e?.code === 'ER_DUP_ENTRY' ||
        e?.errno === 1062 ||
        /duplicate/i.test(String(e?.message ?? ''));
      if (dup) {
        return fail(401, 'NONCE_REUSED', 'nonce 已被使用');
      }
      throw e;
    }

    this.logger.debug(
      `[开放通道] 验签通过 appId=${appId} brandIds=${credential.brandIds} scopes=${credential.scopes}`
    );
    return {
      kind: 'ok',
      credential: {
        appId: credential.appId,
        // simple-array 空串读出为 ['']，统一清洗为 []（fail-closed：空即无授权）
        brandIds: (credential.brandIds ?? []).filter(Boolean),
        scopes: (credential.scopes ?? []).filter(Boolean),
        credentialId: credential.id,
      },
    };
  }
}
