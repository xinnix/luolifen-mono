import { BaseService, CoolCommException } from '@cool-midway/core';
import { Config, Inject, ILogger, Logger, Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import * as jwt from 'jsonwebtoken';
import { Repository } from 'typeorm';
import { StaffStaffEntity } from '../entity/staff';
import { BasePersonService } from '../../base/service/person';
import { normalizePhone } from '../../base/person_backfill';
import {
  GroupWecomService,
  WecomApiError,
  WecomNotConfiguredError,
} from './wecom_client';

/**
 * 企业微信登录未绑定员工账号业务码（不签发 token，前端据此回落原登录方式）
 */
export const QYWX_NOT_BOUND = 'QYWX_NOT_BOUND';

/** 短时绑定令牌用途标记（防止被员工登录 token 等其他分支复用） */
export const QYWX_BIND_TOKEN_PURPOSE = 'staff-qywx-bind';
/** 短时绑定令牌有效期（10 分钟） */
export const QYWX_BIND_TOKEN_TTL_SECONDS = 10 * 60;

export interface QywxSessionResult {
  userId: string;
  /** 企微通讯录手机号（规范化 11 位；上游未返回/不合法为 null） */
  mobile: string | null;
}

export interface QywxBindTokenPayload {
  userid: string;
  mobile: string | null;
}

/** 环境变量布尔解析：1/true/yes/on 视为真 */
function parseEnvFlag(raw: any): boolean {
  return ['1', 'true', 'yes', 'on'].includes(
    String(raw ?? '')
      .trim()
      .toLowerCase()
  );
}

/**
 * 企业微信登录不可用（集团企微未配置/不可达/返回异常）：
 * 独立异常类型供上层识别并回落微信或账号密码登录，不让登录整体 500
 */
export class StaffQywxUnavailableError extends CoolCommException {
  constructor(message = '企业微信登录不可用，请使用微信或账号密码登录') {
    super(message);
  }
}

/** 常见企微 jscode2session 错误码 → 可读业务提示（避免透出原始 code 或内部细节） */
const QYWX_LOGIN_ERROR_MESSAGES: Record<number, string> = {
  40001: '企业微信应用凭据无效，请联系管理员',
  40013: '企业微信 CorpID 无效，请联系管理员',
  40029: '企业微信登录凭证无效或已过期，请重试',
  40163: '企业微信登录凭证已被使用，请重试',
  60020: '企业微信可信 IP 校验未通过，请联系管理员',
};

/**
 * 员工端企业微信登录服务（wx.qy.login → GroupWecomService → userid + 可选手机号）
 *
 * 1+N 分层架构下，集团员工自建应用归 luolifen-mono：
 * 小程序在企微内调 wx.qy.login 得 code → 本服务直调 GroupWecomService.jscode2session
 * 换取成员 userid，并 best-effort 查通讯录手机号用于无感认领。
 */
@Provide()
export class StaffQywxService extends BaseService {
  @Inject()
  groupWecomService: GroupWecomService;

  @InjectEntityModel(StaffStaffEntity)
  staffStaffEntity: Repository<StaffStaffEntity>;

  @Inject()
  basePersonService: BasePersonService;

  @Config('module.staff.jwt')
  jwtConfig;

  @Config('module.staff.qywx')
  qywxConfig;

  @Logger()
  logger: ILogger;

  /**
   * code -> { userid, mobile } 短期缓存：qywx 登录接口换过一次的 code 是一次性的，
   * 登录与绑定链路可复用本次解析结果；不重新消费 qyapi。
   */
  private codeCache = new Map<
    string,
    { userId: string; mobile: string | null; expireAt: number }
  >();
  private static CODE_CACHE_TTL_MS = 5 * 60 * 1000;

  /**
   * 用小程序 code 换企微成员 userid（优先命中短期缓存）
   */
  async code2UserId(code: string): Promise<string> {
    const session = await this.code2Session(code);
    return session.userId;
  }

  /**
   * 用小程序 code 换企微成员 userid + 可选通讯录手机号（优先命中短期缓存）
   */
  async code2Session(code: string): Promise<QywxSessionResult> {
    const trimmed = typeof code === 'string' ? code.trim() : '';
    if (!trimmed) {
      throw new CoolCommException('缺少企业微信登录凭证');
    }
    if (trimmed.length > 512) {
      throw new CoolCommException('企业微信登录凭证不合法');
    }
    const hit = this.codeCache.get(trimmed);
    if (hit && hit.expireAt > Date.now()) {
      return { userId: hit.userId, mobile: hit.mobile || null };
    }

    let userid: string;
    try {
      const session = await this.groupWecomService.jscode2session(trimmed);
      userid = typeof session?.userid === 'string' ? session.userid.trim() : '';
      if (!userid) {
        throw new StaffQywxUnavailableError(
          '企业微信登录不可用：未获取到成员身份'
        );
      }
    } catch (err: any) {
      if (err instanceof StaffQywxUnavailableError) {
        throw err;
      }
      if (err instanceof WecomNotConfiguredError) {
        this.logger?.warn?.('企业微信登录不可用：集团企业微信应用凭据未配置');
        throw new StaffQywxUnavailableError();
      }
      if (err instanceof WecomApiError) {
        this.logger?.warn?.(
          `企业微信登录 jscode2session 失败: errcode=${err.errcode}`
        );
        const mapped = QYWX_LOGIN_ERROR_MESSAGES[err.errcode];
        throw new StaffQywxUnavailableError(
          mapped
            ? `企业微信登录不可用：${mapped}`
            : `企业微信登录不可用（errcode=${err.errcode}）`
        );
      }
      this.logger?.warn?.(
        `企业微信登录换取 userid 异常: ${err?.name || 'Error'}`
      );
      throw new StaffQywxUnavailableError();
    }

    let mobile: string | null = null;
    try {
      const rawMobile = await this.groupWecomService.getMemberMobile(userid);
      mobile = normalizePhone(rawMobile) || null;
    } catch (err: any) {
      this.logger?.warn?.(
        `获取企微成员手机号失败（不阻断登录）userid=${userid}: ${
          err?.message || err
        }`
      );
      mobile = null;
    }

    this.cacheCode(trimmed, userid, mobile);
    return { userId: userid, mobile };
  }

  /**
   * 刷新员工端小程序企微会话：校验 code 非空与长度上限后经 code2Session
   * （→ GroupWecomService.jscode2session）建立/刷新 session_key，
   * 供 wx.qy.openEnterpriseChat / getCurExternalContact 使用。
   * 不签发员工 token；严禁将 code / session_key 写入日志或落库。
   */
  async refreshSession(code: string): Promise<{ ok: true; userid: string }> {
    const session = await this.code2Session(code);
    return { ok: true, userid: session.userId };
  }

  /** 企微 OAuth 授权页开关（STAFF_QYWX_OAUTH_ENABLED，默认关闭） */
  isWecomOAuthEnabled(): boolean {
    const cfg = (this as any).qywxConfig;
    if (cfg && typeof cfg === 'object' && 'oauthEnabled' in cfg) {
      return !!cfg.oauthEnabled;
    }
    return parseEnvFlag(process.env.STAFF_QYWX_OAUTH_ENABLED);
  }

  /**
   * 记录 code -> { userid, mobile } 缓存，顺带清理过期项防止长期驻留
   */
  cacheCode(code: string, userId: string, mobile: string | null = null) {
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
      mobile: mobile || null,
      expireAt: now + StaffQywxService.CODE_CACHE_TTL_MS,
    });
  }

  private getJwtSecret(): string {
    return this.jwtConfig?.secret || 'luolifen-staff-jwt-secret';
  }

  /**
   * 签发短时 bindToken（初始登录未绑定后，微信/账号登录携带它完成企微绑定，
   * 替代跨请求复用一次性 qywxCode）
   */
  createBindToken(userid: string, mobile?: string | null): string {
    const payload: any = {
      purpose: QYWX_BIND_TOKEN_PURPOSE,
      userid: String(userid || '').trim(),
    };
    const normalizedMobile = normalizePhone(mobile);
    if (normalizedMobile) {
      payload.mobile = normalizedMobile;
    }
    return jwt.sign(payload, this.getJwtSecret(), {
      expiresIn: QYWX_BIND_TOKEN_TTL_SECONDS,
    });
  }

  /**
   * 校验 bindToken：验签 + 过期 + 用途标记 + userid 非空；失败返回 null
   */
  verifyBindToken(token?: string): QywxBindTokenPayload | null {
    if (!token || typeof token !== 'string') {
      return null;
    }
    try {
      const info: any = jwt.verify(token, this.getJwtSecret());
      if (!info || info.purpose !== QYWX_BIND_TOKEN_PURPOSE) {
        return null;
      }
      if (typeof info.userid !== 'string' || !info.userid.trim()) {
        return null;
      }
      return {
        userid: info.userid.trim(),
        mobile: normalizePhone(info.mobile),
      };
    } catch {
      return null;
    }
  }

  /**
   * 原登录（微信 code / 账号密码）携带 qywxBindToken 或旧 qywxCode 时顺手绑定：
   * 优先校验 bindToken（不再消费 qywxCode）；无 bindToken 时兼容旧 code 路径。
   * 失败只记日志，不影响正常登录
   */
  async bindStaff(
    staffUserId: number,
    qywxCode?: string,
    qywxBindToken?: string
  ): Promise<void> {
    if (!staffUserId) {
      return;
    }
    if (!qywxBindToken && !qywxCode) {
      return;
    }
    try {
      if (qywxBindToken) {
        const payload = this.verifyBindToken(qywxBindToken);
        if (!payload) {
          this.logger.warn(
            `员工 ${staffUserId} 绑定企业微信失败: qywxBindToken 无效或已过期`
          );
          return;
        }
        await this.saveStaffQywxUserId(staffUserId, payload.userid);
        return;
      }
      const userId = await this.code2UserId(qywxCode);
      await this.saveStaffQywxUserId(staffUserId, userId);
    } catch (err) {
      this.logger.warn(
        `员工 ${staffUserId} 绑定企业微信失败: ${err?.message || err}`
      );
    }
  }

  /**
   * 写入员工行 qywxUserId，并统一绑定 WECOM_USERID 身份键（唯一性校验：
   * 已被其他 person 绑定则冲突不覆盖，记录 warn）
   */
  async saveStaffQywxUserId(staffUserId: number, userId: string) {
    if (!staffUserId || !userId) {
      return;
    }
    const staff = await this.staffStaffEntity.findOneBy({ id: staffUserId });
    if (staff && this.basePersonService) {
      let personId =
        staff.personId && Number(staff.personId) > 0
          ? Number(staff.personId)
          : null;
      if (!personId) {
        try {
          personId = await this.basePersonService.ensureStaffPerson(staff);
        } catch (err: any) {
          this.logger.warn(
            `员工 ${staffUserId} 挂接人员主档失败: ${err?.message || err}`
          );
        }
      }
      if (personId) {
        const res = await this.basePersonService.bindIdentity({
          personId,
          identityType: 'wecom_userid',
          identityValue: userId,
          sourceTable: 'staff_staff',
          sourceId: staffUserId,
          verified: 1,
        });
        if (!res.ok && res.reason === 'CONFLICT') {
          this.logger.warn(
            `员工 ${staffUserId} 绑定企业微信失败: wecom_userid ${userId} 已绑定其他人员主档 ${(
              res.conflictPersonIds || []
            ).join(',')}`
          );
          return;
        }
      }
    }
    await this.staffStaffEntity.update(
      { id: staffUserId },
      { qywxUserId: userId }
    );
  }
}
