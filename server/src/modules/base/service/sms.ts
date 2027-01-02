import {
  Config,
  Inject,
  InjectClient,
  Logger,
  ILogger,
  Provide,
} from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import * as _ from 'lodash';
import { CachingFactory, MidwayCache } from '@midwayjs/cache-manager';
import { PluginService } from '../../plugin/service/info';
import { isStaging } from '../../../comm/env';
import { normalizePhone } from '../person_backfill';

/** 短信验证码配置（module.base.sms，缺省用下列默认值） */
const SMS_DEFAULTS = {
  /** 验证码有效期（秒） */
  codeTimeout: 300,
  /** 同手机号同场景重发间隔（秒） */
  resendInterval: 60,
  /** 同手机号同场景每日发送上限 */
  dailyLimit: 10,
  /** 单个验证码最大错误尝试次数（达到后作废） */
  maxAttempts: 5,
};

export interface SmsVerifyResult {
  ok: boolean;
  /** expired 已过期/未发送；mismatch 验证码错误；attempts 错误次数过多已作废；invalid 参数非法 */
  reason?: 'expired' | 'mismatch' | 'attempts' | 'invalid';
  /** 剩余可尝试次数（mismatch 时） */
  remaining?: number;
}

export interface SmsSendResult {
  phone: string;
  /** 是否实际调用短信通道发送（false=仅写缓存/日志） */
  delivered: boolean;
}

/** 敏感手机号日志脱敏 */
export function maskSmsPhone(phone: string): string {
  const v = String(phone || '');
  return /^\d{11}$/.test(v) ? v.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2') : v;
}

/**
 * 通用短信验证码服务（统一身份 P2）
 *
 * 按场景隔离缓存 key（如 sms:login:<phone> / sms:changepwd:<phone>），防串用：
 * - 发送：同手机号同场景 60s 一条、每日上限（默认 10 条）；
 * - 校验：5 分钟有效、错误最多 5 次后作废；校验通过后立即失效（一次性）；
 * - staging 或未配置短信插件时只写缓存并打日志，不真发短信（测试环境可查日志）；
 * - 既有 user 模块短信（UserSmsService，key=sms:<phone>）保持不变。
 */
@Provide()
export class BaseSmsService extends BaseService {
  @Config('module.base')
  coolConfig: any;

  @InjectClient(CachingFactory, 'default')
  midwayCache: MidwayCache;

  @Inject()
  pluginService: PluginService;

  @Logger()
  logger: ILogger;

  private plugin: any = null;
  private pluginKey = '';
  private pluginResolved = false;

  private cfg() {
    const sms = this.coolConfig?.sms || {};
    return {
      codeTimeout: Number(sms.codeTimeout ?? SMS_DEFAULTS.codeTimeout),
      resendInterval: Number(sms.resendInterval ?? SMS_DEFAULTS.resendInterval),
      dailyLimit: Number(sms.dailyLimit ?? SMS_DEFAULTS.dailyLimit),
      maxAttempts: Number(sms.maxAttempts ?? SMS_DEFAULTS.maxAttempts),
    };
  }

  codeKey(scene: string, phone: string): string {
    return `sms:${scene}:${phone}`;
  }

  cooldownKey(scene: string, phone: string): string {
    return `sms:${scene}:cooldown:${phone}`;
  }

  attemptsKey(scene: string, phone: string): string {
    return `sms:${scene}:attempts:${phone}`;
  }

  dailyKey(scene: string, phone: string, day: string): string {
    return `sms:${scene}:daily:${day}:${phone}`;
  }

  /** 当日日期 yyyyMMdd（服务器本地时区） */
  private today(): string {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
  }

  /** 距当日 24 点剩余毫秒（用于每日计数 TTL） */
  private msUntilTomorrow(): number {
    const now = new Date();
    const next = new Date(now);
    next.setHours(24, 0, 0, 0);
    return Math.max(60 * 1000, next.getTime() - now.getTime());
  }

  /** 解析短信插件（sms-tx / sms-ali），未配置返回 null */
  private async resolvePlugin(): Promise<{
    plugin: any;
    key: string;
  } | null> {
    if (this.pluginResolved) {
      return this.plugin ? { plugin: this.plugin, key: this.pluginKey } : null;
    }
    this.pluginResolved = true;
    for (const key of ['sms-tx', 'sms-ali']) {
      try {
        const plugin = await this.pluginService?.getInstance?.(key);
        if (plugin) {
          this.plugin = plugin;
          this.pluginKey = key;
          return { plugin, key };
        }
      } catch (e) {
        continue;
      }
    }
    return null;
  }

  /** IP 维度限流：窗口内最多 max 次，超出抛业务异常 */
  async assertIpLimit(
    scope: string,
    ip: string,
    max: number,
    windowSeconds: number
  ): Promise<void> {
    const raw = String(ip || '').trim();
    if (!raw) return;
    const key = `sms:ip:${scope}:${raw}`;
    const count = Number((await this.midwayCache.get(key)) || 0);
    if (count >= max) {
      throw new CoolCommException('操作过于频繁，请稍后再试');
    }
    await this.midwayCache.set(key, count + 1, windowSeconds * 1000);
  }

  /**
   * 发送验证码
   * @param scene 场景（login / changepwd 等，按场景分 key）
   * @param rawPhone 手机号（内部规范化）
   * @param opts.deliver=false 时只写缓存/日志不真发（如手机号无对应账号时静默处理）
   */
  async sendCode(
    scene: string,
    rawPhone: string,
    opts: { deliver?: boolean } = {}
  ): Promise<SmsSendResult> {
    const phone = normalizePhone(rawPhone);
    if (!phone) {
      throw new CoolCommException('手机号格式不正确');
    }
    const cfg = this.cfg();
    const cooldownKey = this.cooldownKey(scene, phone);
    const cooldown = await this.midwayCache.get(cooldownKey);
    if (cooldown) {
      throw new CoolCommException('发送过于频繁，请稍后再试');
    }
    const dailyKey = this.dailyKey(scene, phone, this.today());
    const dailyCount = Number((await this.midwayCache.get(dailyKey)) || 0);
    if (dailyCount >= cfg.dailyLimit) {
      throw new CoolCommException('今日验证码发送次数已达上限，请明天再试');
    }

    const code = String(_.random(1000, 9999));
    await this.midwayCache.set(
      this.codeKey(scene, phone),
      code,
      cfg.codeTimeout * 1000
    );
    await this.midwayCache.set(
      this.attemptsKey(scene, phone),
      0,
      cfg.codeTimeout * 1000
    );
    await this.midwayCache.set(cooldownKey, 1, cfg.resendInterval * 1000);
    await this.midwayCache.set(
      dailyKey,
      dailyCount + 1,
      this.msUntilTomorrow()
    );

    const masked = maskSmsPhone(phone);
    // deliver=false：手机号无对应账号，不真发（但仍按正常限流计次，避免暴露账号是否存在）
    if (opts.deliver === false) {
      const line = `[sms] 未发送（无对应账号或已禁用），${masked} 的${scene}验证码已生成`;
      this.logger?.info?.(line);
      return { phone, delivered: false };
    }
    const resolved = await this.resolvePlugin();
    // staging 或未配置插件：不真发，只把验证码打到日志（测试环境可查日志）
    if (isStaging() || !resolved) {
      const line = isStaging()
        ? `[staging] 已拦截短信，${masked} 的${scene}验证码是 ${code}`
        : `[sms] 未配置短信插件，仅记录日志：${masked} 的${scene}验证码是 ${code}`;
      this.logger?.info?.(line);
      console.log(line);
      return { phone, delivered: false };
    }
    try {
      if (resolved.key === 'sms-tx') {
        await resolved.plugin.send([phone], [code]);
      } else {
        await resolved.plugin.send([phone], { code });
      }
    } catch (e: any) {
      this.logger?.warn?.(
        `[sms] 发送失败 ${masked} scene=${scene}: ${e?.message || e}`
      );
      throw new CoolCommException('短信发送失败，请稍后再试');
    }
    this.logger?.info?.(`[sms] 已发送 ${masked} scene=${scene}`);
    return { phone, delivered: true };
  }

  /**
   * 校验验证码：成功即作废；错误累计达到上限后作废整个验证码
   */
  async verifyCode(
    scene: string,
    rawPhone: string,
    rawCode: any
  ): Promise<SmsVerifyResult> {
    const phone = normalizePhone(rawPhone);
    const code = String(rawCode ?? '').trim();
    if (!phone || !code) {
      return { ok: false, reason: 'invalid' };
    }
    const cfg = this.cfg();
    const key = this.codeKey(scene, phone);
    const cached = await this.midwayCache.get(key);
    if (cached === undefined || cached === null || String(cached) === '') {
      return { ok: false, reason: 'expired' };
    }
    if (String(cached) === code) {
      await this.midwayCache.del(key);
      await this.midwayCache.del(this.attemptsKey(scene, phone));
      return { ok: true };
    }
    const attempts = Number(
      (await this.midwayCache.get(this.attemptsKey(scene, phone))) || 0
    );
    const next = attempts + 1;
    if (next >= cfg.maxAttempts) {
      await this.midwayCache.del(key);
      await this.midwayCache.del(this.attemptsKey(scene, phone));
      return { ok: false, reason: 'attempts' };
    }
    await this.midwayCache.set(
      this.attemptsKey(scene, phone),
      next,
      cfg.codeTimeout * 1000
    );
    return {
      ok: false,
      reason: 'mismatch',
      remaining: Math.max(0, cfg.maxAttempts - next),
    };
  }
}

/** 校验失败 → 面向用户的统一提示 */
export function smsVerifyMessage(res: SmsVerifyResult): string {
  if (res?.reason === 'attempts') {
    return '验证码错误次数过多，请重新获取';
  }
  if (res?.reason === 'mismatch') {
    return '验证码不正确';
  }
  if (res?.reason === 'invalid') {
    return '请输入正确的手机号和验证码';
  }
  return '验证码已过期，请重新获取';
}
