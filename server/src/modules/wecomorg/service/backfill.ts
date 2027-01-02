import { Inject, ILogger, Logger, Provide } from '@midwayjs/core';
import { Context } from '@midwayjs/koa';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectDataSource, InjectEntityModel } from '@midwayjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { StaffStaffEntity } from '../../staff/entity/staff';
import {
  BasePersonService,
  BindIdentityInput,
  BindIdentityResult,
} from '../../base/service/person';
import { WecomOrgSyncLogEntity } from '../entity/log';
import { WecomOrgModelService } from './model_service';
import { OrgMember, OrgModel, orgNormalizePhone, orgTrimStr } from './model';
import type { MemberBackfillOutcome } from './sync_engine';
import { OrgProjectionService } from './projection';

/** 格式化为本地时间 YYYY-MM-DD HH:mm:ss */
function formatDateTime(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(
    d.getHours()
  )}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** 冲突条目（原值非空且与模型 userid 不同 → 跳过不覆盖） */
export interface BackfillConflict {
  scope: 'base_sys_user' | 'staff_staff' | 'base_person_identity';
  target: string;
  name: string;
  phone: string;
  userid: string;
  current: string;
  reason: string;
}

/** 失败条目（与同步记录 errors 结构对齐，便于前端统一展示） */
export interface BackfillFailure {
  scope: string;
  target: string;
  errcode: string;
  errmsg: string;
}

/** 将写入 base_sys_user.qywxUserId 的计划项 */
export interface AdminQywxUpdate {
  adminId: number;
  userid: string;
  name: string;
  phone: string;
  previous: string;
  /** 归属成员 key（userid），落库时同成员主干写失败则跳过其余旧账号 */
  memberKey?: string;
}

/** 将写入 staff_staff.qywxUserId 的计划项 */
export interface StaffQywxUpdate {
  staffId: number;
  userid: string;
  name: string;
  phone: string;
  previous: string;
}

/** 将新建占位员工端行的计划项（字段与 claimWecomIdentityInner 占位行一致） */
export interface StaffPlaceholderCreate {
  userid: string;
  name: string;
  phone: string;
  adminId: number | null;
  data: Record<string, any>;
}

export interface OrgBackfillPlan {
  adminUpdates: AdminQywxUpdate[];
  adminUnchanged: number;
  staffUpdates: StaffQywxUpdate[];
  staffUnchanged: number;
  staffCreates: StaffPlaceholderCreate[];
  conflicts: BackfillConflict[];
  failures: BackfillFailure[];
  /** 企微 userid 身份键写入计划（personId 唯一可确定时，全量回写同样补齐） */
  identities: MemberIdentityWrite[];
}

/**
 * 纯逻辑：规划成员 base_sys_user.qywxUserId 回写。
 * - 主账号（adminIds min id）先处理且必须写成功（空→写 / 同值→unchanged）；
 *   主账号缺失或已有不同值冲突时，同成员其余旧账号跳过，避免只写次账号造成不一致；
 * - 其余旧账号沿用「空或同值才写、不同记冲突不覆盖」。
 */
function planMemberAdminBackfill(
  member: OrgMember,
  sortedAdminIds: number[],
  adminById: Map<number, any>,
  plan: {
    adminUpdates: AdminQywxUpdate[];
    adminUnchanged: number;
    conflicts: BackfillConflict[];
    failures: BackfillFailure[];
  }
) {
  const primaryAdminId = sortedAdminIds.length ? sortedAdminIds[0] : null;
  let primaryBlocked = false;
  for (const aid of sortedAdminIds) {
    if (primaryBlocked) break;
    const isPrimary = aid === primaryAdminId;
    const row = adminById.get(aid);
    if (!row) {
      plan.failures.push({
        scope: 'base_sys_user',
        target: `base_sys_user#${aid}`,
        errcode: 'ROW_MISSING',
        errmsg: '管理员行不存在（可能已被删除）',
      });
      if (isPrimary) primaryBlocked = true;
      continue;
    }
    const current = orgTrimStr(row.qywxUserId);
    if (!current) {
      plan.adminUpdates.push({
        adminId: aid,
        userid: member.userid,
        name: member.name,
        phone: member.phone,
        previous: '',
        memberKey: member.userid,
      });
    } else if (current === member.userid) {
      plan.adminUnchanged++;
    } else {
      plan.conflicts.push({
        scope: 'base_sys_user',
        target: `base_sys_user#${aid}`,
        name: member.name,
        phone: member.phone,
        userid: member.userid,
        current,
        reason: 'base_sys_user.qywxUserId 已有不同值，跳过不覆盖',
      });
      if (isPrimary) primaryBlocked = true;
    }
  }
}

/**
 * 纯逻辑：规划成员 base_person_identity(wecom_userid) 写入（仅当 personId 唯一可确定时）。
 */
function planMemberIdentityWrites(
  member: OrgMember,
  sortedAdminIds: number[],
  adminById: Map<number, any>,
  linkedStaff: any[],
  plan: {
    conflicts: BackfillConflict[];
    identities: MemberIdentityWrite[];
  }
) {
  const personIdSet = new Set<number>();
  for (const aid of sortedAdminIds) {
    const row = adminById.get(aid);
    if (row && Number(row.personId) > 0) {
      personIdSet.add(Number(row.personId));
    }
  }
  for (const s of linkedStaff || []) {
    if (Number(s.personId) > 0) personIdSet.add(Number(s.personId));
  }
  const personIdList = Array.from(personIdSet).sort((a, b) => a - b);
  let targetPersonId: number | null = null;
  if (personIdList.length === 1) {
    targetPersonId = personIdList[0];
  } else if (personIdList.length > 1) {
    plan.conflicts.push({
      scope: 'base_person_identity',
      target: `person:${member.userid}`,
      name: member.name,
      phone: member.phone,
      userid: member.userid,
      current: personIdList.join(','),
      reason: '成员关联多个人员主档，跳过写 wecom_userid 身份键',
    });
  }
  if (targetPersonId == null) return;
  const pushIdentity = (
    sourceTable: 'base_sys_user' | 'staff_staff',
    sourceId: number,
    rowPersonId: any
  ) => {
    const bound = Number(rowPersonId);
    if (Number.isFinite(bound) && bound > 0 && bound !== targetPersonId) {
      plan.conflicts.push({
        scope: 'base_person_identity',
        target: `${sourceTable}#${sourceId}`,
        name: member.name,
        phone: member.phone,
        userid: member.userid,
        current: String(bound),
        reason: `来源行已绑定其他人员主档（${bound}），跳过写 wecom_userid 身份键`,
      });
      return;
    }
    plan.identities.push({
      personId: targetPersonId as number,
      userid: member.userid,
      sourceTable,
      sourceId,
      name: member.name,
      phone: member.phone,
    });
  };
  for (const aid of sortedAdminIds) {
    const row = adminById.get(aid);
    if (row) pushIdentity('base_sys_user', aid, row.personId);
  }
  for (const s of linkedStaff || []) {
    pushIdentity('staff_staff', Number(s.id), s.personId);
  }
}

export interface WecomOrgBackfillStats {
  members: number;
  adminUpdate: number;
  adminUnchanged: number;
  adminConflict: number;
  staffUpdate: number;
  staffUnchanged: number;
  staffConflict: number;
  staffCreate: number;
  conflicts: number;
  failures: number;
}

export interface OrgBackfillResult {
  generatedAt: string;
  applied: boolean;
  model: { members: number };
  stats: WecomOrgBackfillStats;
  conflicts: BackfillConflict[];
  failures: BackfillFailure[];
  samples: {
    adminUpdates: AdminQywxUpdate[];
    staffUpdates: StaffQywxUpdate[];
    staffCreates: Array<Omit<StaffPlaceholderCreate, 'data'>>;
  };
}

/** 样例清单截断长度（完整数量见 stats） */
const SAMPLE_LIMIT = 100;

/**
 * 纯逻辑：根据模型成员与当前 mono 行计算回写计划（不访问数据库）
 *
 * 规则（幂等、不覆盖冲突）：
 * - base_sys_user：成员所有 adminIds 行仅在 qywxUserId 为空或等于模型 userid 时写；
 *   非空且不同 → 记冲突跳过不覆盖；
 * - staff_staff：成员关联行（adminId ∈ adminIds 或规范化手机号等于成员手机号，未删除）
 *   同样仅在空/相同时写，非空不同 → 冲突跳过；
 * - 若成员没有任何关联员工端行 → 计划新建一条占位行，字段与员工端企微登录
 *   claimWecomIdentityInner 新建占位行一致：openid=''、unionid=`qywx-${userid}`、
 *   nickname=姓名、avatar=''、gender=0、phone=手机号、adminId=主 admin id（有则填）、
 *   personId=主 admin 已有 personId（有则填）、qywxUserId=userid、status=1、isDeleted=0；
 * - 员工行同时匹配多个成员（手机号与 adminId 分属不同成员）→ 冲突跳过，避免误写。
 */
export function planOrgBackfill(
  model: Pick<OrgModel, 'members'>,
  adminRows: any[],
  staffRows: any[]
): OrgBackfillPlan {
  const plan: OrgBackfillPlan = {
    adminUpdates: [],
    adminUnchanged: 0,
    staffUpdates: [],
    staffUnchanged: 0,
    staffCreates: [],
    conflicts: [],
    failures: [],
    identities: [],
  };

  const members: OrgMember[] = model.members || [];
  const adminById = new Map<number, any>();
  for (const row of adminRows || []) {
    adminById.set(Number(row.id), row);
  }
  const activeStaff = (staffRows || [])
    .filter(s => Number(s.isDeleted ?? 0) !== 1)
    .sort((a, b) => Number(a.id) - Number(b.id));

  const phoneToMember = new Map<string, OrgMember>();
  const adminIdToMember = new Map<number, OrgMember>();
  for (const m of members) {
    if (m.phone) phoneToMember.set(m.phone, m);
    for (const id of m.adminIds || []) {
      adminIdToMember.set(Number(id), m);
    }
  }

  // 员工行归属：手机号优先/ adminId 反查；交叉命中多个成员视为冲突
  const staffByMember = new Map<string, any[]>();
  const memberHasAnyStaff = new Set<string>();
  for (const s of activeStaff) {
    const phone = orgNormalizePhone(s.phone);
    const candidates = new Set<OrgMember>();
    if (phone && phoneToMember.has(phone)) {
      candidates.add(phoneToMember.get(phone) as OrgMember);
    }
    const aid = s.adminId == null ? null : Number(s.adminId);
    if (aid != null && adminIdToMember.has(aid)) {
      candidates.add(adminIdToMember.get(aid) as OrgMember);
    }
    if (candidates.size === 1) {
      const m = [...candidates][0];
      memberHasAnyStaff.add(m.userid);
      if (!staffByMember.has(m.userid)) staffByMember.set(m.userid, []);
      (staffByMember.get(m.userid) as any[]).push(s);
    } else if (candidates.size > 1) {
      const list = [...candidates];
      for (const m of list) memberHasAnyStaff.add(m.userid);
      plan.conflicts.push({
        scope: 'staff_staff',
        target: `staff_staff#${s.id}`,
        name: list.map(m => m.name).join('/'),
        phone: orgTrimStr(s.phone),
        userid: list.map(m => m.userid).join('/'),
        current: orgTrimStr(s.qywxUserId),
        reason:
          '员工行同时匹配多个成员（手机号与 adminId 分属不同成员），跳过不写',
      });
    }
  }

  for (const m of members) {
    // a) base_sys_user：成员所有 admin 身份行（按 id 升序，主账号=min id 先处理）
    const sortedAdminIds = (m.adminIds || [])
      .map(id => Number(id))
      .filter(id => Number.isFinite(id) && id > 0)
      .sort((a, b) => a - b);
    planMemberAdminBackfill(m, sortedAdminIds, adminById, plan);

    // b) staff_staff：成员关联员工端行
    const linked = staffByMember.get(m.userid) || [];
    for (const s of linked) {
      const current = orgTrimStr(s.qywxUserId);
      if (!current) {
        plan.staffUpdates.push({
          staffId: Number(s.id),
          userid: m.userid,
          name: m.name,
          phone: m.phone,
          previous: '',
        });
      } else if (current === m.userid) {
        plan.staffUnchanged++;
      } else {
        plan.conflicts.push({
          scope: 'staff_staff',
          target: `staff_staff#${s.id}`,
          name: m.name,
          phone: m.phone,
          userid: m.userid,
          current,
          reason: 'staff_staff.qywxUserId 已有不同值，跳过不覆盖',
        });
      }
    }

    // d) base_person_identity(wecom_userid)：全量回写同样补齐
    planMemberIdentityWrites(m, sortedAdminIds, adminById, linked, plan);

    // c) 无关联员工行 → 补建占位行
    if (memberHasAnyStaff.has(m.userid)) continue;

    // 防止把同一 userid 写到另一条无关员工行旁造成登录歧义
    const occupied = activeStaff.find(
      s => orgTrimStr(s.qywxUserId) === m.userid
    );
    if (occupied) {
      plan.conflicts.push({
        scope: 'staff_staff',
        target: `staff_staff#${occupied.id}`,
        name: m.name,
        phone: m.phone,
        userid: m.userid,
        current: orgTrimStr(occupied.qywxUserId),
        reason: '企微 userid 已被其他员工行占用，跳过新建占位行',
      });
      continue;
    }

    const adminIds = (m.adminIds || [])
      .map(id => Number(id))
      .filter(id => Number.isFinite(id) && id > 0);
    const primaryAdminId = adminIds.length ? Math.min(...adminIds) : null;
    let personId: number | null = null;
    if (primaryAdminId != null) {
      const primary = adminById.get(primaryAdminId);
      if (primary && Number(primary.personId) > 0) {
        personId = Number(primary.personId);
      } else {
        for (const aid of adminIds) {
          const row = adminById.get(aid);
          if (row && Number(row.personId) > 0) {
            personId = Number(row.personId);
            break;
          }
        }
      }
    }
    const data = {
      openid: '',
      unionid: `qywx-${m.userid}`,
      nickname: m.name || '',
      avatar: '',
      gender: 0,
      phone: m.phone,
      adminId: primaryAdminId,
      personId,
      qywxUserId: m.userid,
      status: 1,
      isDeleted: 0,
    };
    plan.staffCreates.push({
      userid: m.userid,
      name: m.name,
      phone: m.phone,
      adminId: primaryAdminId,
      data,
    });
  }

  return plan;
}

/** 企微 userid 身份键写入计划项（base_person_identity） */
export interface MemberIdentityWrite {
  personId: number;
  userid: string;
  sourceTable: 'base_sys_user' | 'staff_staff';
  sourceId: number;
  name: string;
  phone: string;
}

/** 单个成员的回填计划（成员写企微成功后立即执行） */
export interface OrgMemberBackfillPlan {
  adminUpdates: AdminQywxUpdate[];
  adminUnchanged: number;
  staffUpdates: StaffQywxUpdate[];
  staffUnchanged: number;
  staffCreates: StaffPlaceholderCreate[];
  conflicts: BackfillConflict[];
  failures: BackfillFailure[];
  identities: MemberIdentityWrite[];
}

/**
 * 纯逻辑：计算单个成员的自动回填计划（口径与 planOrgBackfill 完全一致）
 *
 * 与 planOrgBackfill 的差异仅为按单成员过滤：
 * - adminRows 只需传入该成员 adminIds 的行；
 * - staffRows 只需传入手机号/adminId/userid 相关的行（含冲突行）；
 * - 成员关联多个 personId 时记冲突跳过写身份键，不猜。
 */
export function planMemberBackfill(
  model: Pick<OrgModel, 'members'>,
  member: OrgMember,
  adminRows: any[],
  staffRows: any[]
): OrgMemberBackfillPlan {
  const plan: OrgMemberBackfillPlan = {
    adminUpdates: [],
    adminUnchanged: 0,
    staffUpdates: [],
    staffUnchanged: 0,
    staffCreates: [],
    conflicts: [],
    failures: [],
    identities: [],
  };

  const adminById = new Map<number, any>();
  for (const row of adminRows || []) {
    adminById.set(Number(row.id), row);
  }
  const activeStaff = (staffRows || [])
    .filter(s => Number(s.isDeleted ?? 0) !== 1)
    .sort((a, b) => Number(a.id) - Number(b.id));

  const members: OrgMember[] = model.members || [];
  const phoneToMember = new Map<string, OrgMember>();
  const adminIdToMember = new Map<number, OrgMember>();
  for (const m of members) {
    if (m.phone) phoneToMember.set(m.phone, m);
    for (const id of m.adminIds || []) {
      adminIdToMember.set(Number(id), m);
    }
  }

  // 员工行归属：仅保留唯一命中当前成员的行；交叉命中多个成员记冲突
  const linked: any[] = [];
  let memberHasAnyStaff = false;
  for (const s of activeStaff) {
    const phone = orgNormalizePhone(s.phone);
    const candidates = new Set<OrgMember>();
    if (phone && phoneToMember.has(phone)) {
      candidates.add(phoneToMember.get(phone) as OrgMember);
    }
    const aid = s.adminId == null ? null : Number(s.adminId);
    if (aid != null && adminIdToMember.has(aid)) {
      candidates.add(adminIdToMember.get(aid) as OrgMember);
    }
    if (candidates.size === 1) {
      const m = [...candidates][0];
      if (m.userid === member.userid) {
        memberHasAnyStaff = true;
        linked.push(s);
      }
    } else if (candidates.size > 1) {
      const list = [...candidates];
      if (list.some(m => m.userid === member.userid)) {
        plan.conflicts.push({
          scope: 'staff_staff',
          target: `staff_staff#${s.id}`,
          name: list.map(m => m.name).join('/'),
          phone: orgTrimStr(s.phone),
          userid: list.map(m => m.userid).join('/'),
          current: orgTrimStr(s.qywxUserId),
          reason:
            '员工行同时匹配多个成员（手机号与 adminId 分属不同成员），跳过不写',
        });
      }
    }
  }

  // a) base_sys_user（按 id 升序，主账号=min id 先处理）
  const sortedAdminIds = (member.adminIds || [])
    .map(id => Number(id))
    .filter(id => Number.isFinite(id) && id > 0)
    .sort((a, b) => a - b);
  planMemberAdminBackfill(member, sortedAdminIds, adminById, plan);

  // b) staff_staff：成员关联员工端行
  for (const s of linked) {
    const current = orgTrimStr(s.qywxUserId);
    if (!current) {
      plan.staffUpdates.push({
        staffId: Number(s.id),
        userid: member.userid,
        name: member.name,
        phone: member.phone,
        previous: '',
      });
    } else if (current === member.userid) {
      plan.staffUnchanged++;
    } else {
      plan.conflicts.push({
        scope: 'staff_staff',
        target: `staff_staff#${s.id}`,
        name: member.name,
        phone: member.phone,
        userid: member.userid,
        current,
        reason: 'staff_staff.qywxUserId 已有不同值，跳过不覆盖',
      });
    }
  }

  // c) 无关联员工行 → 补建占位行（与 planOrgBackfill 一致）
  if (!memberHasAnyStaff) {
    const occupied = activeStaff.find(
      s => orgTrimStr(s.qywxUserId) === member.userid
    );
    if (occupied) {
      plan.conflicts.push({
        scope: 'staff_staff',
        target: `staff_staff#${occupied.id}`,
        name: member.name,
        phone: member.phone,
        userid: member.userid,
        current: orgTrimStr(occupied.qywxUserId),
        reason: '企微 userid 已被其他员工行占用，跳过新建占位行',
      });
    } else {
      const adminIds = (member.adminIds || [])
        .map(id => Number(id))
        .filter(id => Number.isFinite(id) && id > 0);
      const primaryAdminId = adminIds.length ? Math.min(...adminIds) : null;
      let personId: number | null = null;
      if (primaryAdminId != null) {
        const primary = adminById.get(primaryAdminId);
        if (primary && Number(primary.personId) > 0) {
          personId = Number(primary.personId);
        } else {
          for (const aid of adminIds) {
            const row = adminById.get(aid);
            if (row && Number(row.personId) > 0) {
              personId = Number(row.personId);
              break;
            }
          }
        }
      }
      const data = {
        openid: '',
        unionid: `qywx-${member.userid}`,
        nickname: member.name || '',
        avatar: '',
        gender: 0,
        phone: member.phone,
        adminId: primaryAdminId,
        personId,
        qywxUserId: member.userid,
        status: 1,
        isDeleted: 0,
      };
      plan.staffCreates.push({
        userid: member.userid,
        name: member.name,
        phone: member.phone,
        adminId: primaryAdminId,
        data,
      });
    }
  }

  // d) base_person_identity(wecom_userid)：仅当 personId 唯一可确定时写
  planMemberIdentityWrites(member, sortedAdminIds, adminById, linked, plan);

  return plan;
}

/** 单成员回填落库（逐条失败/冲突不中断；身份键写入走 BasePersonService.bindIdentity 唯一性校验） */
async function applyOrgMemberBackfill(
  plan: OrgMemberBackfillPlan,
  adminRepo: Repository<BaseSysUserEntity>,
  staffRepo: Repository<StaffStaffEntity>,
  bindIdentity?: (input: BindIdentityInput) => Promise<BindIdentityResult>
): Promise<MemberBackfillOutcome> {
  let adminUpdated = 0;
  let staffUpdated = 0;
  let staffCreated = 0;
  const conflicts: BackfillConflict[] = [...plan.conflicts];
  const failures: BackfillFailure[] = [...plan.failures];
  const failedAdminMembers = new Set<string>();

  for (const item of plan.adminUpdates) {
    if (item.memberKey && failedAdminMembers.has(item.memberKey)) continue;
    try {
      await adminRepo.update({ id: item.adminId }, { qywxUserId: item.userid });
      adminUpdated++;
    } catch (e: any) {
      if (item.memberKey) failedAdminMembers.add(item.memberKey);
      failures.push({
        scope: 'base_sys_user',
        target: `base_sys_user#${item.adminId}`,
        errcode: 'UPDATE_FAILED',
        errmsg: e?.message || String(e),
      });
    }
  }
  for (const item of plan.staffUpdates) {
    try {
      await staffRepo.update({ id: item.staffId }, { qywxUserId: item.userid });
      staffUpdated++;
    } catch (e: any) {
      failures.push({
        scope: 'staff_staff',
        target: `staff_staff#${item.staffId}`,
        errcode: 'UPDATE_FAILED',
        errmsg: e?.message || String(e),
      });
    }
  }
  for (const item of plan.staffCreates) {
    try {
      await staffRepo.save({ ...item.data } as any);
      staffCreated++;
    } catch (e: any) {
      failures.push({
        scope: 'staff_staff',
        target: `placeholder:${item.userid}`,
        errcode: 'CREATE_FAILED',
        errmsg: e?.message || String(e),
      });
    }
  }

  if (bindIdentity) {
    for (const item of plan.identities) {
      const target = `${item.sourceTable}#${item.sourceId}`;
      try {
        const res = await bindIdentity({
          personId: item.personId,
          identityType: 'wecom_userid',
          identityValue: item.userid,
          sourceTable: item.sourceTable,
          sourceId: item.sourceId,
          verified: 1,
        });
        if (!res.ok) {
          if (res.reason === 'CONFLICT') {
            conflicts.push({
              scope: 'base_person_identity',
              target,
              name: item.name,
              phone: item.phone,
              userid: item.userid,
              current: (res.conflictPersonIds || []).join(','),
              reason: `wecom_userid ${item.userid} 已绑定其他人员主档，跳过不写`,
            });
          } else {
            failures.push({
              scope: 'base_person_identity',
              target,
              errcode: res.reason || 'INVALID',
              errmsg: '写 wecom_userid 身份键参数不合法',
            });
          }
        }
      } catch (e: any) {
        failures.push({
          scope: 'base_person_identity',
          target,
          errcode: 'UPDATE_FAILED',
          errmsg: e?.message || String(e),
        });
      }
    }
  }

  return { adminUpdated, staffUpdated, staffCreated, conflicts, failures };
}

/** 将回写计划落库（逐条只写 qywxUserId 或插入占位行，任何失败记入 failures 不中断其它成员） */
async function applyOrgBackfill(
  plan: OrgBackfillPlan,
  adminRepo: Repository<BaseSysUserEntity>,
  staffRepo: Repository<StaffStaffEntity>,
  bindIdentity?: (input: BindIdentityInput) => Promise<BindIdentityResult>
): Promise<{
  adminUpdated: number;
  staffUpdated: number;
  staffCreated: number;
  conflicts: BackfillConflict[];
  failures: BackfillFailure[];
}> {
  const conflicts: BackfillConflict[] = [...plan.conflicts];
  const failures: BackfillFailure[] = [...plan.failures];
  const failedAdminMembers = new Set<string>();
  let adminUpdated = 0;
  let staffUpdated = 0;
  let staffCreated = 0;

  for (const item of plan.adminUpdates) {
    // 同一成员主干写失败后，跳过其余旧账号，避免部分写入
    if (item.memberKey && failedAdminMembers.has(item.memberKey)) continue;
    try {
      // 只写 qywxUserId，不触碰昵称/手机号/状态等其它字段
      await adminRepo.update({ id: item.adminId }, { qywxUserId: item.userid });
      adminUpdated++;
    } catch (e: any) {
      if (item.memberKey) failedAdminMembers.add(item.memberKey);
      failures.push({
        scope: 'base_sys_user',
        target: `base_sys_user#${item.adminId}`,
        errcode: 'UPDATE_FAILED',
        errmsg: e?.message || String(e),
      });
    }
  }

  for (const item of plan.staffUpdates) {
    try {
      await staffRepo.update({ id: item.staffId }, { qywxUserId: item.userid });
      staffUpdated++;
    } catch (e: any) {
      failures.push({
        scope: 'staff_staff',
        target: `staff_staff#${item.staffId}`,
        errcode: 'UPDATE_FAILED',
        errmsg: e?.message || String(e),
      });
    }
  }

  for (const item of plan.staffCreates) {
    try {
      await staffRepo.save({ ...item.data } as any);
      staffCreated++;
    } catch (e: any) {
      failures.push({
        scope: 'staff_staff',
        target: `placeholder:${item.userid}`,
        errcode: 'CREATE_FAILED',
        errmsg: e?.message || String(e),
      });
    }
  }

  if (bindIdentity) {
    for (const item of plan.identities) {
      const target = `${item.sourceTable}#${item.sourceId}`;
      try {
        const res = await bindIdentity({
          personId: item.personId,
          identityType: 'wecom_userid',
          identityValue: item.userid,
          sourceTable: item.sourceTable,
          sourceId: item.sourceId,
          verified: 1,
        });
        if (!res.ok) {
          if (res.reason === 'CONFLICT') {
            conflicts.push({
              scope: 'base_person_identity',
              target,
              name: item.name,
              phone: item.phone,
              userid: item.userid,
              current: (res.conflictPersonIds || []).join(','),
              reason: `wecom_userid ${item.userid} 已绑定其他人员主档，跳过不写`,
            });
          } else {
            failures.push({
              scope: 'base_person_identity',
              target,
              errcode: res.reason || 'INVALID',
              errmsg: '写 wecom_userid 身份键参数不合法',
            });
          }
        }
      } catch (e: any) {
        failures.push({
          scope: 'base_person_identity',
          target,
          errcode: 'UPDATE_FAILED',
          errmsg: e?.message || String(e),
        });
      }
    }
  }

  return { adminUpdated, staffUpdated, staffCreated, conflicts, failures };
}

function buildResult(
  model: Pick<OrgModel, 'members'>,
  plan: OrgBackfillPlan,
  applied: boolean,
  counts: { adminUpdated: number; staffUpdated: number; staffCreated: number },
  failures: BackfillFailure[],
  conflicts: BackfillConflict[] = plan.conflicts
): OrgBackfillResult {
  const conflictsByScope = (scope: 'base_sys_user' | 'staff_staff') =>
    conflicts.filter(c => c.scope === scope).length;
  const stats: WecomOrgBackfillStats = {
    members: (model.members || []).length,
    adminUpdate: applied ? counts.adminUpdated : plan.adminUpdates.length,
    adminUnchanged: plan.adminUnchanged,
    adminConflict: conflictsByScope('base_sys_user'),
    staffUpdate: applied ? counts.staffUpdated : plan.staffUpdates.length,
    staffUnchanged: plan.staffUnchanged,
    staffConflict: conflictsByScope('staff_staff'),
    staffCreate: applied ? counts.staffCreated : plan.staffCreates.length,
    conflicts: conflicts.length,
    failures: failures.length,
  };
  return {
    generatedAt: formatDateTime(),
    applied,
    model: { members: (model.members || []).length },
    stats,
    conflicts,
    failures,
    samples: {
      adminUpdates: plan.adminUpdates.slice(0, SAMPLE_LIMIT),
      staffUpdates: plan.staffUpdates.slice(0, SAMPLE_LIMIT),
      staffCreates: plan.staffCreates.slice(0, SAMPLE_LIMIT).map(c => ({
        userid: c.userid,
        name: c.name,
        phone: c.phone,
        adminId: c.adminId,
      })),
    },
  };
}

/**
 * 企微 userid 回写 mono 服务
 *
 * 把通讯录同步用的确定性 userid（u<minAdminId>/e<minExpertId>/g<guideId>）
 * 回写到 base_sys_user.qywxUserId 与 staff_staff.qywxUserId，并为没有员工端行的
 * 成员补建占位 staff_staff 行，使员工端企微登录（staff/service/login.ts 的
 * qywxLogin）第一步/第二步直接命中身份，不再依赖手机号无感认领。
 *
 * 幂等、不覆盖冲突、只写 qywxUserId / 新增占位行；不修改其它字段；
 * 全部写操作在单个事务内完成，日志记录 type=BACKFILL。
 */
@Provide()
export class WecomOrgBackfillService extends BaseService {
  @InjectEntityModel(BaseSysUserEntity)
  adminEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(StaffStaffEntity)
  staffEntity: Repository<StaffStaffEntity>;

  @InjectEntityModel(WecomOrgSyncLogEntity)
  logEntity: Repository<WecomOrgSyncLogEntity>;

  @InjectDataSource()
  dataSource: DataSource;

  @Inject()
  modelService: WecomOrgModelService;

  @Inject()
  basePersonService: BasePersonService;

  @Inject()
  orgProjectionService: OrgProjectionService;

  @Inject()
  ctx: Context;

  @Logger()
  logger: ILogger;

  /** 读取公共状态并计算计划（apply=false 只读，apply=true 时 repos 来自事务） */
  private async computeBackfill(
    model: Pick<OrgModel, 'members'>,
    adminRepo: Repository<BaseSysUserEntity>,
    staffRepo: Repository<StaffStaffEntity>,
    apply: boolean
  ): Promise<OrgBackfillResult> {
    const members: OrgMember[] = model.members || [];
    const adminIds = Array.from(
      new Set(members.flatMap(m => (m.adminIds || []).map(id => Number(id))))
    ).filter(id => Number.isFinite(id) && id > 0);

    const adminRows = adminIds.length
      ? await adminRepo.find({ where: { id: In(adminIds) } })
      : [];
    const staffRows = await staffRepo.find({ order: { id: 'ASC' } });

    const plan = planOrgBackfill(model, adminRows as any[], staffRows as any[]);
    if (!apply) {
      return buildResult(
        model,
        plan,
        false,
        { adminUpdated: 0, staffUpdated: 0, staffCreated: 0 },
        plan.failures,
        plan.conflicts
      );
    }
    const bindIdentity = this.basePersonService?.bindIdentity
      ? (input: BindIdentityInput) =>
          (this.basePersonService as BasePersonService).bindIdentity(input)
      : undefined;
    const applied = await applyOrgBackfill(
      plan,
      adminRepo,
      staffRepo,
      bindIdentity
    );
    return buildResult(
      model,
      plan,
      true,
      applied,
      applied.failures,
      applied.conflicts
    );
  }

  private getOperator(): { operatorId: number | null; operatorName: string } {
    const admin = (this.ctx as any)?.admin || {};
    const operatorId = Number(admin.userId) || null;
    const operatorName =
      orgTrimStr(admin.name) ||
      orgTrimStr(admin.username) ||
      (operatorId ? `user#${operatorId}` : 'system');
    return { operatorId, operatorName };
  }

  /**
   * 创建「成员写企微成功后立即回填」执行器：
   * - 口径复用 planOrgBackfill（仅空值/同值写，不同值记冲突跳过并写日志）；
   * - 额外写 base_person_identity(wecom_userid)（personId 唯一可确定时，经 bindIdentity 唯一性校验）；
   * - 每次调用只查该成员相关行，幂等可重复执行；任何冲突/失败汇总返回，不抛错。
   */
  createMemberBackfiller(model: Pick<OrgModel, 'members'>) {
    return async (
      member: OrgMember,
      action: 'created' | 'updated'
    ): Promise<MemberBackfillOutcome> => {
      const adminIds = Array.from(
        new Set(
          (member.adminIds || [])
            .map(id => Number(id))
            .filter(id => Number.isFinite(id) && id > 0)
        )
      );
      const adminRows = adminIds.length
        ? await this.adminEntity.find({ where: { id: In(adminIds) } })
        : [];
      const where: any[] = [{ qywxUserId: member.userid }];
      if (member.phone) where.push({ phone: member.phone });
      if (adminIds.length) where.push({ adminId: In(adminIds) });
      const staffRows = await this.staffEntity.find({
        where,
        order: { id: 'ASC' },
      } as any);
      const plan = planMemberBackfill(
        model,
        member,
        adminRows as any[],
        staffRows as any[]
      );
      const bindIdentity = this.basePersonService?.bindIdentity
        ? (input: BindIdentityInput) =>
            this.basePersonService.bindIdentity(input)
        : undefined;
      const outcome = await applyOrgMemberBackfill(
        plan,
        this.adminEntity,
        this.staffEntity,
        bindIdentity
      );
      for (const c of outcome.conflicts || []) {
        this.logger?.warn?.(
          `[wecomorg] 自动回填冲突跳过：${c.scope} ${c.target || ''} userid=${
            c.userid
          } 现值=${c.current} ${c.reason || ''}`
        );
      }
      for (const f of outcome.failures || []) {
        this.logger?.warn?.(
          `[wecomorg] 自动回填失败：${f.scope} ${f.target} ${f.errcode} ${f.errmsg}`
        );
      }
      this.logger?.info?.(
        `[wecomorg] 自动回填(${action}) ${member.userid} ${
          member.name
        }：adminUpdate=${outcome.adminUpdated || 0} staffUpdate=${
          outcome.staffUpdated || 0
        } staffCreate=${outcome.staffCreated || 0} conflicts=${
          (outcome.conflicts || []).length
        } failures=${(outcome.failures || []).length}`
      );
      return outcome;
    };
  }

  /** 预览回写：只读计算将更新/新建/冲突的数量与清单，不改库 */
  async preview(): Promise<OrgBackfillResult> {
    const model = await this.modelService.loadModel();
    const result = await this.computeBackfill(
      model,
      this.adminEntity,
      this.staffEntity,
      false
    );
    this.logger?.info?.(
      `[wecomorg] 预览回写企微 userid：members=${result.stats.members} adminUpdate=${result.stats.adminUpdate} staffUpdate=${result.stats.staffUpdate} staffCreate=${result.stats.staffCreate} conflicts=${result.stats.conflicts}`
    );
    return result;
  }

  /** 执行回写：需请求体 confirm === true；单事务落库并写 BACKFILL 日志 */
  async backfill(params: any = {}) {
    if (params?.confirm !== true) {
      throw new CoolCommException(
        '请确认后执行回写（请求体需携带 confirm: true）'
      );
    }
    const operator = this.getOperator();
    const startedAt = formatDateTime();
    const model = await this.modelService.loadModel();
    let result: OrgBackfillResult;
    try {
      result = await this.dataSource.transaction(async manager => {
        const adminRepo = manager.getRepository(BaseSysUserEntity);
        const staffRepo = manager.getRepository(StaffStaffEntity);
        return await this.computeBackfill(model, adminRepo, staffRepo, true);
      });
    } catch (e: any) {
      const errmsg = e?.message || String(e);
      this.logger?.error?.(`[wecomorg] 回写企微 userid 事务失败：${errmsg}`);
      try {
        await this.logEntity.save({
          type: 'BACKFILL',
          status: 'FAILED',
          operatorId: operator.operatorId,
          operatorName: operator.operatorName,
          summary: {
            kind: 'backfill',
            model: { members: (model.members || []).length },
            error: errmsg,
          },
          errors: [
            {
              scope: 'backfill',
              target: '',
              errcode: 'BACKFILL_FAILED',
              errmsg,
            },
          ],
          startedAt,
          finishedAt: formatDateTime(),
        } as any);
      } catch (logErr: any) {
        this.logger?.warn?.(
          `[wecomorg] 写回写失败日志失败：${logErr?.message || logErr}`
        );
      }
      throw new CoolCommException(`回写企微 userid 失败：${errmsg}`);
    }

    const finishedAt = formatDateTime();
    const writes =
      result.stats.adminUpdate +
      result.stats.staffUpdate +
      result.stats.staffCreate;
    const status =
      result.failures.length === 0
        ? 'SUCCESS'
        : writes > 0
        ? 'PARTIAL'
        : 'FAILED';

    let logId: number | null = null;
    try {
      const log = await this.logEntity.save({
        type: 'BACKFILL',
        status,
        operatorId: operator.operatorId,
        operatorName: operator.operatorName,
        summary: {
          kind: 'backfill',
          model: result.model,
          stats: result.stats,
          conflicts: result.conflicts,
          samples: result.samples,
        },
        errors: result.failures.map(f => ({ ...f })),
        startedAt,
        finishedAt,
      } as any);
      logId = Number(log.id) || null;
    } catch (e: any) {
      this.logger?.warn?.(`[wecomorg] 写回写记录日志失败：${e?.message || e}`);
    }

    this.logger?.info?.(
      `[wecomorg] 回写企微 userid 完成：adminUpdate=${result.stats.adminUpdate} staffUpdate=${result.stats.staffUpdate} staffCreate=${result.stats.staffCreate} conflicts=${result.stats.conflicts} failures=${result.stats.failures} status=${status}`
    );
    // 回写成功后主动触发一次组织人员投影（增量；失败不影响回写结果）
    try {
      await this.orgProjectionService?.triggerAfterOrgSync?.();
    } catch (e: any) {
      this.logger?.warn?.(
        `[wecomorg] 回写后触发组织投影失败（忽略）：${e?.message || e}`
      );
    }
    return { logId, status, ...result };
  }
}
