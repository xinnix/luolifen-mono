import { BaseService, CoolCache, CoolCommException } from '@cool-midway/core';
import { Config, Inject, ILogger, Logger, Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import axios from 'axios';
import { Repository } from 'typeorm';
import { ConfConfEntity } from '../../globalConf/entity/conf';
import { StaffStaffEntity } from '../entity/staff';

/**
 * 企业微信登录未绑定员工账号业务码（不签发 token，前端据此回落原登录方式）
 */
export const QYWX_NOT_BOUND = 'QYWX_NOT_BOUND';

/**
 * 员工端企业微信登录（wx.qy.login -> jscode2session -> userid）
 *
 * 流程：小程序在企微内调 wx.qy.login 得 code -> 本服务用企微应用
 * access_token 调 /cgi-bin/miniprogram/jscode2session 换企微成员 userid。
 */
@Provide()
export class StaffQywxService extends BaseService {
  @Config('module.staff')
  config;

  @InjectEntityModel(ConfConfEntity)
  confConfEntity: Repository<ConfConfEntity>;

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

  /**
   * 取企微应用配置：环境变量 WX_WORK_CORP_ID / WX_WORK_SECRET 优先，
   * 未配置时回退后台 conf_conf 已有企微应用配置（corpId/corpSecret）
   */
  async getCorpConfig(): Promise<{ corpId: string; secret: string } | null> {
    const work = this.config?.wx?.work || {};
    if (work.corpId && work.secret) {
      return { corpId: work.corpId, secret: work.secret };
    }
    try {
      const conf = await this.confConfEntity.findOne({ where: {} });
      if (conf?.corpId && conf?.corpSecret) {
        return { corpId: conf.corpId, secret: conf.corpSecret };
      }
    } catch (err) {
      this.logger.warn(`读取企业微信配置失败: ${err?.message || err}`);
    }
    return null;
  }

  /**
   * 获取企微 access_token（缓存，参考 msg/service/qywx.ts）
   */
  @CoolCache(7000)
  async getAccessToken(): Promise<string> {
    const cfg = await this.getCorpConfig();
    if (!cfg) {
      throw new CoolCommException('企业微信登录未配置');
    }
    const res = await axios.get(
      'https://qyapi.weixin.qq.com/cgi-bin/gettoken',
      {
        params: {
          corpid: cfg.corpId,
          corpsecret: cfg.secret,
        },
      }
    );
    return this.parseAccessToken(res?.data);
  }

  /**
   * 解析 gettoken 响应
   */
  parseAccessToken(data: any): string {
    if (!data || data.errcode || !data.access_token) {
      throw new CoolCommException(
        `企业微信登录失败：${data?.errmsg || '获取access_token失败'}`
      );
    }
    return data.access_token;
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
    const cfg = await this.getCorpConfig();
    if (!cfg) {
      throw new CoolCommException('企业微信登录未配置');
    }
    const accessToken = await this.getAccessToken();
    const res = await axios.get(
      'https://qyapi.weixin.qq.com/cgi-bin/miniprogram/jscode2session',
      {
        params: {
          access_token: accessToken,
          js_code: code,
          grant_type: 'authorization_code',
        },
      }
    );
    const userId = this.parseJscode2Session(res?.data);
    this.cacheCode(code, userId);
    return userId;
  }

  /**
   * 解析 jscode2session 响应（{ corpid, userid, session_key }，userid 不是 openid）
   */
  parseJscode2Session(data: any): string {
    if (!data || data.errcode || !data.userid) {
      throw new CoolCommException(
        `企业微信登录失败：${data?.errmsg || '获取企业微信身份失败'}`
      );
    }
    return data.userid;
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
