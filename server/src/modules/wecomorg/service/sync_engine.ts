/**
 * 企微通讯录同步 / 清理引擎（纯逻辑，不依赖 TypeORM / Midway）
 *
 * 与一次性脚本 server/scripts/push-wecom-org.mjs 的 runPush / runCleanup 行为一致，
 * 但去掉 CLI 打印，改为返回结构化计划/统计并支持进度回调，供：
 * - 管理端「预览差异」（apply=false，只读）；
 * - 后台异步「同步到企微」（apply=true）；
 * - 「清理上次错导的扁平数据」（apply=true & yes=true，破坏性）。
 */

import { BATCH_DELETE_SIZE, WecomOrgApiError, errorDetail } from './client';
import { OrgMember, OrgModel, orgTrimStr } from './model';

export const MODEL_USERID_RE = /^[ueg]\d+$/;

/** 企微部门 id 持久化适配器（dealerId ↔ wecomDeptId） */
export interface DeptMapAdapter {
  /** 读取全量映射：dealerId → 企微部门 id */
  load(): Promise<Map<number, number>>;
  /** 幂等写入/更新映射 */
  upsert(dealerId: number, wecomDeptId: number): Promise<void>;
  /** cleanup 删除企微部门后按企微部门 id 清理映射 */
  removeByWecomDeptIds(wecomDeptIds: number[]): Promise<void>;
}

/** 成员写企微成功后自动回填的冲突条目 */
export interface MemberBackfillConflict {
  scope: string;
  target?: string;
  userid: string;
  name?: string;
  current: string;
  reason?: string;
}

/** 成员写企微成功后自动回填的失败条目 */
export interface MemberBackfillFailure {
  scope: string;
  target: string;
  errcode: number | string;
  errmsg: string;
}

/** 成员写企微成功后自动回填结果（由调用方汇总进同步报告） */
export interface MemberBackfillOutcome {
  adminUpdated?: number;
  staffUpdated?: number;
  staffCreated?: number;
  conflicts?: MemberBackfillConflict[];
  failures?: MemberBackfillFailure[];
}

export interface FailureEntry {
  scope: string;
  target: string;
  errcode: number | string;
  errmsg: string;
}

export interface ConflictEntry {
  userid: string;
  name: string;
  mobile: string;
  existing: string;
}

export interface SkipEntry {
  scope: string;
  target: string;
  reason: string;
}

/** 失败与冲突收集器 */
export class SyncReport {
  failures: FailureEntry[] = [];
  conflicts: ConflictEntry[] = [];
  skips: SkipEntry[] = [];

  fail(scope: string, target: string, err: any, detail?: string): void {
    const { errcode, errmsg } = errorDetail(err);
    this.failures.push({
      scope,
      target: orgTrimStr(target),
      errcode,
      errmsg: detail ? `${errmsg}；${detail}` : errmsg,
    });
  }

  conflict(entry: ConflictEntry): void {
    this.conflicts.push(entry);
  }

  skip(scope: string, target: string, reason: string): void {
    this.skips.push({
      scope,
      target: orgTrimStr(target),
      reason: orgTrimStr(reason),
    });
  }
}

export interface SyncProgress {
  phase: string;
  current?: number;
  total?: number;
  message?: string;
  deptStats?: any;
  memberStats?: any;
  stats?: any;
}

export interface WecomDirectoryClientLike {
  listDepartments(): Promise<any[]>;
  listUsers(): Promise<any[]>;
  createDepartment(payload: {
    name: string;
    parentid: number;
    order?: number;
  }): Promise<any>;
  updateDepartment?(payload: {
    id: number;
    name?: string;
    parentid?: number;
    order?: number;
  }): Promise<any>;
  deleteDepartment(id: number): Promise<any>;
  createUser(payload: any): Promise<any>;
  updateUser(payload: any): Promise<any>;
  batchDeleteUsers(useridlist: string[]): Promise<any>;
}

export interface OrgSyncResult {
  dryRun: boolean;
  deptStats: {
    created: number;
    wouldCreate: number;
    reused: number;
    failed: number;
  };
  memberStats: {
    created: number;
    wouldCreate: number;
    updated: number;
    wouldUpdate: number;
    skipped: number;
    unchanged: number;
    conflicts: number;
    failed: number;
  };
  report: SyncReport;
  plan: {
    deptCreate: string[];
    deptReuse: string[];
    memberCreate: string[];
    memberUpdate: string[];
  };
}

export interface OrgCleanupResult {
  dryRun: boolean;
  stats: {
    deletedUsers: number;
    deletedDepts: number;
    skippedDepts: number;
    failed: number;
    candidateUsers: number;
    candidateDepts: number;
    protectedUsers: number;
    protectedDepts: number;
  };
  report: SyncReport;
  candidates: {
    users: { userid: string; name: string; mobile: string; reason: string }[];
    depts: { id: number; name: string; parentid: number; reason: string }[];
  };
}

// ==================== 部门字段比较 ====================

export function sameDepartmentAssignment(
  expectedIds: number[],
  existingUser: any
): boolean {
  const existingIds = Array.isArray(existingUser.department)
    ? existingUser.department.map(Number)
    : [];
  if (existingIds.length !== expectedIds.length) return false;
  const a = [...expectedIds].map(Number).sort((x, y) => x - y);
  const b = [...existingIds].sort((x, y) => x - y);
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  const existingMain =
    existingUser.main_department !== null &&
    existingUser.main_department !== undefined
      ? Number(existingUser.main_department)
      : existingIds.length
      ? existingIds[0]
      : null;
  return existingMain === Number(expectedIds[0]);
}

export function diffUserFields(member: any, existingUser: any): string[] {
  const diffs: string[] = [];
  if (orgTrimStr(existingUser.name) !== member.name) diffs.push('name');
  if (orgTrimStr(existingUser.mobile) !== member.phone) diffs.push('mobile');
  if (orgTrimStr(existingUser.position) !== orgTrimStr(member.title))
    diffs.push('position');
  return diffs;
}

// ==================== 建部门 / 建成员 ====================

export async function runOrgSync(opts: {
  client: WecomDirectoryClientLike;
  model: OrgModel;
  rootParentId: number;
  apply: boolean;
  sampleLimit?: number;
  /** 企微部门 id 持久化适配器（可选；缺省不读写映射） */
  deptMap?: DeptMapAdapter;
  /** 成员 create/update 成功后的回调（可选；用于立即回填 mono 企微 userid/身份键） */
  onMemberSynced?: (
    member: OrgMember,
    action: 'created' | 'updated'
  ) => void | MemberBackfillOutcome | Promise<void | MemberBackfillOutcome>;
  onProgress?: (p: SyncProgress) => void | Promise<void>;
}): Promise<OrgSyncResult> {
  const { client, model, rootParentId, apply, onProgress } = opts;
  const sampleLimit = Math.max(1, opts.sampleLimit ?? 100);
  const report = new SyncReport();
  const depts = await client.listDepartments();
  const users = await client.listUsers();

  // 企微部门 id 映射：读取失败不阻塞同步，退回 (parentid,name) 匹配
  const deptMap = new Map<number, number>();
  if (opts.deptMap) {
    try {
      const loaded = await opts.deptMap.load();
      for (const [dealerId, wecomDeptId] of loaded || []) {
        const d = Number(dealerId);
        const w = Number(wecomDeptId);
        if (Number.isFinite(d) && d > 0 && Number.isFinite(w) && w > 0) {
          deptMap.set(d, w);
        }
      }
    } catch (e) {
      report.fail('dept_map/load', '', e);
    }
  }

  // 仅 apply=true 时写映射；写失败记入 failures 但不中断企微同步
  const persistDeptMap = async (dealerId: number, wecomDeptId: number) => {
    deptMap.set(Number(dealerId), Number(wecomDeptId));
    if (!apply || !opts.deptMap) return;
    try {
      await opts.deptMap.upsert(Number(dealerId), Number(wecomDeptId));
    } catch (e) {
      report.fail('dept_map/upsert', `dealer#${dealerId}`, e);
    }
  };

  const deptStats = { created: 0, wouldCreate: 0, reused: 0, failed: 0 };
  const memberStats = {
    created: 0,
    wouldCreate: 0,
    updated: 0,
    wouldUpdate: 0,
    skipped: 0,
    unchanged: 0,
    conflicts: 0,
    failed: 0,
  };
  const plan: OrgSyncResult['plan'] = {
    deptCreate: [],
    deptReuse: [],
    memberCreate: [],
    memberUpdate: [],
  };

  const notify = async (p: SyncProgress) => {
    if (!onProgress) return;
    try {
      await onProgress(p);
    } catch {
      // 进度回调失败不影响同步主流程
    }
  };

  await notify({
    phase: 'departments',
    current: 0,
    total: model.deptInfo.orderedNodes.length,
    message: '正在处理部门',
  });

  // ---------- 1. 部门（先序：总部→经销商→门店） ----------
  const byParentName = new Map<string, any>();
  const deptById = new Map<number, any>();
  for (const d of [...depts].sort((a, b) => Number(a.id) - Number(b.id))) {
    const key = `${Number(d.parentid)}\u0000${orgTrimStr(d.name)}`;
    if (!byParentName.has(key)) byParentName.set(key, d);
    const id = Number(d.id);
    if (Number.isFinite(id) && id > 0 && !deptById.has(id)) {
      deptById.set(id, d);
    }
  }
  const dealerPlan = new Map<
    number,
    {
      wecomId: number | null;
      status: 'reuse' | 'created' | 'planned' | 'failed';
    }
  >();

  const deptNodes = model.deptInfo.orderedNodes;
  for (let idx = 0; idx < deptNodes.length; idx++) {
    const { node } = deptNodes[idx];
    const nodeId = Number(node.id);
    const parentModelId =
      node.parentId === null || node.parentId === undefined
        ? null
        : Number(node.parentId);

    let parentWecomId: number | null = null;
    if (parentModelId === null) {
      parentWecomId = rootParentId;
    } else {
      const pp = dealerPlan.get(parentModelId);
      if (!pp || pp.status === 'failed' || pp.wecomId === null) {
        if (pp && pp.status === 'planned') {
          // dry-run 下父部门为计划新建：子部门同样必然新建
          dealerPlan.set(nodeId, { wecomId: null, status: 'planned' });
          deptStats.wouldCreate++;
          if (plan.deptCreate.length < sampleLimit) {
            plan.deptCreate.push(`${node.path} (parent=新部门)`);
          }
          continue;
        }
        const err = new WecomOrgApiError('父部门未创建或找不到，跳过建部门', {
          errcode: 'PARENT_MISSING',
          errmsg: '父部门未创建或找不到',
        });
        deptStats.failed++;
        report.fail(
          'department/create',
          `${node.path} (dealer#${nodeId})`,
          err
        );
        dealerPlan.set(nodeId, { wecomId: null, status: 'failed' });
        continue;
      }
      parentWecomId = pp.wecomId;
    }

    // 优先按已持久化的 wecomDeptId 定位（改名/移动用 id 定位并更新，不重建）
    const storedId = deptMap.get(nodeId);
    const mappedDept =
      storedId != null && Number.isFinite(storedId)
        ? deptById.get(Number(storedId))
        : null;
    if (mappedDept) {
      const wid = Number(mappedDept.id);
      const nameMismatch = orgTrimStr(mappedDept.name) !== node.finalName;
      const parentMismatch =
        Number(mappedDept.parentid) !== Number(parentWecomId);
      let updateFailed = false;
      if (nameMismatch || parentMismatch) {
        if (apply && typeof client.updateDepartment === 'function') {
          try {
            await client.updateDepartment({
              id: wid,
              name: node.finalName as string,
              parentid: parentWecomId as number,
              order: nodeId,
            });
          } catch (e) {
            updateFailed = true;
            deptStats.failed++;
            report.fail(
              'department/update',
              `${node.path} (dealer#${nodeId})`,
              e
            );
          }
        }
        if (!updateFailed) {
          mappedDept.name = node.finalName;
          mappedDept.parentid = parentWecomId;
          byParentName.set(
            `${Number(parentWecomId)}\u0000${node.finalName}`,
            mappedDept
          );
        }
      }
      dealerPlan.set(nodeId, { wecomId: wid, status: 'reuse' });
      deptStats.reused++;
      if (plan.deptReuse.length < sampleLimit) {
        const suffix =
          nameMismatch || parentMismatch
            ? updateFailed
              ? '（按映射定位，更新失败）'
              : apply
              ? '（按映射定位并更新名称/上级）'
              : '（按映射定位，计划更新名称/上级）'
            : '';
        plan.deptReuse.push(`${node.path} → 按映射复用 id=${wid}${suffix}`);
      }
      continue;
    }

    const existing = byParentName.get(
      `${Number(parentWecomId)}\u0000${node.finalName}`
    );
    if (existing) {
      const wid = Number(existing.id);
      dealerPlan.set(nodeId, { wecomId: wid, status: 'reuse' });
      deptStats.reused++;
      // 回落 (parentid,name) 命中：补写映射（仅 apply 时落库）
      await persistDeptMap(nodeId, wid);
      if (plan.deptReuse.length < sampleLimit) {
        plan.deptReuse.push(`${node.path} → 复用 id=${wid}`);
      }
      continue;
    }

    if (!apply) {
      dealerPlan.set(nodeId, { wecomId: null, status: 'planned' });
      deptStats.wouldCreate++;
      if (plan.deptCreate.length < sampleLimit) {
        plan.deptCreate.push(
          `${node.path} (parentid=${parentWecomId}, order=${nodeId})`
        );
      }
      continue;
    }

    try {
      const res = await client.createDepartment({
        name: node.finalName as string,
        parentid: parentWecomId as number,
        order: nodeId,
      });
      const wid = Number(res.id);
      dealerPlan.set(nodeId, { wecomId: wid, status: 'created' });
      byParentName.set(`${Number(parentWecomId)}\u0000${node.finalName}`, {
        id: wid,
        name: node.finalName,
        parentid: parentWecomId,
      });
      deptById.set(wid, {
        id: wid,
        name: node.finalName,
        parentid: parentWecomId,
      });
      // 建部门成功后立即持久化 dealerId → wecomDeptId 映射
      await persistDeptMap(nodeId, wid);
      deptStats.created++;
      if (plan.deptCreate.length < sampleLimit) {
        plan.deptCreate.push(
          `${node.path} → 新建 id=${wid} (parentid=${parentWecomId})`
        );
      }
    } catch (e) {
      deptStats.failed++;
      report.fail('department/create', `${node.path} (dealer#${nodeId})`, e);
      dealerPlan.set(nodeId, { wecomId: null, status: 'failed' });
    }

    if (idx > 0 && idx % 20 === 0) {
      await notify({
        phase: 'departments',
        current: idx + 1,
        total: deptNodes.length,
        message: '正在处理部门',
        deptStats,
        memberStats,
      });
    }
  }

  await notify({
    phase: 'members',
    current: 0,
    total: model.members.length,
    message: '正在处理成员',
    deptStats,
    memberStats,
  });

  // ---------- 2. 成员 ----------
  // 成员 create/update 成功后的自动回填：冲突/失败汇总进同步报告，不影响建/改成员本身
  const notifyMemberBackfill = async (
    member: OrgMember,
    action: 'created' | 'updated'
  ) => {
    if (!apply || !opts.onMemberSynced) return;
    try {
      const outcome = await opts.onMemberSynced(member, action);
      if (!outcome) return;
      for (const c of outcome.conflicts || []) {
        report.conflict({
          userid: c.userid || member.userid,
          name: c.name || member.name,
          mobile: member.phone,
          existing: c.current || '',
        });
      }
      for (const f of outcome.failures || []) {
        report.failures.push({
          scope: f.scope,
          target: orgTrimStr(f.target),
          errcode: f.errcode,
          errmsg: f.errmsg,
        });
      }
    } catch (e) {
      report.fail('backfill', `${member.userid} ${member.name}`, e);
    }
  };

  const userByUserid = new Map<string, any>();
  const usersByMobile = new Map<string, any[]>();
  for (const u of users) {
    const uid = orgTrimStr(u.userid);
    userByUserid.set(uid, u);
    const mobile = orgTrimStr(u.mobile);
    if (mobile) {
      if (!usersByMobile.has(mobile)) usersByMobile.set(mobile, []);
      (usersByMobile.get(mobile) as any[]).push(u);
    }
  }

  for (let idx = 0; idx < model.members.length; idx++) {
    const m = model.members[idx];
    const mappedDepts = m.deptIds.map(id => {
      const p = dealerPlan.get(Number(id));
      return p && p.wecomId !== null && p.wecomId !== undefined
        ? p.wecomId
        : null;
    });
    const hasMissingDept = mappedDepts.some(id => id === null);
    const existing = userByUserid.get(m.userid);

    if (existing) {
      const diffs = diffUserFields(m, existing);
      const deptsSame = hasMissingDept
        ? false
        : sameDepartmentAssignment(mappedDepts as number[], existing);
      if (!deptsSame) diffs.push('department');
      if (diffs.length === 0) {
        memberStats.skipped++;
        memberStats.unchanged++;
        continue;
      }
      if (!apply) {
        memberStats.wouldUpdate++;
        if (plan.memberUpdate.length < sampleLimit) {
          plan.memberUpdate.push(
            `${m.userid} ${m.name} 差异字段=${diffs.join('/')}`
          );
        }
        continue;
      }
      if (hasMissingDept) {
        memberStats.skipped++;
        memberStats.failed++;
        report.fail(
          'user/update',
          `${m.userid} ${m.name}`,
          new WecomOrgApiError('归属部门未成功创建，跳过更新', {
            errcode: 'DEPT_MISSING',
            errmsg: '归属部门未成功创建',
          })
        );
        continue;
      }
      try {
        await client.updateUser({
          userid: m.userid,
          name: m.name,
          mobile: m.phone,
          department: mappedDepts,
          position: m.title,
        });
        memberStats.updated++;
        if (plan.memberUpdate.length < sampleLimit) {
          plan.memberUpdate.push(
            `${m.userid} ${m.name} 差异字段=${diffs.join('/')}`
          );
        }
        await notifyMemberBackfill(m, 'updated');
      } catch (e) {
        memberStats.failed++;
        report.fail('user/update', `${m.userid} ${m.name}`, e);
      }
      if (idx > 0 && idx % 20 === 0) {
        await notify({
          phase: 'members',
          current: idx + 1,
          total: model.members.length,
          message: '正在处理成员',
          deptStats,
          memberStats,
        });
      }
      continue;
    }

    // userid 不存在：先检查手机号是否被企微里其他 userid 占用
    const sameMobileUsers = usersByMobile.get(m.phone) || [];
    const conflictUsers = sameMobileUsers.filter(
      u => orgTrimStr(u.userid) !== m.userid
    );
    if (conflictUsers.length > 0) {
      memberStats.skipped++;
      memberStats.conflicts++;
      report.conflict({
        userid: m.userid,
        name: m.name,
        mobile: m.phone,
        existing: conflictUsers.map(u => orgTrimStr(u.userid)).join(','),
      });
      if (idx > 0 && idx % 20 === 0) {
        await notify({
          phase: 'members',
          current: idx + 1,
          total: model.members.length,
          message: '正在处理成员',
          deptStats,
          memberStats,
        });
      }
      continue;
    }

    if (!apply) {
      memberStats.wouldCreate++;
      if (plan.memberCreate.length < sampleLimit) {
        if (hasMissingDept) {
          plan.memberCreate.push(
            `${m.userid} ${m.name} 部门=${m.deptPaths.join(
              '；'
            )} (部门计划新建)`
          );
        } else {
          plan.memberCreate.push(
            `${m.userid} ${m.name} 部门id=[${mappedDepts.join(',')}] 职务=${
              m.title
            } 手机=${m.phone}`
          );
        }
      }
      if (idx > 0 && idx % 20 === 0) {
        await notify({
          phase: 'members',
          current: idx + 1,
          total: model.members.length,
          message: '正在处理成员',
          deptStats,
          memberStats,
        });
      }
      continue;
    }

    if (hasMissingDept) {
      memberStats.skipped++;
      memberStats.failed++;
      report.fail(
        'user/create',
        `${m.userid} ${m.name}`,
        new WecomOrgApiError('归属部门未成功创建，跳过建成员', {
          errcode: 'DEPT_MISSING',
          errmsg: '归属部门未成功创建',
        })
      );
      continue;
    }

    try {
      await client.createUser({
        userid: m.userid,
        name: m.name,
        mobile: m.phone,
        department: mappedDepts,
        position: m.title,
      });
      memberStats.created++;
      if (plan.memberCreate.length < sampleLimit) {
        plan.memberCreate.push(
          `${m.userid} ${m.name} 部门id=[${mappedDepts.join(',')}] 职务=${
            m.title
          }`
        );
      }
      await notifyMemberBackfill(m, 'created');
    } catch (e) {
      memberStats.failed++;
      report.fail('user/create', `${m.userid} ${m.name}`, e);
    }

    if (idx > 0 && idx % 20 === 0) {
      await notify({
        phase: 'members',
        current: idx + 1,
        total: model.members.length,
        message: '正在处理成员',
        deptStats,
        memberStats,
      });
    }
  }

  await notify({
    phase: 'done',
    current: model.members.length,
    total: model.members.length,
    message: '处理完成',
    deptStats,
    memberStats,
  });

  return { dryRun: !apply, deptStats, memberStats, report, plan };
}

// ==================== 清理上次错导的扁平数据 ====================

/** 收集模型可匹配名称：全部导出部门最终名 ∪ 各节点原始名（未消歧/未清洗前） */
export function buildCleanupNameSet(model: OrgModel): Set<string> {
  const names = new Set<string>();
  for (const { node } of model.deptInfo.orderedNodes) {
    if (node.finalName) names.add(node.finalName);
    if (node.originalName) names.add(node.originalName);
    if (node.baseName) names.add(node.baseName);
  }
  return names;
}

export function buildModelMemberSets(model: OrgModel): {
  userIds: Set<string>;
  phoneToNames: Map<string, Set<string>>;
} {
  const userIds = new Set<string>(model.members.map(m => m.userid));
  const phoneToNames = new Map<string, Set<string>>();
  for (const m of model.members) {
    if (!phoneToNames.has(m.phone)) phoneToNames.set(m.phone, new Set());
    (phoneToNames.get(m.phone) as Set<string>).add(m.name);
  }
  return { userIds, phoneToNames };
}

export function memberCleanupReason(
  user: any,
  memberSets: { userIds: Set<string>; phoneToNames: Map<string, Set<string>> }
): string | null {
  const userid = orgTrimStr(user.userid);
  if (MODEL_USERID_RE.test(userid) && memberSets.userIds.has(userid)) {
    return `userid ${userid} 属于模型生成账号集合`;
  }
  const mobile = orgTrimStr(user.mobile);
  const name = orgTrimStr(user.name);
  if (
    mobile &&
    memberSets.phoneToNames.has(mobile) &&
    (memberSets.phoneToNames.get(mobile) as Set<string>).has(name)
  ) {
    return `mobile=${mobile} 且姓名与模型成员一致`;
  }
  return null;
}

export function deptCleanupReason(
  dept: any,
  cleanupNames: Set<string>,
  rootParentId: number
): string | null {
  const id = Number(dept.id);
  const parentId = Number(dept.parentid);
  // 根部门本身、非 top-level 部门一律不动
  if (id === rootParentId) return null;
  if (parentId !== rootParentId) return null;
  const name = orgTrimStr(dept.name);
  if (cleanupNames.has(name)) {
    return `top-level 部门名称属于模型部门名（${name}）`;
  }
  return null;
}

export function computeDeptDepths(depts: any[]): Map<number, number> {
  const byId = new Map<number, any>(depts.map(d => [Number(d.id), d]));
  const cache = new Map<number, number>();
  const depthOf = (id: number, seen: Set<number> = new Set()): number => {
    if (cache.has(id)) return cache.get(id) as number;
    if (seen.has(id)) return 0;
    seen.add(id);
    const d = byId.get(id);
    if (!d) return 0;
    const parentId = Number(d.parentid);
    const depth =
      parentId === 0 || !byId.has(parentId) ? 1 : depthOf(parentId, seen) + 1;
    cache.set(id, depth);
    return depth;
  };
  for (const id of byId.keys()) depthOf(id);
  return cache;
}

export async function runOrgCleanup(opts: {
  client: WecomDirectoryClientLike;
  model: OrgModel;
  rootParentId: number;
  apply: boolean;
  yes: boolean;
  sampleLimit?: number;
  /** 企微部门 id 持久化适配器（可选；删除部门后按 wecomDeptId 清理映射） */
  deptMap?: DeptMapAdapter;
  onProgress?: (p: SyncProgress) => void | Promise<void>;
}): Promise<OrgCleanupResult> {
  const { client, model, rootParentId, apply, yes, onProgress } = opts;
  const sampleLimit = Math.max(1, opts.sampleLimit ?? 200);
  const cleanupNames = buildCleanupNameSet(model);
  const memberSets = buildModelMemberSets(model);

  await onProgress?.({
    phase: 'cleanup-scan',
    message: '正在读取企微现有通讯录',
  });

  const depts = await client.listDepartments();
  const users = await client.listUsers();

  const candUsers: { user: any; reason: string }[] = [];
  const protectedUsers: any[] = [];
  for (const u of users) {
    const reason = memberCleanupReason(u, memberSets);
    if (reason) candUsers.push({ user: u, reason });
    else protectedUsers.push(u);
  }

  const candDepts: { dept: any; reason: string }[] = [];
  const protectedDepts: any[] = [];
  for (const d of depts) {
    const reason = deptCleanupReason(d, cleanupNames, rootParentId);
    if (reason) candDepts.push({ dept: d, reason });
    else protectedDepts.push(d);
  }

  const stats = {
    deletedUsers: 0,
    deletedDepts: 0,
    skippedDepts: 0,
    failed: 0,
    candidateUsers: candUsers.length,
    candidateDepts: candDepts.length,
    protectedUsers: protectedUsers.length,
    protectedDepts: protectedDepts.length,
  };
  const report = new SyncReport();
  const candidates = {
    users: candUsers.slice(0, sampleLimit).map(x => ({
      userid: orgTrimStr(x.user.userid),
      name: orgTrimStr(x.user.name),
      mobile: orgTrimStr(x.user.mobile),
      reason: x.reason,
    })),
    depts: candDepts.slice(0, sampleLimit).map(x => ({
      id: Number(x.dept.id),
      name: orgTrimStr(x.dept.name),
      parentid: Number(x.dept.parentid),
      reason: x.reason,
    })),
  };

  const willDelete = apply && yes;
  if (!willDelete) {
    return { stats, report, dryRun: true, candidates };
  }

  // 1. 删除候选成员：user/batchdelete 每批 <= 100
  const candUserIds = candUsers
    .map(x => orgTrimStr(x.user.userid))
    .filter(Boolean);
  for (let i = 0; i < candUserIds.length; i += BATCH_DELETE_SIZE) {
    const batch = candUserIds.slice(i, i + BATCH_DELETE_SIZE);
    try {
      await client.batchDeleteUsers(batch);
      stats.deletedUsers += batch.length;
    } catch (e) {
      stats.failed++;
      report.fail('cleanup user/batchdelete', `userids=${batch.join(',')}`, e);
    }
    await onProgress?.({
      phase: 'cleanup-users',
      current: Math.min(i + batch.length, candUserIds.length),
      total: candUserIds.length,
      message: '正在删除候选成员',
      stats,
    });
  }

  // 2. 删除候选部门：重新拉取最新部门树/成员，按深度从深到浅逐个删除
  //    企微没有部门批量删除 API，只能逐个 department/delete；先确认无子部门、无残留成员
  await onProgress?.({
    phase: 'cleanup-depts',
    message: '正在清理候选部门',
    stats,
  });
  const latestDepts = await client.listDepartments();
  const latestUsers = await client.listUsers();
  const latestCandDepts = latestDepts.filter(d =>
    deptCleanupReason(d, cleanupNames, rootParentId)
  );
  const depths = computeDeptDepths(latestDepts);
  latestCandDepts.sort((a, b) => {
    const dd =
      (depths.get(Number(b.id)) || 0) - (depths.get(Number(a.id)) || 0);
    return dd !== 0 ? dd : Number(a.id) - Number(b.id);
  });

  const childrenByParent = new Map<number, any[]>();
  for (const d of latestDepts) {
    const pid = Number(d.parentid);
    if (!childrenByParent.has(pid)) childrenByParent.set(pid, []);
    (childrenByParent.get(pid) as any[]).push(d);
  }

  const deletedDeptIds: number[] = [];
  for (let i = 0; i < latestCandDepts.length; i++) {
    const dept = latestCandDepts[i];
    const id = Number(dept.id);
    const name = orgTrimStr(dept.name);
    const children = childrenByParent.get(id) || [];
    if (children.length > 0) {
      stats.skippedDepts++;
      report.skip(
        'cleanup department/delete',
        `部门 ${name}(id=${id})`,
        `存在 ${children.length} 个子部门（${children
          .slice(0, 5)
          .map(c => `${c.name}#${c.id}`)
          .join('、')}${children.length > 5 ? ' 等' : ''}），跳过不删`
      );
      continue;
    }
    const residualUsers = latestUsers.filter(
      u => Array.isArray(u.department) && u.department.map(Number).includes(id)
    );
    if (residualUsers.length > 0) {
      stats.skippedDepts++;
      report.skip(
        'cleanup department/delete',
        `部门 ${name}(id=${id})`,
        `残留 ${residualUsers.length} 个成员（${residualUsers
          .slice(0, 5)
          .map(u => `${u.userid}`)
          .join(',')}${residualUsers.length > 5 ? ' 等' : ''}），跳过不删`
      );
      continue;
    }
    try {
      await client.deleteDepartment(id);
      stats.deletedDepts++;
      deletedDeptIds.push(id);
    } catch (e) {
      stats.failed++;
      report.fail('cleanup department/delete', `部门 ${name}(id=${id})`, e);
    }
    await onProgress?.({
      phase: 'cleanup-depts',
      current: i + 1,
      total: latestCandDepts.length,
      message: '正在删除候选部门',
      stats,
    });
  }

  // 3. 清理已删除企微部门对应的持久化映射（避免残留脏映射）
  if (deletedDeptIds.length > 0 && opts.deptMap) {
    try {
      await opts.deptMap.removeByWecomDeptIds(deletedDeptIds);
    } catch (e) {
      report.fail(
        'dept_map/cleanup',
        `wecomDeptIds=${deletedDeptIds.join(',')}`,
        e
      );
    }
  }

  return { stats, report, dryRun: false, candidates };
}
