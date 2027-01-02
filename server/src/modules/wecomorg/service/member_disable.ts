import { ILogger, Logger, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { WecomOrgSyncConfigEntity } from '../entity/config';
import { WecomOrgClient, errorDetail } from './client';

/** 单个企微成员停用失败明细 */
export interface WecomMemberDisableFailure {
  userid: string;
  reason: string;
  errcode?: number | string;
}

/** 批量停用企微成员汇总 */
export interface WecomMemberDisableResult {
  disabled: string[];
  failures: WecomMemberDisableFailure[];
}

interface WriteConfig {
  corpId: string;
  secret: string;
}

/**
 * 企微成员停用服务（离职联动用）
 *
 * 仅做写操作：使用管理端页面配置的 corpid + 通讯录同步 Secret
 * （wecom_org_sync_config），绝不复用 GroupWecomService 的自建应用读凭据。
 * 凭据未配置 / 成员不存在 / 企微接口报错一律不抛错，按 userid 记入 failures
 * 并打 warn 日志，由调用方决定是否阻断（离职流程不阻断）。
 */
@Provide()
export class WecomMemberDisableService extends BaseService {
  @InjectEntityModel(WecomOrgSyncConfigEntity)
  configEntity: Repository<WecomOrgSyncConfigEntity>;

  @Logger()
  logger: ILogger;

  /** 读取通讯录同步写凭据（未配置返回 null，不抛错） */
  private async findWriteConfig(): Promise<WriteConfig | null> {
    if (!this.configEntity) {
      return null;
    }
    const rows =
      (await this.configEntity.find({
        order: { id: 'ASC' },
        take: 1,
      })) || [];
    const row = rows.length ? rows[0] : null;
    const corpId = String(row?.corpId ?? '').trim();
    const secret = String(row?.secret ?? '').trim();
    if (!corpId || !secret) {
      return null;
    }
    return { corpId, secret };
  }

  /** 创建写客户端（通讯录同步 Secret，仅用于写；单测可覆盖此方法注入 mock） */
  protected createWriteClient(cfg: WriteConfig): WecomOrgClient {
    return new WecomOrgClient({
      corpId: cfg.corpId,
      secret: cfg.secret,
      sleepMs: 200,
      warn: msg => this.logger?.warn?.(msg),
    });
  }

  /**
   * 批量停用企微成员（user/update 传 { userid, enable: 0 }）。
   * 逐个调用，单个失败不影响其余成员；任何异常都不向外抛出。
   */
  async disableMembers(
    rawUserids: string[]
  ): Promise<WecomMemberDisableResult> {
    const result: WecomMemberDisableResult = { disabled: [], failures: [] };
    const userids = Array.from(
      new Set(
        (rawUserids || [])
          .map(id => String(id ?? '').trim())
          .filter(id => Boolean(id))
      )
    );
    if (userids.length === 0) {
      return result;
    }

    let cfg: WriteConfig | null = null;
    let configError: any = null;
    try {
      cfg = await this.findWriteConfig();
    } catch (err: any) {
      configError = err;
    }
    if (!cfg) {
      const reason = configError
        ? `读取企微通讯录同步凭据失败: ${configError?.message || configError}`
        : '未配置企微通讯录同步凭据（corpid / 通讯录同步 Secret）';
      for (const userid of userids) {
        result.failures.push({ userid, reason });
        this.logger?.warn?.(
          `[wecomorg] 停用企微成员跳过 userid=${userid}（不阻断离职）: ${reason}`
        );
      }
      return result;
    }

    let client: WecomOrgClient;
    try {
      client = this.createWriteClient(cfg);
    } catch (err: any) {
      const reason = `创建企微写客户端失败: ${err?.message || err}`;
      for (const userid of userids) {
        result.failures.push({ userid, reason });
        this.logger?.warn?.(
          `[wecomorg] 停用企微成员跳过 userid=${userid}（不阻断离职）: ${reason}`
        );
      }
      return result;
    }

    for (const userid of userids) {
      try {
        await client.updateUser({ userid, enable: 0 });
        result.disabled.push(userid);
      } catch (err: any) {
        const detail = errorDetail(err);
        const reason = `errcode=${detail.errcode} errmsg=${detail.errmsg}`;
        result.failures.push({
          userid,
          reason,
          errcode: detail.errcode,
        });
        this.logger?.warn?.(
          `[wecomorg] 停用企微成员失败 userid=${userid}（不阻断离职）: ${reason}`
        );
      }
    }
    return result;
  }
}
