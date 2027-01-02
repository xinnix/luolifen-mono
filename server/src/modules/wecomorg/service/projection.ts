import { Inject, Logger, Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ILogger } from '@midwayjs/logger';
import { BasePersonEntity } from '../../base/entity/person';
import { BasePersonIdentityEntity } from '../../base/entity/person_identity';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { BaseUserIdentityEntity } from '../../base/entity/sys/user_identity';
import { BaseSysConfEntity } from '../../base/entity/sys/conf';
import { StaffStaffEntity } from '../../staff/entity/staff';
import { UserExpertEntity } from '../../user/entity/expert';
import { UserGuideEntity } from '../../user/entity/guide';
import { UserGuideStoreEntity } from '../../user/entity/guideStore';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { WecomOrgDeptMapEntity } from '../entity/dept_map';
import { MallOutboxService } from '../../mall/service/outbox';
import { OUTBOX_EVENT_TYPES } from '../../mall/open_mall_contract';
import {
  OrgProjectionDirty,
  OrgProjectionSnapshot,
  buildOrgProjectionMembers,
  collectOrgProjectionDirty,
  formatLocalTimestamp,
  memberMatchesDirty,
} from './projection_model';

/** 投影状态配置键（base_sys_conf.cKey）：水位 / 单调版本 / 最近一次运行摘要 */
export const ORG_PROJECTION_STATE_KEY = 'org_projection:state';

/** 单条投影事件最多携带成员数（超出分片为多个事件，eventId=org-proj:<revision>:<chunk>） */
export const ORG_PROJECTION_CHUNK_SIZE = 200;

const STATE_CONFIG_KEY = ORG_PROJECTION_STATE_KEY;

export interface OrgProjectionState {
  /** 上次扫描起点（'YYYY-MM-DD HH:mm:ss'）；下次增量扫描 updateTime >= watermark */
  watermark: string | null;
  /** 最近一次已生成事件的单调版本 */
  revision: string | null;
  /** 最近一次运行时间（ISO 8601） */
  lastRunAt: string | null;
  lastMode: 'full' | 'incremental' | null;
  lastMemberCount: number | null;
  lastEventIds: string[];
}

export interface OrgProjectionRunResult {
  /** 是否因已有任务运行中而跳过 */
  skipped: boolean;
  full: boolean;
  revision: string | null;
  generatedAt: string;
  memberCount: number;
  eventCount: number;
  eventIds: string[];
  trigger: string;
}

function emptyState(): OrgProjectionState {
  return {
    watermark: null,
    revision: null,
    lastRunAt: null,
    lastMode: null,
    lastMemberCount: null,
    lastEventIds: [],
  };
}

function parseState(raw: string | undefined | null): OrgProjectionState {
  if (!raw) return emptyState();
  try {
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object') return emptyState();
    return {
      watermark: typeof obj.watermark === 'string' ? obj.watermark : null,
      revision: typeof obj.revision === 'string' ? obj.revision : null,
      lastRunAt: typeof obj.lastRunAt === 'string' ? obj.lastRunAt : null,
      lastMode:
        obj.lastMode === 'full' || obj.lastMode === 'incremental'
          ? obj.lastMode
          : null,
      lastMemberCount:
        typeof obj.lastMemberCount === 'number' ? obj.lastMemberCount : null,
      lastEventIds: Array.isArray(obj.lastEventIds)
        ? obj.lastEventIds.map(String)
        : [],
    };
  } catch (e) {
    return emptyState();
  }
}

/**
 * 计算下一个单调版本 'YYYY-MM-DD HH:mm:ss#seq'：
 * 同秒内重复生成时 seq 递增，保证字典序单调且不倒退。
 */
export function nextProjectionRevision(
  prev: string | null,
  now: Date = new Date()
): string {
  const ts = formatLocalTimestamp(now);
  if (!prev) return `${ts}#1`;
  const hash = prev.lastIndexOf('#');
  const prevTs = hash > 0 ? prev.slice(0, hash) : prev;
  const prevSeq = hash > 0 ? Number(prev.slice(hash + 1)) || 0 : 0;
  if (ts > prevTs) return `${ts}#1`;
  return `${prevTs}#${prevSeq + 1}`;
}

/** 确定性 eventId：同一 revision 的同一分片重复生成只会落一行 */
export function orgProjectionEventId(
  revision: string,
  chunkIndex: number
): string {
  return `org-proj:${revision}:${chunkIndex}`;
}

/** 成员分片（每片 ≤ size） */
export function chunkMembers<T>(members: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < members.length; i += size) {
    chunks.push(members.slice(i, i + size));
  }
  return chunks;
}

/**
 * 组织/人员投影推送服务（item 232 P1）
 *
 * mono 是组织/人员唯一真理源：定时（每 5 分钟）、企微同步/回填完成后、
 * 以及管理端手动全量触发时，把成员聚合结果经现有 open_notify_outbox
 * （type=org.projection，集团级凭据投递）推送给美丽俱乐部。
 * - 首次无水位 → full=true 全量快照；之后按 updateTime >= watermark 增量；
 * - 水位/版本存 base_sys_conf（key=org_projection:state），轻量无新表；
 * - 同一批次按 ≤200 成员分片，eventId=org-proj:<revision>:<chunk> 幂等。
 */
@Provide()
export class OrgProjectionService {
  @InjectEntityModel(BasePersonEntity)
  personEntity: Repository<BasePersonEntity>;

  @InjectEntityModel(BasePersonIdentityEntity)
  identityEntity: Repository<BasePersonIdentityEntity>;

  @InjectEntityModel(StaffStaffEntity)
  staffEntity: Repository<StaffStaffEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  adminEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(BaseUserIdentityEntity)
  userIdentityEntity: Repository<BaseUserIdentityEntity>;

  @InjectEntityModel(UserExpertEntity)
  expertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(UserGuideEntity)
  guideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(UserGuideStoreEntity)
  guideStoreEntity: Repository<UserGuideStoreEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(WecomOrgDeptMapEntity)
  deptMapEntity: Repository<WecomOrgDeptMapEntity>;

  @InjectEntityModel(BaseSysConfEntity)
  confEntity: Repository<BaseSysConfEntity>;

  @Inject()
  mallOutboxService: MallOutboxService;

  @Logger()
  logger: ILogger;

  /** 进程内互斥：定时与同步后触发同一时间只跑一个批次 */
  private running = false;

  /** 读取投影状态（水位 / 版本 / 最近一次摘要） */
  async getState(): Promise<OrgProjectionState> {
    try {
      const row = await this.confEntity.findOneBy({
        cKey: STATE_CONFIG_KEY,
      } as any);
      return parseState(row?.cValue);
    } catch (e: any) {
      this.logger?.warn?.(
        `[组织投影] 读取水位失败（按首次处理）：${e?.message || e}`
      );
      return emptyState();
    }
  }

  /** 写出投影状态（无行则新建，有行则更新） */
  private async saveState(state: OrgProjectionState): Promise<void> {
    const cValue = JSON.stringify(state);
    const row = await this.confEntity.findOneBy({
      cKey: STATE_CONFIG_KEY,
    } as any);
    if (row) {
      await this.confEntity.update({ id: row.id }, { cValue } as any);
    } else {
      await this.confEntity.save({
        cKey: STATE_CONFIG_KEY,
        cValue,
      } as any);
    }
  }

  /** 读取构建投影所需的完整快照（P1 与 person_map 同口径：全表读取后内存聚合） */
  async loadSnapshot(): Promise<OrgProjectionSnapshot> {
    const [
      persons,
      identities,
      staffs,
      baseUsers,
      experts,
      guides,
      guideStores,
      dealers,
      deptMaps,
      userIdentities,
    ] = await Promise.all([
      this.personEntity.find(),
      this.identityEntity.find(),
      this.staffEntity.find(),
      this.adminEntity.find(),
      this.expertEntity.find(),
      this.guideEntity.find(),
      this.guideStoreEntity.find(),
      this.dealerEntity.find(),
      this.deptMapEntity.find(),
      this.userIdentityEntity?.find
        ? this.userIdentityEntity.find()
        : Promise.resolve([]),
    ]);
    return {
      persons: persons || [],
      identities: identities || [],
      staffs: staffs || [],
      baseUsers: baseUsers || [],
      experts: experts || [],
      guides: guides || [],
      guideStores: guideStores || [],
      dealers: dealers || [],
      deptMaps: deptMaps || [],
      userIdentities: userIdentities || [],
    };
  }

  /** 管理端状态查询 */
  async getStatus(): Promise<OrgProjectionState & { chunkSize: number }> {
    const state = await this.getState();
    return { ...state, chunkSize: ORG_PROJECTION_CHUNK_SIZE };
  }

  /**
   * 生成并投递一次投影事件：
   * - forceFull=true 或尚无水位 → full=true 全量快照；
   * - 否则仅推送自水位以来变更的成员（full=false）；无变更仅推进水位不生成事件。
   */
  async runOnce(
    opts: { forceFull?: boolean; trigger?: string } = {}
  ): Promise<OrgProjectionRunResult> {
    const trigger = opts.trigger || 'manual';
    const generatedAt = new Date().toISOString();
    if (this.running) {
      return {
        skipped: true,
        full: false,
        revision: null,
        generatedAt,
        memberCount: 0,
        eventCount: 0,
        eventIds: [],
        trigger,
      };
    }
    this.running = true;
    try {
      const state = await this.getState();
      const now = new Date();
      const scanStart = formatLocalTimestamp(now);
      const full = !!opts.forceFull || !state.watermark;
      const snapshot = await this.loadSnapshot();
      const allMembers = buildOrgProjectionMembers(snapshot);

      let selected = allMembers;
      if (!full) {
        const dirty: OrgProjectionDirty = collectOrgProjectionDirty(
          snapshot,
          state.watermark as string
        );
        selected = allMembers.filter(m => memberMatchesDirty(m, dirty));
      }

      if (!full && selected.length === 0) {
        await this.saveState({
          ...state,
          watermark: scanStart,
          lastRunAt: generatedAt,
          lastMode: 'incremental',
          lastMemberCount: 0,
          lastEventIds: [],
        });
        this.logger?.info?.(
          `[组织投影] 增量扫描无变更（watermark=${String(
            state.watermark
          )}，trigger=${trigger}）`
        );
        return {
          skipped: false,
          full: false,
          revision: state.revision,
          generatedAt,
          memberCount: 0,
          eventCount: 0,
          eventIds: [],
          trigger,
        };
      }

      const revision = nextProjectionRevision(state.revision, now);
      const chunks = chunkMembers(selected, ORG_PROJECTION_CHUNK_SIZE);
      const eventIds: string[] = [];
      for (let i = 0; i < chunks.length; i++) {
        const eventId = orgProjectionEventId(revision, i);
        await this.mallOutboxService.emitGroup({
          type: OUTBOX_EVENT_TYPES.ORG_PROJECTION,
          payload: {
            revision,
            generatedAt,
            full,
            members: chunks[i],
          },
          dedupeKey: eventId,
          relatedType: 'org_projection',
        });
        eventIds.push(eventId);
      }

      await this.saveState({
        watermark: scanStart,
        revision,
        lastRunAt: generatedAt,
        lastMode: full ? 'full' : 'incremental',
        lastMemberCount: selected.length,
        lastEventIds: eventIds,
      });
      this.logger?.info?.(
        `[组织投影] 生成事件 revision=${revision} full=${full} members=${selected.length} chunks=${chunks.length} trigger=${trigger}`
      );
      return {
        skipped: false,
        full,
        revision,
        generatedAt,
        memberCount: selected.length,
        eventCount: eventIds.length,
        eventIds,
        trigger,
      };
    } finally {
      this.running = false;
    }
  }

  /**
   * 企微同步/回填完成后主动触发一次（增量；首次自动全量）。
   * 失败只记日志，绝不阻断调用方同步流程。
   */
  async triggerAfterOrgSync(): Promise<OrgProjectionRunResult | null> {
    try {
      return await this.runOnce({ trigger: 'wecomorg' });
    } catch (e: any) {
      this.logger?.warn?.(
        `[组织投影] 同步后触发投影失败（不影响同步结果）：${e?.message || e}`
      );
      return null;
    }
  }

  /** 手动触发全量快照（管理端/运维用） */
  async triggerFull(): Promise<OrgProjectionRunResult> {
    return this.runOnce({ forceFull: true, trigger: 'manual-full' });
  }
}
