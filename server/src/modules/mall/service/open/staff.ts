import { Provide, Inject, Logger } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ILogger } from '@midwayjs/logger';
import { OpenMallQueryLogEntity } from '../../entity/open_query_log';
import { OpenCredential, openError } from '../../open_error';
import {
  StaffBindWecomIdentityRequestSchema,
  StaffBindWecomIdentityResponse,
  WecomBindMatchedBy,
  WecomBindReason,
} from '../../open_mall_contract';
import { StaffLoginService } from '../../../staff/service/login';
import { maskPhone } from '../../../base/person_backfill';

/**
 * 员工企微身份绑定写回（开放通道写接口）
 *
 * 路由：POST /open/mall/staff/bind_wecom_identity
 * 鉴权：开放通道签名中间件（/open/mall/* 强制验签）+ controller 入口
 *   requireScope('write:person_bind')；无员工操作人，范围恒等于凭据本身。
 * 业务：企微 OAuth2 授权与本地匹配在 meiliclub 完成，匹配后把
 *   wecomUserId + 规范化手机号（及可选专家/美导线索）写回 mono 人员主档：
 *   复用 StaffLoginService.claimWecomIdentity 完成匹配、幂等绑定与员工行落库。
 * 错误语义：
 *   - 请求体校验失败/手机号不合法 → HTTP 200 { ok:false, reason:'INVALID_INPUT' }；
 *   - 其他业务失败 → HTTP 200 { ok:false, reason }（枚举见契约）；
 *   - 未预期异常 → openError(500,'INTERNAL_ERROR') 由 controller 直写契约错误体。
 * 审计：复用 open_mall_query_log（queryType=staff_bind_wecom_identity），
 *   query 中只记脱敏后的 wecomUserId / 手机号与匹配方式/结果，不记明文手机号。
 */
@Provide()
export class MallOpenStaffService {
  @InjectEntityModel(OpenMallQueryLogEntity)
  openMallQueryLogEntity: Repository<OpenMallQueryLogEntity>;

  @Inject()
  staffLoginService: StaffLoginService;

  @Logger()
  logger: ILogger;

  /**
   * POST /open/mall/staff/bind_wecom_identity
   */
  async bindWecomIdentity(
    rawParams: unknown,
    credential: OpenCredential
  ): Promise<StaffBindWecomIdentityResponse> {
    const start = Date.now();
    const raw: any =
      rawParams && typeof rawParams === 'object' && !Array.isArray(rawParams)
        ? (rawParams as any)
        : {};
    const audit = {
      wecomUserId: typeof raw.wecomUserId === 'string' ? raw.wecomUserId : '',
      mobile: typeof raw.mobile === 'string' ? raw.mobile : '',
      matchedExpertId: Number.isFinite(Number(raw.matchedExpertId))
        ? Number(raw.matchedExpertId)
        : null,
      matchedGuideId: Number.isFinite(Number(raw.matchedGuideId))
        ? Number(raw.matchedGuideId)
        : null,
    };

    let response: StaffBindWecomIdentityResponse = {
      ok: false,
      reason: 'INVALID_INPUT',
    };
    let result = 'INVALID_INPUT';
    let rowCount = 0;
    try {
      const parsed = StaffBindWecomIdentityRequestSchema.safeParse(rawParams);
      if (!parsed.success) {
        this.logger?.warn?.(
          `[开放通道] 企微身份绑定入参不合法: ${
            parsed.error.issues[0]?.message || 'invalid input'
          }`
        );
        return response;
      }
      const q = parsed.data;
      audit.wecomUserId = q.wecomUserId;
      audit.mobile = q.mobile;
      audit.matchedExpertId = q.matchedExpertId ?? null;
      audit.matchedGuideId = q.matchedGuideId ?? null;

      const claim: any = await this.staffLoginService.claimWecomIdentity(
        q.wecomUserId,
        q.mobile,
        {
          matchedExpertId: q.matchedExpertId,
          matchedGuideId: q.matchedGuideId,
        }
      );

      if (claim.ok) {
        response = {
          ok: true,
          personId: Number(claim.personId),
          staffId: Number(claim.staff.id),
          matchedBy: claim.matchedBy as WecomBindMatchedBy,
        };
        result = 'OK';
        rowCount = 1;
      } else if (claim.reason === 'UPSTREAM_ERROR') {
        throw openError(
          500,
          'INTERNAL_ERROR',
          '企微身份绑定处理失败，请稍后重试'
        );
      } else if (claim.reason === 'NO_MOBILE') {
        response = { ok: false, reason: 'INVALID_INPUT' };
        result = 'INVALID_INPUT';
      } else {
        const reason = claim.reason as WecomBindReason;
        response = { ok: false, reason };
        result = reason;
      }
      return response;
    } catch (e: any) {
      result = e?.code || 'INTERNAL_ERROR';
      throw e;
    } finally {
      await this.writeAudit({
        credential,
        queryType: 'staff_bind_wecom_identity',
        query: {
          wecomUserId: maskWecomUserId(audit.wecomUserId),
          mobile: audit.mobile ? maskPhone(audit.mobile) : '',
          matchedExpertId: audit.matchedExpertId,
          matchedGuideId: audit.matchedGuideId,
          matchedBy: response.matchedBy ?? null,
          reason: response.reason ?? null,
        },
        rowCount,
        start,
        result,
      });
    }
  }

  /**
   * 写操作审计：落 open_mall_query_log 并同步 logger.info 结构化行；
   * 审计写失败不阻塞主流程。query 仅含脱敏字段，不含明文 wecomUserId/手机号。
   */
  private async writeAudit(entry: {
    credential: OpenCredential;
    queryType: 'staff_bind_wecom_identity';
    query: Record<string, any>;
    rowCount: number;
    start: number;
    result: string;
  }): Promise<void> {
    const costMs = Date.now() - entry.start;
    try {
      this.logger?.info?.(
        `[开放通道审计] ${JSON.stringify({
          queryType: entry.queryType,
          appId: entry.credential?.appId,
          credentialId: entry.credential?.credentialId,
          wecomUserId: entry.query.wecomUserId,
          mobile: entry.query.mobile,
          matchedExpertId: entry.query.matchedExpertId,
          matchedGuideId: entry.query.matchedGuideId,
          matchedBy: entry.query.matchedBy,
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
        credentialId: entry.credential?.credentialId,
        appId: entry.credential?.appId,
        adminUserId: null,
        staffUserId: null,
        queryType: entry.queryType,
        scopeType: null,
        query: entry.query,
        rowCount: entry.rowCount,
        costMs,
        result: entry.result,
      });
    } catch (e) {
      // ignore
    }
  }
}

/**
 * 企微 userid 脱敏（审计/日志用）：保留首尾少量字符，中间打码
 */
export function maskWecomUserId(raw: any): string {
  const s = String(raw ?? '').trim();
  if (!s) {
    return '';
  }
  if (s.length <= 2) {
    return '***';
  }
  if (s.length <= 6) {
    return `${s[0]}***${s[s.length - 1]}`;
  }
  return `${s.slice(0, 2)}***${s.slice(-2)}`;
}
