import { Provide, Logger } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ILogger } from '@midwayjs/logger';
import { BasePersonEntity } from '../../../base/entity/person';
import { BasePersonIdentityEntity } from '../../../base/entity/person_identity';
import { BaseSysUserEntity } from '../../../base/entity/sys/user';
import { StaffStaffEntity } from '../../../staff/entity/staff';
import { UserExpertEntity } from '../../../user/entity/expert';
import { UserGuideEntity } from '../../../user/entity/guide';
import { normalizePhone } from '../../../base/person_backfill';
import { OpenMallQueryLogEntity } from '../../entity/open_query_log';
import { OpenCredential, openError, parseOpenInput } from '../../open_error';
import {
  PersonMapItem,
  PersonMapQuery,
  PersonMapQuerySchema,
  PersonMapResponse,
  SOURCE_TIME_PATTERN,
} from '../../open_mall_contract';

/** 人员主档映射聚合输入快照（只读） */
export interface PersonMapSnapshot {
  persons: any[];
  identities: any[];
  staffs: any[];
  baseUsers: any[];
  experts: any[];
  guides: any[];
}

/** 兼容 Date/字符串时间，统一为 'YYYY-MM-DD HH:mm:ss'（本地时区） */
function formatLocalTimestamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(
    d.getHours()
  )}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function normTime(v: any): string {
  if (v === null || v === undefined || v === '') return '';
  if (v instanceof Date) {
    return Number.isNaN(v.getTime()) ? '' : formatLocalTimestamp(v);
  }
  return String(v).trim();
}

function maxTime(a: string, b: string): string {
  const x = normTime(a);
  const y = normTime(b);
  return y > x ? y : x;
}

function cleanText(v: any): string {
  return v === null || v === undefined ? '' : String(v).trim();
}

function encodeCursor(entry: { updatedAt: string; personId: number }): string {
  return Buffer.from(
    JSON.stringify({ v: 1, t: entry.updatedAt, id: entry.personId }),
    'utf8'
  ).toString('base64url');
}

function decodeCursor(cursor: string): { t: string; id: number } {
  try {
    const parsed = JSON.parse(
      Buffer.from(cursor, 'base64url').toString('utf8')
    );
    const t = normTime(parsed?.t);
    const id = Number(parsed?.id);
    if (
      Number(parsed?.v) === 1 &&
      SOURCE_TIME_PATTERN.test(t) &&
      Number.isInteger(id) &&
      id > 0
    ) {
      return { t, id };
    }
  } catch {
    // 落入下方统一报错
  }
  throw openError(422, 'INVALID_PARAM', 'cursor 不合法');
}

/** since 支持 ISO 时间或 'YYYY-MM-DD HH:mm:ss'，归一为本地库时间串 */
function normalizeSince(raw: string): string {
  const s = String(raw ?? '').trim();
  if (!s) throw openError(422, 'INVALID_PARAM', 'since 不能为空');
  if (SOURCE_TIME_PATTERN.test(s)) return s;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) {
    throw openError(
      422,
      'INVALID_PARAM',
      'since 时间格式不合法（支持 ISO 8601 或 YYYY-MM-DD HH:mm:ss）'
    );
  }
  return formatLocalTimestamp(d);
}

/**
 * 纯聚合：把人员主档与各来源行快照拼成 person_map 条目
 *
 * 字段口径对齐 base/person_backfill.ts#buildPersonExport：
 * - personId/personName/phone：base_person；
 * - expertIds/guideIds/staffIds/baseUserIds：绑定到该 person 的全部来源行 id（升序）；
 * - wecomUserid：staff_staff.qywxUserId（staffIds 升序首个非空）→
 *   base_sys_user.qywxUserId（baseUserIds 升序首个非空）→
 *   base_person_identity(identityType=wecom_userid)；无则 null；
 * - updatedAt：人员行与其全部来源行/身份键的最大更新时间（平手-break 用 personId）。
 * 包含全部状态（status=0/1/2），由消费方按 status/mergedIntoId 处理。
 */
export function buildPersonMapEntries(
  snapshot: PersonMapSnapshot
): PersonMapItem[] {
  const identities = snapshot.identities || [];
  const staffs = snapshot.staffs || [];
  const baseUsers = snapshot.baseUsers || [];
  const experts = snapshot.experts || [];
  const guides = snapshot.guides || [];

  const bindings = new Map<
    number,
    {
      expert: Map<number, string>;
      guide: Map<number, string>;
      staff: Map<number, string>;
      base: Map<number, string>;
      identity: Map<number, string>;
    }
  >();
  const ensure = (pid: number) => {
    let b = bindings.get(pid);
    if (!b) {
      b = {
        expert: new Map(),
        guide: new Map(),
        staff: new Map(),
        base: new Map(),
        identity: new Map(),
      };
      bindings.set(pid, b);
    }
    return b;
  };
  const collect = (
    rows: any[],
    kind: 'expert' | 'guide' | 'staff' | 'base'
  ) => {
    for (const row of rows) {
      const pid = Number(row?.personId);
      if (!Number.isFinite(pid) || pid <= 0) continue;
      ensure(pid)[kind].set(Number(row.id), normTime(row.updateTime));
    }
  };
  collect(experts, 'expert');
  collect(guides, 'guide');
  collect(staffs, 'staff');
  collect(baseUsers, 'base');
  for (const it of identities) {
    if (it?.identityType !== 'wecom_userid') continue;
    const pid = Number(it?.personId);
    if (!Number.isFinite(pid) || pid <= 0) continue;
    const cur = ensure(pid).identity;
    const prev = cur.get(Number(it.id)) ?? '';
    cur.set(Number(it.id), maxTime(prev, normTime(it.updateTime)));
  }

  const staffById = new Map<number, any>();
  for (const s of staffs) staffById.set(Number(s.id), s);
  const baseById = new Map<number, any>();
  for (const u of baseUsers) baseById.set(Number(u.id), u);
  const identityById = new Map<number, any>();
  for (const it of identities) identityById.set(Number(it.id), it);

  const entries: PersonMapItem[] = [];
  for (const p of snapshot.persons || []) {
    const pid = Number(p?.id);
    if (!Number.isFinite(pid) || pid <= 0) continue;
    const b = bindings.get(pid);
    const idsOf = (m?: Map<number, string>) =>
      m ? Array.from(m.keys()).sort((x, y) => x - y) : [];
    const expertIds = idsOf(b?.expert);
    const guideIds = idsOf(b?.guide);
    const staffIds = idsOf(b?.staff);
    const baseUserIds = idsOf(b?.base);
    const identityIds = idsOf(b?.identity);

    let updatedAt = normTime(p.updateTime);
    for (const m of [b?.expert, b?.guide, b?.staff, b?.base, b?.identity]) {
      if (!m) continue;
      for (const t of m.values()) {
        if (t) updatedAt = maxTime(updatedAt, t);
      }
    }
    if (!updatedAt) updatedAt = '1970-01-01 00:00:00';

    const knownWecom: string[] = [];
    let wecomUserid: string | null = null;
    for (const id of staffIds) {
      const v = cleanText(staffById.get(id)?.qywxUserId);
      if (!v) continue;
      knownWecom.push(v);
      if (!wecomUserid) wecomUserid = v;
    }
    for (const id of baseUserIds) {
      const v = cleanText(baseById.get(id)?.qywxUserId);
      if (!v) continue;
      knownWecom.push(v);
      if (!wecomUserid) wecomUserid = v;
    }
    for (const id of identityIds) {
      const v = cleanText(identityById.get(id)?.identityValue);
      if (!v) continue;
      knownWecom.push(v);
      if (!wecomUserid) wecomUserid = v;
    }

    const item: PersonMapItem = {
      personId: pid,
      personName: cleanText(p.name),
      phone: normalizePhone(p.phone) ?? (cleanText(p.phone) || null),
      wecomUserid,
      ...(knownWecom.length > 0
        ? {
            wecomUserids: Array.from(new Set(knownWecom)).sort((a, b2) =>
              a < b2 ? -1 : a > b2 ? 1 : 0
            ),
          }
        : {}),
      expertIds,
      guideIds,
      staffIds,
      baseUserIds,
      status: Number(p.status ?? 1),
      mergedIntoId:
        p.mergedIntoId != null && Number(p.mergedIntoId) > 0
          ? Number(p.mergedIntoId)
          : null,
      updatedAt,
    };
    entries.push(item);
  }
  entries.sort((a, b) => {
    if (a.updatedAt !== b.updatedAt) return a.updatedAt < b.updatedAt ? -1 : 1;
    return a.personId - b.personId;
  });
  return entries;
}

/**
 * 人员主档映射增量查询服务（GET /open/mall/query/person_map）
 *
 * 仅从 mono 现有表只读聚合（不新增人员变更表），以 updatedAt + personId
 * 复合游标保证幂等与可重复拉取；每次调用落 open_mall_query_log 审计。
 */
@Provide()
export class MallOpenPersonMapService {
  @InjectEntityModel(BasePersonEntity)
  personEntity: Repository<BasePersonEntity>;

  @InjectEntityModel(BasePersonIdentityEntity)
  identityEntity: Repository<BasePersonIdentityEntity>;

  @InjectEntityModel(StaffStaffEntity)
  staffEntity: Repository<StaffStaffEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  adminEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(UserExpertEntity)
  expertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(UserGuideEntity)
  guideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(OpenMallQueryLogEntity)
  openMallQueryLogEntity: Repository<OpenMallQueryLogEntity>;

  @Logger()
  logger: ILogger;

  /** 读取聚合所需快照（全部人员及绑定来源行/身份键） */
  private async loadSnapshot(): Promise<PersonMapSnapshot> {
    const [persons, identities, staffs, baseUsers, experts, guides] =
      await Promise.all([
        this.personEntity.find(),
        this.identityEntity.find(),
        this.staffEntity.find(),
        this.adminEntity.find(),
        this.expertEntity.find(),
        this.guideEntity.find(),
      ]);
    return {
      persons: persons || [],
      identities: identities || [],
      staffs: staffs || [],
      baseUsers: baseUsers || [],
      experts: experts || [],
      guides: guides || [],
    };
  }

  /**
   * GET /open/mall/query/person_map
   * 凭据 scope=query:person_map 即授权全量（人员主档跨品牌，不按品牌过滤）
   */
  async personMap(
    credential: OpenCredential,
    rawQuery: Record<string, any>
  ): Promise<PersonMapResponse> {
    const start = Date.now();
    const q: PersonMapQuery = parseOpenInput(
      PersonMapQuerySchema,
      rawQuery || {}
    );
    const cursor = q.cursor ? decodeCursor(q.cursor) : null;
    const since = !cursor && q.since ? normalizeSince(q.since) : null;
    let result = 'OK';
    let rowCount = 0;
    try {
      const entries = buildPersonMapEntries(await this.loadSnapshot());
      const candidates = cursor
        ? entries.filter(
            e =>
              e.updatedAt > cursor.t ||
              (e.updatedAt === cursor.t && e.personId > cursor.id)
          )
        : since
        ? entries.filter(e => e.updatedAt >= (since as string))
        : entries;
      const page = candidates.slice(0, q.limit + 1);
      const hasMore = page.length > q.limit;
      const items = page.slice(0, q.limit);
      const nextCursor = items.length
        ? encodeCursor(items[items.length - 1])
        : null;
      rowCount = items.length;
      return {
        version: 1,
        items,
        nextCursor,
        hasMore,
        serverTime: new Date().toISOString(),
      };
    } catch (e: any) {
      result = e?.code || 'INTERNAL_ERROR';
      throw e;
    } finally {
      // 审计不阻塞主流程：写失败仅吞掉，不影响响应
      try {
        await this.openMallQueryLogEntity.insert({
          credentialId: credential.credentialId,
          appId: credential.appId,
          adminUserId: null,
          staffUserId: null,
          queryType: 'person_map',
          scopeType: null,
          query: rawQuery || {},
          rowCount,
          costMs: Date.now() - start,
          result,
        });
      } catch (e) {
        // ignore
      }
    }
  }
}
