import { Provide, Inject, Logger } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ILogger } from '@midwayjs/logger';
import { OpenMallQueryLogEntity } from '../../entity/open_query_log';
import {
  OpenCredential,
  brandAllowed,
  openError,
  parseOpenInput,
} from '../../open_error';
import {
  NotifyStaffWecomRequestSchema,
  NotifyStaffWecomResponse,
} from '../../open_mall_contract';
import { GroupWecomService } from '../../../staff/service/wecom_client';
import { maskWecomUserId } from './staff';

/**
 * 开放通道统一员工企微通知推送服务
 *
 * 路由：POST /open/mall/notify/staff-wecom
 * 鉴权：开放通道 HMAC 签名中间件 + controller 入口 requireScope('write:staff_notify')；
 *   若传 brandId 且凭据 brandIds 不含 '*' 则校验 brandAllowed，不通过抛 403 BRAND_MISMATCH。
 * 投递：staging 默认允许真实发消息；仅 STAFF_WECOM_NOTIFY_DRY_RUN === 'true' 时拦截并返回 { status: 'SENT' }。
 * 审计：写 open_mall_query_log（queryType = 'notify_staff_wecom'），
 *   query 仅记脱敏 wecomUserId / brandId / brandName / msgType / title / status / dedupeKey，
 *   不记完整 body / avatarUrl。
 */
@Provide()
export class MallOpenNotifyService {
  @InjectEntityModel(OpenMallQueryLogEntity)
  openMallQueryLogEntity: Repository<OpenMallQueryLogEntity>;

  @Inject()
  groupWecomService: GroupWecomService;

  @Logger()
  logger: ILogger;

  /**
   * POST /open/mall/notify/staff-wecom
   */
  async sendStaffWecom(
    rawParams: unknown,
    credential: OpenCredential
  ): Promise<NotifyStaffWecomResponse> {
    const start = Date.now();
    const raw: any =
      rawParams && typeof rawParams === 'object' && !Array.isArray(rawParams)
        ? (rawParams as any)
        : {};
    const audit = {
      wecomUserId: typeof raw.wecomUserId === 'string' ? raw.wecomUserId : '',
      brandId: Number.isFinite(Number(raw.brandId))
        ? Number(raw.brandId)
        : null,
      brandName: typeof raw.brandName === 'string' ? raw.brandName : null,
      msgType: typeof raw.msgType === 'string' ? raw.msgType : 'template_card',
      title: typeof raw.title === 'string' ? raw.title : '',
      dedupeKey: typeof raw.dedupeKey === 'string' ? raw.dedupeKey : null,
    };

    let response: NotifyStaffWecomResponse | null = null;
    let result = 'INTERNAL_ERROR';
    let rowCount = 0;

    try {
      const input = parseOpenInput(NotifyStaffWecomRequestSchema, rawParams);
      audit.wecomUserId = input.wecomUserId;
      audit.brandId = input.brandId ?? null;
      audit.brandName = input.brandName ?? null;
      audit.msgType = input.msgType;
      audit.title = input.title;
      audit.dedupeKey = input.dedupeKey ?? null;

      if (
        input.brandId !== undefined &&
        !credential.brandIds?.includes('*') &&
        !brandAllowed(credential.brandIds, input.brandId)
      ) {
        throw openError(403, 'BRAND_MISMATCH', '凭据无此品牌权限');
      }

      if (process.env.STAFF_WECOM_NOTIFY_DRY_RUN === 'true') {
        this.logger?.info?.(
          `[dry-run] 已拦截员工企微通知推送 wecomUserId=${maskWecomUserId(
            input.wecomUserId
          )} brandId=${input.brandId ?? '-'} brandName=${
            input.brandName ?? '-'
          } title=${input.title} dedupeKey=${input.dedupeKey ?? '-'}`
        );
        response = { status: 'SENT' };
        result = 'SENT';
        rowCount = 1;
        return response;
      }

      const sendRes = await this.groupWecomService.sendStaffMessage({
        wecomUserId: input.wecomUserId,
        msgType: input.msgType,
        title: input.title,
        body: input.body,
        appid: input.appid,
        page: input.page,
        brandName: input.brandName,
        avatarUrl: input.avatarUrl,
      });

      response = sendRes.error
        ? { status: sendRes.status, error: sendRes.error.slice(0, 500) }
        : { status: sendRes.status };
      result = response.status;
      rowCount = response.status === 'SENT' ? 1 : 0;
      return response;
    } catch (e: any) {
      result = e?.code || 'INTERNAL_ERROR';
      throw e;
    } finally {
      await this.writeAudit({
        credential,
        queryType: 'notify_staff_wecom',
        query: {
          wecomUserId: maskWecomUserId(audit.wecomUserId),
          brandId: audit.brandId,
          brandName: audit.brandName,
          msgType: audit.msgType,
          title: audit.title,
          status: response?.status ?? null,
          dedupeKey: audit.dedupeKey,
        },
        rowCount,
        start,
        result,
      });
    }
  }

  private async writeAudit(entry: {
    credential: OpenCredential;
    queryType: 'notify_staff_wecom';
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
          ...entry.query,
          result: entry.result,
          rowCount: entry.rowCount,
          costMs,
        })}`
      );
    } catch {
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
    } catch {
      // ignore
    }
  }
}
