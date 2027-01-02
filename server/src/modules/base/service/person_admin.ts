import { Context } from '@midwayjs/koa';
import { Inject, Logger, Provide, ILogger } from '@midwayjs/core';
import {
  BaseService,
  CoolCommException,
  CoolTransaction,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { EntityManager, QueryRunner, Repository } from 'typeorm';
import { BasePersonEntity } from '../entity/person';
import { BasePersonIdentityEntity } from '../entity/person_identity';
import { BasePersonOpLogEntity } from '../entity/person_op_log';
import { BaseSysUserEntity } from '../entity/sys/user';
import { StaffStaffEntity } from '../../staff/entity/staff';
import { UserGuideEntity } from '../../user/entity/guide';
import { UserExpertEntity } from '../../user/entity/expert';
import { UserInfoEntity } from '../../user/entity/info';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { BasePersonService, PERSON_STATUS } from './person';
import {
  maskPhone,
  normalizePhone,
  isRealUnionid,
} from '../person_backfill';
import {
  CONFLICT_REASON_META,
  ConflictItem,
  conflictSeverityRank,
  detectPersonConflicts,
} from '../person_conflict';

/** 允许改挂的源表白名单 */
const SOURCE_TABLES = [
  'base_sys_user',
  'user_guide',
  'user_expert',
  'staff_staff',
  'user_info',
] as const;
type SourceTableName = (typeof SOURCE_TABLES)[number];

const STATUS_LABELS: Record<number, string> = {
  0: '离职/停用',
  1: '在职',
  2: '已合并',
};

const PHONE_KIND_LABELS: Record<string, string> = {
  personal: '个人号',
  shared: '公用号',
  unknown: '未知',
};

const IDENTITY_TYPE_LABELS: Record<string, string> = {
  phone: '手机号',
  wecom_userid: '企微 userid',
  unionid: 'unionid',
  staff_openid: '员工端 openid',
  user_openid: '用户端 openid',
};

interface Repos {
  person: Repository<BasePersonEntity>;
  identity: Repository<BasePersonIdentityEntity>;
  opLog: Repository<BasePersonOpLogEntity>;
  baseSysUser: Repository<BaseSysUserEntity>;
  staffStaff: Repository<StaffStaffEntity>;
  guide: Repository<UserGuideEntity>;
  expert: Repository<UserExpertEntity>;
  userInfo: Repository<UserInfoEntity>;
  dealer: Repository<DealerDealerEntity>;
}

interface Snapshot {
  persons: any[];
  identities: any[];
  baseUsers: any[];
  guides: any[];
  experts: any[];
  staffs: any[];
  userInfos: any[];
  dealerPhones: string[];
}

function paginate<T>(list: T[], pageInput: any, sizeInput: any) {
  const page = Math.max(1, Math.floor(Number(pageInput) || 1));
  const sizeRaw = Math.floor(Number(sizeInput) || 20);
  const size = Math.min(100, Math.max(1, sizeRaw));
  const total = list.length;
  const start = (page - 1) * size;
  return {
    list: list.slice(start, start + size),
    pagination: { page, size, total },
  };
}

function uniqStrings(list: any[]): string[] {
  return Array.from(
    new Set(
      (list || [])
        .map(v => String(v ?? '').trim())
        .filter(v => v.length > 0)
    )
  );
}

function uniqIds(list: any[]): number[] {
  return Array.from(
    new Set(
      (list || [])
        .map(v => Number(v))
        .filter(v => Number.isFinite(v) && v > 0)
    )
  );
}

/**
 * 人员主档管理端服务（批 4：身份对账 + 人工处理）
 *
 * - 列表/详情/冲突清单基于全量快照计算，复用批 1 回填纯逻辑
 *   （person_backfill.ts）与冲突检测（person_conflict.ts）；
 * - 合并/解绑/绑定/标公用号/改挂/状态变更均做唯一性校验、幂等与审计落库
 *   （base_person_op_log）。
 */
@Provide()
export class BasePersonAdminService extends BaseService {
  @InjectEntityModel(BasePersonEntity)
  personEntity: Repository<BasePersonEntity>;

  @InjectEntityModel(BasePersonIdentityEntity)
  identityEntity: Repository<BasePersonIdentityEntity>;

  @InjectEntityModel(BasePersonOpLogEntity)
  opLogEntity: Repository<BasePersonOpLogEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(StaffStaffEntity)
  staffStaffEntity: Repository<StaffStaffEntity>;

  @InjectEntityModel(UserGuideEntity)
  userGuideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @Inject()
  basePersonService: BasePersonService;

  @Inject()
  ctx: Context;

  @Logger()
  logger: ILogger;

  /** 取当前仓库集合：有事务管理器时走事务连接，否则走注入仓库（单测直接调用） */
  private repos(manager?: EntityManager): Repos {
    if (manager) {
      return {
        person: manager.getRepository(BasePersonEntity),
        identity: manager.getRepository(BasePersonIdentityEntity),
        opLog: manager.getRepository(BasePersonOpLogEntity),
        baseSysUser: manager.getRepository(BaseSysUserEntity),
        staffStaff: manager.getRepository(StaffStaffEntity),
        guide: manager.getRepository(UserGuideEntity),
        expert: manager.getRepository(UserExpertEntity),
        userInfo: manager.getRepository(UserInfoEntity),
        dealer: manager.getRepository(DealerDealerEntity),
      };
    }
    return {
      person: this.personEntity,
      identity: this.identityEntity,
      opLog: this.opLogEntity,
      baseSysUser: this.baseSysUserEntity,
      staffStaff: this.staffStaffEntity,
      guide: this.userGuideEntity,
      expert: this.userExpertEntity,
      userInfo: this.userInfoEntity,
      dealer: this.dealerDealerEntity,
    };
  }

  private async loadSnapshot(repos: Repos = this.repos()): Promise<Snapshot> {
    const [
      persons,
      identities,
      baseUsers,
      guides,
      experts,
      staffs,
      userInfos,
      dealers,
    ] = await Promise.all([
      repos.person.find({}),
      repos.identity.find({}),
      repos.baseSysUser.find({}),
      repos.guide.find({}),
      repos.expert.find({}),
      repos.staffStaff.find({}),
      repos.userInfo.find({}),
      repos.dealer.find({}),
    ]);
    return {
      persons: persons || [],
      identities: identities || [],
      baseUsers: baseUsers || [],
      guides: guides || [],
      experts: experts || [],
      staffs: staffs || [],
      userInfos: userInfos || [],
      dealerPhones: (dealers || [])
        .map((d: any) => d.phone)
        .filter((p: any) => !!p),
    };
  }

  /** 操作人信息（审计用） */
  private async getOperator(repos: Repos = this.repos()) {
    const admin: any = (this.ctx as any)?.admin || {};
    const operatorId = Number(admin.userId) || null;
    let operatorName = String(admin.username || '').trim();
    if (operatorId) {
      try {
        const row = await repos.baseSysUser.findOneBy({ id: operatorId });
        if (row) {
          operatorName =
            String(row.name || row.nickName || row.username || '').trim() ||
            operatorName;
        }
      } catch {
        // 操作人查询失败不影响主流程，保底用 token 里的 username
      }
    }
    return {
      operatorId,
      operatorName: operatorName || 'system',
    };
  }

  /** 写审计日志（base_person_op_log） */
  private async writeOpLog(
    repos: Repos,
    input: {
      action: string;
      targetType?: string;
      personId?: number | null;
      sourceTable?: string | null;
      sourceId?: number | null;
      before?: any;
      after?: any;
      remark?: string | null;
    }
  ): Promise<BasePersonOpLogEntity> {
    const operator = await this.getOperator(repos);
    const entity: any = {
      operatorId: operator.operatorId,
      operatorName: operator.operatorName,
      action: input.action,
      targetType: input.targetType || null,
      personId: input.personId ?? null,
      sourceTable: input.sourceTable || null,
      sourceId: input.sourceId ?? null,
      beforeJson:
        input.before === undefined || input.before === null
          ? null
          : JSON.stringify(input.before),
      afterJson:
        input.after === undefined || input.after === null
          ? null
          : JSON.stringify(input.after),
      remark: input.remark ?? null,
    };
    return await repos.opLog.save(entity);
  }

  private chunkMapByPerson(rows: any[]): Map<number, any[]> {
    const map = new Map<number, any[]>();
    for (const row of rows || []) {
      const pid = Number(row?.personId);
      if (!Number.isFinite(pid) || pid <= 0) continue;
      const list = map.get(pid) ?? [];
      list.push(row);
      map.set(pid, list);
    }
    return map;
  }

  /** 组装单个人员主档视图（列表与详情共用） */
  private buildPersonView(
    person: any,
    snapshot: Snapshot,
    conflicts: ConflictItem[],
    opts: { detail?: boolean } = {}
  ) {
    const pid = Number(person.id);
    const identityRows = (snapshot.identities || []).filter(
      it => Number(it.personId) === pid
    );
    const adminRows = (snapshot.baseUsers || []).filter(
      u => Number(u.personId) === pid
    );
    const staffRows = (snapshot.staffs || []).filter(
      s => Number(s.personId) === pid
    );
    const guideRows = (snapshot.guides || []).filter(
      g => Number(g.personId) === pid
    );
    const expertRows = (snapshot.experts || []).filter(
      e => Number(e.personId) === pid
    );
    const userInfoRows = (snapshot.userInfos || []).filter(
      ui => Number(ui.personId) === pid
    );

    const personConflicts = conflicts.filter(item =>
      (item.personIds || []).some(id => Number(id) === pid)
    );

    const wecomUserids = uniqStrings([
      ...identityRows
        .filter(it => it.identityType === 'wecom_userid')
        .map(it => it.identityValue),
      ...adminRows.map(u => u.qywxUserId),
      ...staffRows.map(s => s.qywxUserId),
    ]);
    const unionids = uniqStrings([
      ...identityRows
        .filter(it => it.identityType === 'unionid')
        .map(it => it.identityValue),
      ...staffRows.map(s => s.unionid).filter(v => isRealUnionid(v)),
    ]);
    const openids = uniqStrings([
      ...identityRows
        .filter(
          it =>
            it.identityType === 'staff_openid' ||
            it.identityType === 'user_openid'
        )
        .map(it => it.identityValue),
      ...staffRows.map(s => s.openid),
      ...expertRows.map(e => e.openid),
    ]);

    const roles: string[] = [];
    if (adminRows.length > 0) roles.push('后台账号');
    if (staffRows.length > 0) roles.push('员工端');
    if (guideRows.length > 0) roles.push('美导');
    if (expertRows.length > 0) roles.push('美容师');
    if (userInfoRows.length > 0) roles.push('C端用户');

    const hasUnverified = identityRows.some(
      it => Number(it.verified ?? 0) === 0
    );
    const hasConflict = personConflicts.some(
      item => item.severity === 'high' || item.severity === 'medium'
    );
    const isMerged = Number(person.status) === PERSON_STATUS.MERGED;
    // 待人工只看 high/medium 冲突；low 级提示（如 DEALER_PHONE_HINT）不参与
    const pending =
      !isMerged &&
      (hasConflict ||
        hasUnverified ||
        identityRows.length === 0 ||
        (adminRows.length +
          staffRows.length +
          guideRows.length +
          expertRows.length ===
          0));

    const baseView: any = {
      personId: pid,
      id: pid,
      name: person.name || '',
      phone: person.phone || '',
      phoneMasked: maskPhone(person.phone),
      phoneKind: person.phoneKind || 'unknown',
      phoneKindLabel:
        PHONE_KIND_LABELS[person.phoneKind || 'unknown'] || '未知',
      status: Number(person.status),
      statusLabel: STATUS_LABELS[Number(person.status)] || '未知',
      mergedIntoId: person.mergedIntoId ? Number(person.mergedIntoId) : null,
      remark: person.remark || '',
      createTime: person.createTime || null,
      updateTime: person.updateTime || null,
      // 外部标识
      wecomUserids,
      unionids,
      openids,
      // 关联账号/档案
      relatedCounts: {
        baseSysUser: adminRows.length,
        staffStaff: staffRows.length,
        guide: guideRows.length,
        expert: expertRows.length,
        userInfo: userInfoRows.length,
        identities: identityRows.length,
      },
      roles,
      baseSysUsers: adminRows.map(u => ({
        id: Number(u.id),
        username: u.username || '',
        name: u.name || u.nickName || '',
        phoneMasked: maskPhone(u.phone),
        status: Number(u.status ?? 1),
        isDeleted: Number(u.isDeleted ?? 0),
        dealerName: u.dealerName || '',
      })),
      staffStaffs: staffRows.map(s => ({
        id: Number(s.id),
        nickname: s.nickname || '',
        phoneMasked: maskPhone(s.phone),
        status: Number(s.status ?? 1),
        adminId: s.adminId ? Number(s.adminId) : null,
        isDeleted: s.isDeleted == null ? null : Number(s.isDeleted),
      })),
      guides: guideRows.map(g => ({
        id: Number(g.id),
        name: g.name || '',
        phoneMasked: maskPhone(g.phone),
        guideCode: g.guideCode || '',
        status: g.status == null ? null : Number(g.status),
        adminUserId: g.adminUserId ? Number(g.adminUserId) : null,
        isDeleted: g.isDeleted == null ? null : Number(g.isDeleted),
      })),
      experts: expertRows.map(e => ({
        id: Number(e.id),
        name: e.name || '',
        phoneMasked: maskPhone(e.phone),
        salerCode: e.salerCode || '',
        status: e.status == null ? null : Number(e.status),
        adminUserId: e.adminUserId ? Number(e.adminUserId) : null,
        dealerName: e.dealerName || '',
        storeName: e.storeName || '',
        isDeleted: e.isDeleted == null ? null : Number(e.isDeleted),
      })),
      // 冲突摘要
      conflictCount: personConflicts.length,
      conflictReasons: Array.from(
        new Set(personConflicts.map(item => item.reasonCode))
      ).map(code => ({
        reasonCode: code,
        reasonLabel:
          CONFLICT_REASON_META[code]?.label || itemLabel(personConflicts, code),
        severity: CONFLICT_REASON_META[code]?.severity || 'medium',
        count: personConflicts.filter(item => item.reasonCode === code).length,
      })),
      hasConflict,
      pending,
      isMerged,
    };

    if (opts.detail) {
      baseView.identities = identityRows
        .map(it => ({
          id: Number(it.id),
          personId: pid,
          identityType: it.identityType,
          identityTypeLabel:
            IDENTITY_TYPE_LABELS[it.identityType] || it.identityType,
          identityValue: it.identityValue,
          identityValueMasked:
            it.identityType === 'phone'
              ? maskPhone(it.identityValue)
              : it.identityValue,
          sourceTable: it.sourceTable,
          sourceId: Number(it.sourceId),
          isPrimary: Number(it.isPrimary ?? 0),
          isShared: Number(it.isShared ?? 0),
          verified: Number(it.verified ?? 0),
          sourceName: this.findSourceRowName(snapshot, it),
          createTime: it.createTime || null,
        }))
        .sort((a, b) => a.id - b.id);
      baseView.userInfos = userInfoRows.map(ui => ({
        id: Number(ui.id),
        realName: ui.realName || '',
        nickName: ui.nickName || '',
        phoneMasked: maskPhone(ui.phone),
        identity: ui.identity || '',
        identityId: ui.identityId ? Number(ui.identityId) : null,
        unionid: ui.unionid || '',
      }));
      baseView.conflicts = personConflicts;
      baseView.suggestedActionTypes = Array.from(
        new Set(personConflicts.flatMap(item => item.actionTypes || []))
      );
    }
    return baseView;
  }

  private findSourceRowName(snapshot: Snapshot, identity: any): string {
    const table = String(identity.sourceTable || '');
    const id = Number(identity.sourceId);
    const findName = (rows: any[], nameFn: (r: any) => string) => {
      const row = (rows || []).find(r => Number(r.id) === id);
      return row ? nameFn(row) : '';
    };
    if (table === 'base_sys_user') {
      return findName(
        snapshot.baseUsers,
        u => String(u.name || u.nickName || u.username || '').trim()
      );
    }
    if (table === 'staff_staff') {
      return findName(snapshot.staffs, s => String(s.nickname || '').trim());
    }
    if (table === 'user_guide') {
      return findName(snapshot.guides, g => String(g.name || '').trim());
    }
    if (table === 'user_expert') {
      return findName(snapshot.experts, e => String(e.name || '').trim());
    }
    if (table === 'user_info') {
      return findName(
        snapshot.userInfos,
        ui => String(ui.realName || ui.nickName || '').trim()
      );
    }
    return '';
  }

  /** 关键词是否命中某人员主档（姓名/手机号/企微 userid/各类标识/账号） */
  private matchKeyword(view: any, snapshot: Snapshot, keyword: string) {
    const kw = String(keyword || '').trim().toLowerCase();
    if (!kw) return true;
    const kwPhone = normalizePhone(keyword);
    const candidates: string[] = [
      view.name,
      view.phone,
      view.phoneMasked,
      ...(view.wecomUserids || []),
      ...(view.unionids || []),
      ...(view.openids || []),
    ];
    const pid = Number(view.personId);
    for (const u of snapshot.baseUsers || []) {
      if (Number(u.personId) !== pid) continue;
      candidates.push(u.username, u.name, u.nickName, u.phone, u.qywxUserId);
    }
    for (const s of snapshot.staffs || []) {
      if (Number(s.personId) !== pid) continue;
      candidates.push(s.nickname, s.phone, s.qywxUserId, s.unionid);
    }
    for (const g of snapshot.guides || []) {
      if (Number(g.personId) !== pid) continue;
      candidates.push(g.name, g.phone, g.guideCode);
    }
    for (const e of snapshot.experts || []) {
      if (Number(e.personId) !== pid) continue;
      candidates.push(e.name, e.phone, e.salerCode, e.openid);
    }
    for (const it of snapshot.identities || []) {
      if (Number(it.personId) !== pid) continue;
      candidates.push(it.identityValue);
    }
    if (kwPhone && candidates.some(v => normalizePhone(v) === kwPhone)) {
      return true;
    }
    return candidates.some(v =>
      String(v ?? '')
        .toLowerCase()
        .includes(kw)
    );
  }

  /**
   * 分页列表
   * params: { page, size, keyword, status?, type?, personIds? }
   * type: all / conflict(高危/中危冲突) / pending(待人工) / merged(已合并) / normal
   * personIds: 可选，按主档 ID 集合限定返回范围（冲突弹窗选择器按冲突上下文取候选主档）
   */
  async personPage(params: any = {}) {
    const snapshot = await this.loadSnapshot();
    const conflicts = detectPersonConflicts(snapshot);
    const statusFilter =
      params?.status !== undefined &&
      params?.status !== null &&
      params?.status !== ''
        ? Number(params.status)
        : null;
    const type = String(params?.type || 'all');
    const scopePersonIds =
      params?.personIds === undefined || params?.personIds === null
        ? null
        : (Array.isArray(params.personIds)
            ? params.personIds
            : String(params.personIds).split(',')
          )
            .map(v => Number(String(v).trim()))
            .filter(v => Number.isInteger(v) && v > 0);
    const idSet = scopePersonIds ? new Set(scopePersonIds) : null;

    const allViews = (snapshot.persons || [])
      .map(person => this.buildPersonView(person, snapshot, conflicts))
      .sort((a, b) => b.personId - a.personId);

    const counts = {
      total: allViews.length,
      conflict: allViews.filter(v => v.hasConflict && !v.isMerged).length,
      pending: allViews.filter(v => v.pending).length,
      merged: allViews.filter(v => v.isMerged).length,
      normal: allViews.filter(
        v => !v.hasConflict && !v.pending && !v.isMerged
      ).length,
    };

    let list = allViews;
    if (Number.isFinite(statusFilter)) {
      list = list.filter(v => Number(v.status) === Number(statusFilter));
    }
    if (type === 'conflict') {
      list = list.filter(v => v.hasConflict && !v.isMerged);
    } else if (type === 'pending') {
      list = list.filter(v => v.pending);
    } else if (type === 'merged') {
      list = list.filter(v => v.isMerged);
    } else if (type === 'normal') {
      list = list.filter(v => !v.hasConflict && !v.pending && !v.isMerged);
    }
    if (params?.keyword) {
      list = list.filter(v =>
        this.matchKeyword(v, snapshot, String(params.keyword))
      );
    }
    if (idSet) {
      list = list.filter(v => idSet.has(Number(v.personId)));
    }
    const paged = paginate(list, params?.page, params?.size);
    return {
      ...paged,
      counts,
    };
  }

  /** 详情：完整标识列表 + 关联源表行 + 冲突提示 + 最近审计 */
  async personDetail(params: any = {}) {
    const personId = Number(params?.personId ?? params?.id);
    if (!Number.isInteger(personId) || personId <= 0) {
      throw new CoolCommException('人员主档ID不合法');
    }
    const snapshot = await this.loadSnapshot();
    const person = (snapshot.persons || []).find(
      p => Number(p.id) === personId
    );
    if (!person) {
      throw new CoolCommException('人员主档不存在');
    }
    const conflicts = detectPersonConflicts(snapshot);
    const view = this.buildPersonView(person, snapshot, conflicts, {
      detail: true,
    });

    // 该 person 相关的冲突（含候选指向该 person 的未挂接项）
    const relatedConflicts = conflicts.filter(
      item =>
        (item.personIds || []).some(id => Number(id) === personId) ||
        (item.candidatePersonIds || []).some(id => Number(id) === personId)
    );
    view.conflicts = relatedConflicts;
    view.suggestedActionTypes = Array.from(
      new Set(relatedConflicts.flatMap(item => item.actionTypes || []))
    );

    view.mergedInto = person.mergedIntoId
      ? (() => {
          const target = (snapshot.persons || []).find(
            p => Number(p.id) === Number(person.mergedIntoId)
          );
          return target
            ? {
                personId: Number(target.id),
                name: target.name || '',
                phoneMasked: maskPhone(target.phone),
                status: Number(target.status),
              }
            : { personId: Number(person.mergedIntoId), name: '', missing: true };
        })()
      : null;
    view.mergedFrom = (snapshot.persons || [])
      .filter(p => Number(p.mergedIntoId) === personId)
      .map(p => ({
        personId: Number(p.id),
        name: p.name || '',
        phoneMasked: maskPhone(p.phone),
      }));

    const opLogs = await this.opLogEntity.find({ where: { personId } });
    view.opLogs = (opLogs || [])
      .sort((a: any, b: any) => Number(b.id) - Number(a.id))
      .slice(0, 20)
      .map((log: any) => this.formatOpLog(log));
    return view;
  }

  private formatOpLog(log: any) {
    const parse = (raw: any) => {
      if (raw == null || raw === '') return null;
      try {
        return JSON.parse(String(raw));
      } catch {
        return raw;
      }
    };
    return {
      id: Number(log.id),
      operatorId: log.operatorId ?? null,
      operatorName: log.operatorName || '',
      action: log.action,
      targetType: log.targetType || null,
      personId: log.personId ?? null,
      sourceTable: log.sourceTable || null,
      sourceId: log.sourceId ?? null,
      before: parse(log.beforeJson),
      after: parse(log.afterJson),
      remark: log.remark || '',
      createTime: log.createTime || null,
    };
  }

  /**
   * 冲突/待人工清单（按原因分组统计，可按原因/关键词筛选）
   * params: { reason?, keyword?, page?, size? }
   */
  async conflictList(params: any = {}) {
    const snapshot = await this.loadSnapshot();
    const conflicts = detectPersonConflicts(snapshot);
    // 按严重级别 + 原因 + 来源排序
    const sorted = conflicts.slice().sort((a, b) => {
      const sev =
        conflictSeverityRank(a.severity) - conflictSeverityRank(b.severity);
      if (sev !== 0) return sev;
      if (a.reasonCode !== b.reasonCode)
        return a.reasonCode.localeCompare(b.reasonCode);
      return String(a.id).localeCompare(String(b.id));
    });

    const reasonCounts = new Map<string, number>();
    for (const item of sorted) {
      reasonCounts.set(
        item.reasonCode,
        (reasonCounts.get(item.reasonCode) || 0) + 1
      );
    }
    const reasons = Array.from(reasonCounts.entries())
      .map(([code, count]) => {
        const meta = CONFLICT_REASON_META[code] || {
          label: code,
          severity: 'medium' as const,
          description: '',
          suggestedAction: '',
          actionTypes: [],
        };
        return {
          reasonCode: code,
          label: meta.label,
          severity: meta.severity,
          description: meta.description,
          suggestedAction: meta.suggestedAction,
          actionTypes: meta.actionTypes,
          count,
        };
      })
      .sort((a, b) => {
        const sev =
          conflictSeverityRank(a.severity) - conflictSeverityRank(b.severity);
        if (sev !== 0) return sev;
        return b.count - a.count;
      });

    const reasonFilter = String(params?.reason || '').trim();
    const keyword = String(params?.keyword || '').trim().toLowerCase();
    const keywordPhone = normalizePhone(keyword);

    let list = sorted;
    if (reasonFilter && reasonFilter !== 'all') {
      list = list.filter(item => item.reasonCode === reasonFilter);
    }
    if (keyword) {
      list = list.filter(item => {
        const hay = [
          item.sourceName,
          item.phone,
          item.phoneMasked,
          item.detail,
          item.reasonCode,
          item.reasonLabel,
          item.sourceTable,
          item.sourceId != null ? String(item.sourceId) : '',
          ...(item.personIds || []).map(String),
          ...(item.candidatePersonIds || []).map(String),
        ];
        if (
          keywordPhone &&
          (item.phone === keywordPhone ||
            (item.phoneMasked || '').includes(keywordPhone))
        ) {
          return true;
        }
        return hay.some(v =>
          String(v ?? '')
            .toLowerCase()
            .includes(keyword)
        );
      });
    }

    const paged = paginate(list, params?.page, params?.size);
    const personsById = new Map<number, any>();
    for (const p of snapshot.persons || []) {
      personsById.set(Number(p.id), {
        personId: Number(p.id),
        name: p.name || '',
        phoneMasked: maskPhone(p.phone),
        phoneKind: p.phoneKind || 'unknown',
        status: Number(p.status),
        statusLabel: STATUS_LABELS[Number(p.status)] || '未知',
        mergedIntoId: p.mergedIntoId ? Number(p.mergedIntoId) : null,
      });
    }
    const enriched = paged.list.map(item => ({
      ...item,
      persons: uniqIds([
        ...(item.personIds || []),
        ...(item.candidatePersonIds || []),
      ])
        .map(id => personsById.get(id))
        .filter(Boolean),
    }));

    return {
      list: enriched,
      pagination: paged.pagination,
      counts: {
        total: sorted.length,
        byReason: Object.fromEntries(reasonCounts.entries()),
      },
      reasons,
    };
  }

  // ======================= 人工操作 =======================

  /**
   * 合并两个人员主档：源 person → 目标 person
   * - 目标未合并、源未合并（源已合并到同一目标时幂等返回）；
   * - 迁移 identity 前做全库冲突校验：若某身份键已被第三方 person 绑定或
   *   目标已存在同来源同键行 → 拒绝并列出冲突；
   * - 迁移四张源表 + user_info 的 personId；
   * - 源 person 置 status=2、mergedIntoId=目标；写审计。
   */
  @CoolTransaction({ isolation: 'READ COMMITTED' })
  async mergePersons(param: any = {}, queryRunner?: QueryRunner) {
    const sourcePersonId = Number(param?.sourcePersonId);
    const targetPersonId = Number(param?.targetPersonId);
    if (
      !Number.isInteger(sourcePersonId) ||
      sourcePersonId <= 0 ||
      !Number.isInteger(targetPersonId) ||
      targetPersonId <= 0
    ) {
      throw new CoolCommException('源主档ID与目标主档ID不合法');
    }
    if (sourcePersonId === targetPersonId) {
      throw new CoolCommException('不能将人员主档合并到自身');
    }
    const repos = this.repos(queryRunner?.manager);
    const source = await repos.person.findOneBy({ id: sourcePersonId });
    if (!source) {
      throw new CoolCommException('源人员主档不存在');
    }
    const target = await repos.person.findOneBy({ id: targetPersonId });
    if (!target) {
      throw new CoolCommException('目标人员主档不存在');
    }
    if (
      Number(target.status) === PERSON_STATUS.MERGED ||
      Number(target.mergedIntoId) > 0
    ) {
      throw new CoolCommException('目标人员主档已合并，不能作为合并目标');
    }
    // 幂等：源已合并到同一目标
    if (Number(source.status) === PERSON_STATUS.MERGED) {
      if (Number(source.mergedIntoId) === targetPersonId) {
        return {
          ok: true,
          idempotent: true,
          sourcePersonId,
          targetPersonId,
          message: '源人员主档已合并到目标主档，无需重复操作',
        };
      }
      throw new CoolCommException('源人员主档已合并到其他主档，不能再次合并');
    }

    const allIdentities = (await repos.identity.find({})) || [];
    const sourceIdentities = allIdentities.filter(
      it => Number(it.personId) === sourcePersonId
    );
    const targetIdentities = allIdentities.filter(
      it => Number(it.personId) === targetPersonId
    );
    const targetRowKeys = new Set(
      targetIdentities.map(
        it =>
          `${it.sourceTable}:${Number(it.sourceId)}:${it.identityType}:${
            it.identityValue
          }`
      )
    );

    const conflicts: any[] = [];
    for (const it of sourceIdentities) {
      const rowKey = `${it.sourceTable}:${Number(it.sourceId)}:${
        it.identityType
      }:${it.identityValue}`;
      if (targetRowKeys.has(rowKey)) {
        conflicts.push({
          reason: 'DUPLICATE_ROW',
          identityId: Number(it.id),
          identityType: it.identityType,
          identityValue: it.identityValue,
          sourceTable: it.sourceTable,
          sourceId: Number(it.sourceId),
          personIds: [sourcePersonId, targetPersonId],
          detail: '目标主档已存在相同来源行的同一身份键',
        });
      }
      const others = allIdentities.filter(
        other =>
          other.identityType === it.identityType &&
          String(other.identityValue) === String(it.identityValue) &&
          ![sourcePersonId, targetPersonId].includes(Number(other.personId))
      );
      if (others.length > 0) {
        conflicts.push({
          reason: 'BOUND_TO_OTHER_PERSON',
          identityId: Number(it.id),
          identityType: it.identityType,
          identityValue: it.identityValue,
          sourceTable: it.sourceTable,
          sourceId: Number(it.sourceId),
          personIds: uniqIds(others.map(o => o.personId)),
          detail: `身份键 ${it.identityType}=${it.identityValue} 已被其他人员主档占用`,
        });
      }
    }
    if (conflicts.length > 0) {
      return {
        ok: false,
        reason: 'IDENTITY_CONFLICT',
        message: `身份键存在 ${conflicts.length} 项冲突，合并已拒绝`,
        conflicts,
      };
    }

    const movedRows: Record<string, number> = {};
    const moveRow = async (
      repo: Repository<any>,
      table: string
    ): Promise<number> => {
      const res: any = await repo.update(
        { personId: sourcePersonId },
        { personId: targetPersonId }
      );
      const affected = Number(res?.affected ?? 0);
      movedRows[table] = affected;
      return affected;
    };

    // 迁移身份键
    const identityRes: any = await repos.identity.update(
      { personId: sourcePersonId },
      { personId: targetPersonId }
    );
    const movedIdentities = Number(identityRes?.affected ?? sourceIdentities.length);

    // 迁移源表行（不改旧主键/旧字段，仅改可空 personId）
    await moveRow(repos.baseSysUser, 'base_sys_user');
    await moveRow(repos.staffStaff, 'staff_staff');
    await moveRow(repos.guide, 'user_guide');
    await moveRow(repos.expert, 'user_expert');
    await moveRow(repos.userInfo, 'user_info');

    // 源主档标记已合并
    await repos.person.update(
      { id: sourcePersonId },
      { status: PERSON_STATUS.MERGED, mergedIntoId: targetPersonId }
    );

    // 目标主档空字段补齐（不覆盖已有值）
    const targetPatch: any = {};
    if (!target.phone && source.phone) {
      targetPatch.phone = source.phone;
      if (!target.phoneKind || target.phoneKind === 'unknown') {
        targetPatch.phoneKind = source.phoneKind || 'personal';
      }
    }
    if (!target.name && source.name) {
      targetPatch.name = source.name;
    }
    if (Object.keys(targetPatch).length > 0) {
      await repos.person.update({ id: targetPersonId }, targetPatch);
    }

    const afterTarget = await repos.person.findOneBy({ id: targetPersonId });
    await this.writeOpLog(repos, {
      action: 'mergePersons',
      targetType: 'person',
      personId: targetPersonId,
      before: {
        sourcePerson: {
          id: sourcePersonId,
          name: source.name || '',
          phoneMasked: maskPhone(source.phone),
          status: Number(source.status),
          mergedIntoId: source.mergedIntoId ?? null,
        },
        targetPerson: {
          id: targetPersonId,
          name: target.name || '',
          phoneMasked: maskPhone(target.phone),
          status: Number(target.status),
        },
        sourceIdentityIds: sourceIdentities.map(it => Number(it.id)),
      },
      after: {
        mergedIntoId: targetPersonId,
        sourceStatus: PERSON_STATUS.MERGED,
        movedIdentities,
        movedRows,
        targetPhoneMasked: maskPhone(afterTarget?.phone),
      },
      remark: param?.remark ? String(param.remark) : null,
    });

    return {
      ok: true,
      sourcePersonId,
      targetPersonId,
      movedIdentities,
      movedRows,
      targetPerson: afterTarget,
    };
  }

  /**
   * 解绑/删除某个身份标识（person_identity 行）
   * 入参：{ identityId } 或 { personId, identityType, identityValue }
   * 幂等：标识已不存在时返回 alreadyGone=true。
   */
  async unbindIdentity(param: any = {}) {
    const repos = this.repos();
    let rows: any[] = [];
    const identityId = Number(param?.identityId);
    if (Number.isInteger(identityId) && identityId > 0) {
      const row = await repos.identity.findOneBy({ id: identityId });
      if (row) rows = [row];
    } else {
      const personId = Number(param?.personId);
      const identityType = String(param?.identityType || '').trim();
      const value = this.basePersonService.normalizeIdentity(
        identityType,
        param?.identityValue
      );
      if (
        !Number.isInteger(personId) ||
        personId <= 0 ||
        !identityType ||
        !value
      ) {
        throw new CoolCommException('请提供标识ID，或 personId + 标识类型 + 标识值');
      }
      const all = await repos.identity.find({ where: { personId } });
      rows = (all || []).filter(
        it =>
          it.identityType === identityType &&
          String(it.identityValue) === String(value)
      );
    }
    if (rows.length === 0) {
      return { ok: true, deleted: 0, alreadyGone: true, identities: [] };
    }
    const ids = rows.map(r => Number(r.id));
    for (const id of ids) {
      await (repos.identity as any).delete({ id });
    }
    const primaryPersonId = Number(rows[0].personId);
    await this.writeOpLog(repos, {
      action: 'unbindIdentity',
      targetType: 'identity',
      personId: primaryPersonId,
      sourceTable: rows[0].sourceTable,
      sourceId: Number(rows[0].sourceId),
      before: {
        identities: rows.map(r => ({
          id: Number(r.id),
          personId: Number(r.personId),
          identityType: r.identityType,
          identityValue:
            r.identityType === 'phone'
              ? maskPhone(r.identityValue)
              : r.identityValue,
          sourceTable: r.sourceTable,
          sourceId: Number(r.sourceId),
          isShared: Number(r.isShared ?? 0),
          verified: Number(r.verified ?? 0),
        })),
      },
      after: { deleted: ids.length },
      remark: param?.remark ? String(param.remark) : null,
    });
    return {
      ok: true,
      deleted: ids.length,
      alreadyGone: false,
      identityIds: ids,
    };
  }

  /**
   * 手工绑定身份标识到指定 person
   * - 全库唯一校验：同 (identityType, identityValue) 已绑定其他 person 则拒绝并列出；
   * - 同 person 同来源同键幂等；支持 statustable='manual' 的纯人工标识。
   */
  async bindIdentityManual(param: any = {}) {
    const repos = this.repos();
    const personId = Number(param?.personId);
    if (!Number.isInteger(personId) || personId <= 0) {
      throw new CoolCommException('人员主档ID不合法');
    }
    const person = await repos.person.findOneBy({ id: personId });
    if (!person) {
      throw new CoolCommException('人员主档不存在');
    }
    if (Number(person.status) === PERSON_STATUS.MERGED) {
      throw new CoolCommException('已合并的人员主档不能绑定标识');
    }
    const identityType = String(param?.identityType || '').trim();
    const value = this.basePersonService.normalizeIdentity(
      identityType,
      param?.identityValue
    );
    if (!value) {
      throw new CoolCommException('身份标识类型或取值不合法');
    }
    let sourceTable = String(param?.sourceTable || 'manual').trim();
    let sourceId = Number(param?.sourceId ?? 0);
    if (!sourceTable) sourceTable = 'manual';
    if (
      sourceTable !== 'manual' &&
      !(SOURCE_TABLES as readonly string[]).includes(sourceTable)
    ) {
      throw new CoolCommException(`不支持的来源表：${sourceTable}`);
    }
    if (sourceTable === 'manual') {
      sourceId = Number.isInteger(sourceId) && sourceId >= 0 ? sourceId : 0;
    } else {
      if (!Number.isInteger(sourceId) || sourceId <= 0) {
        throw new CoolCommException('来源表行ID不合法');
      }
      const sourceRow = await this.findSourceRow(repos, sourceTable, sourceId);
      if (!sourceRow) {
        throw new CoolCommException('来源表行不存在');
      }
    }

    const all = (await repos.identity.find({})) || [];
    const sameValueRows = all.filter(
      it =>
        it.identityType === identityType &&
        String(it.identityValue) === String(value)
    );
    const otherPersons = uniqIds(
      sameValueRows
        .map(it => Number(it.personId))
        .filter(pid => pid !== personId)
    );
    if (otherPersons.length > 0) {
      return {
        ok: false,
        reason: 'CONFLICT',
        message: `身份标识 ${identityType}=${
          identityType === 'phone' ? maskPhone(value) : value
        } 已被其他人员主档占用`,
        conflictPersonIds: otherPersons,
        conflicts: sameValueRows
          .filter(it => Number(it.personId) !== personId)
          .map(it => ({
            id: Number(it.id),
            personId: Number(it.personId),
            identityType: it.identityType,
            identityValue:
              it.identityType === 'phone'
                ? maskPhone(it.identityValue)
                : it.identityValue,
            sourceTable: it.sourceTable,
            sourceId: Number(it.sourceId),
            verified: Number(it.verified ?? 0),
          })),
      };
    }

    const sameSource = sameValueRows.find(
      it =>
        it.sourceTable === sourceTable &&
        Number(it.sourceId) === sourceId &&
        Number(it.personId) === personId
    );
    if (sameSource) {
      const patch: any = {};
      if (param?.isPrimary !== undefined && Number(param.isPrimary) !== Number(sameSource.isPrimary ?? 0)) {
        patch.isPrimary = Number(param.isPrimary);
      }
      if (param?.isShared !== undefined && Number(param.isShared) !== Number(sameSource.isShared ?? 0)) {
        patch.isShared = Number(param.isShared);
      }
      if (param?.verified !== undefined && Number(param.verified) !== Number(sameSource.verified ?? 0)) {
        patch.verified = Number(param.verified);
      }
      let identity = sameSource;
      if (Object.keys(patch).length > 0) {
        await repos.identity.update({ id: Number(sameSource.id) }, patch);
        identity = { ...sameSource, ...patch };
      }
      await this.writeOpLog(repos, {
        action: 'bindIdentity',
        targetType: 'identity',
        personId,
        sourceTable,
        sourceId,
        before: sameSource,
        after: identity,
        remark: param?.remark ? String(param.remark) : null,
      });
      return { ok: true, idempotent: true, identity };
    }

    const entity: any = {
      personId,
      identityType,
      identityValue: value,
      sourceTable,
      sourceId,
      isPrimary:
        param?.isPrimary !== undefined
          ? Number(param.isPrimary)
          : identityType === 'phone' && normalizePhone(person.phone) === value
          ? 1
          : 0,
      isShared: param?.isShared !== undefined ? Number(param.isShared) : 0,
      verified: param?.verified !== undefined ? Number(param.verified) : 1,
    };
    let saved: any;
    try {
      saved = await repos.identity.save(entity);
    } catch (err: any) {
      // 并发兜底：重新查同值绑定
      const again = (await repos.identity.find({})) || [];
      const hit = again.filter(
        it =>
          it.identityType === identityType &&
          String(it.identityValue) === String(value)
      );
      const others = uniqIds(
        hit.map(it => Number(it.personId)).filter(pid => pid !== personId)
      );
      if (others.length > 0) {
        return {
          ok: false,
          reason: 'CONFLICT',
          message: '身份标识已被其他人员主档占用',
          conflictPersonIds: others,
        };
      }
      throw err;
    }
    await this.writeOpLog(repos, {
      action: 'bindIdentity',
      targetType: 'identity',
      personId,
      sourceTable,
      sourceId,
      before: null,
      after: saved,
      remark: param?.remark ? String(param.remark) : null,
    });
    return { ok: true, identity: saved };
  }

  /**
   * 标记/恢复手机号为公用号（shared）
   * - 更新 base_person.phoneKind（本人 + 同号其他主档）；
   * - 更新相关 phone 身份行 isShared。
   */
  async setPhoneShared(param: any = {}) {
    const repos = this.repos();
    const personId = Number(param?.personId);
    if (!Number.isInteger(personId) || personId <= 0) {
      throw new CoolCommException('人员主档ID不合法');
    }
    const person = await repos.person.findOneBy({ id: personId });
    if (!person) {
      throw new CoolCommException('人员主档不存在');
    }
    if (Number(person.status) === PERSON_STATUS.MERGED) {
      throw new CoolCommException('已合并的人员主档不能标记公用号');
    }
    const phone = normalizePhone(person.phone);
    if (!phone) {
      throw new CoolCommException('该人员主档没有可用手机号');
    }
    const shared =
      param?.shared === true ||
      Number(param?.shared) === 1 ||
      String(param?.shared) === '1';
    const nextKind = shared ? 'shared' : 'personal';
    const nextSharedFlag = shared ? 1 : 0;

    const persons = (await repos.person.find({})) || [];
    const relatedPersons = persons.filter(
      p => p.id === personId || normalizePhone(p.phone) === phone
    );
    const updatedPersonIds: number[] = [];
    for (const p of relatedPersons) {
      if (p.phoneKind === nextKind) {
        continue;
      }
      await repos.person.update({ id: Number(p.id) }, { phoneKind: nextKind });
      updatedPersonIds.push(Number(p.id));
    }

    const identities = (await repos.identity.find({})) || [];
    const relatedIdentities = identities.filter(
      it =>
        it.identityType === 'phone' &&
        (normalizePhone(it.identityValue) === phone ||
          Number(it.personId) === personId)
    );
    const updatedIdentityIds: number[] = [];
    for (const it of relatedIdentities) {
      if (Number(it.isShared ?? 0) === nextSharedFlag) continue;
      await repos.identity.update(
        { id: Number(it.id) },
        { isShared: nextSharedFlag }
      );
      updatedIdentityIds.push(Number(it.id));
    }

    const changed =
      updatedPersonIds.length > 0 || updatedIdentityIds.length > 0;
    await this.writeOpLog(repos, {
      action: 'setPhoneShared',
      targetType: 'person',
      personId,
      before: {
        phoneMasked: maskPhone(phone),
        phoneKind: person.phoneKind,
        identityIds: relatedIdentities.map(it => Number(it.id)),
        sharedIdentityIds: relatedIdentities
          .filter(it => Number(it.isShared ?? 0) === 1)
          .map(it => Number(it.id)),
      },
      after: {
        shared,
        phoneKind: nextKind,
        updatedPersonIds,
        updatedIdentityIds,
      },
      remark: param?.remark ? String(param.remark) : null,
    });

    const updatedPerson = await repos.person.findOneBy({ id: personId });
    return {
      ok: true,
      personId,
      phoneMasked: maskPhone(phone),
      shared,
      phoneKind: nextKind,
      changed,
      updatedPersonIds,
      updatedIdentityIds,
      person: updatedPerson,
    };
  }

  private async findSourceRow(
    repos: Repos,
    table: string,
    id: number
  ): Promise<any> {
    // 非法来源行 id（undefined/NaN/非正整数）直接视为不存在，禁止带进 SQL 查询
    const sourceRowId = Number(id);
    if (!Number.isInteger(sourceRowId) || sourceRowId <= 0) {
      return null;
    }
    id = sourceRowId;
    if (table === 'base_sys_user') {
      return await repos.baseSysUser.findOneBy({ id });
    }
    if (table === 'staff_staff') {
      return await repos.staffStaff.findOneBy({ id });
    }
    if (table === 'user_guide') {
      return await repos.guide.findOneBy({ id });
    }
    if (table === 'user_expert') {
      return await repos.expert.findOneBy({ id });
    }
    if (table === 'user_info') {
      return await repos.userInfo.findOneBy({ id });
    }
    return null;
  }

  private sourceRowName(table: string, row: any): string {
    if (!row) return '';
    if (table === 'base_sys_user') {
      return String(row.name || row.nickName || row.username || '').trim();
    }
    if (table === 'staff_staff') {
      return String(row.nickname || '').trim();
    }
    if (table === 'user_info') {
      return String(row.realName || row.nickName || '').trim();
    }
    return String(row.name || '').trim();
  }

  /** 从源表行提取身份键（用于改挂后补写 identity） */
  private keysFromSourceRow(
    table: string,
    row: any
  ): Array<{ identityType: string; identityValue: string; isShared?: number; isPrimary?: number }> {
    const keys: Array<{
      identityType: string;
      identityValue: string;
      isShared?: number;
      isPrimary?: number;
    }> = [];
    const phone = normalizePhone(row?.phone);
    if (phone) {
      keys.push({
        identityType: 'phone',
        identityValue: phone,
        isPrimary: 1,
      });
    }
    if (
      table === 'base_sys_user' ||
      table === 'staff_staff'
    ) {
      const wecom = String(row?.qywxUserId ?? '').trim();
      if (wecom) {
        keys.push({ identityType: 'wecom_userid', identityValue: wecom });
      }
    }
    if (table === 'staff_staff') {
      if (isRealUnionid(row?.unionid)) {
        keys.push({ identityType: 'unionid', identityValue: String(row.unionid).trim() });
      }
      const openid = String(row?.openid ?? '').trim();
      if (openid) {
        keys.push({ identityType: 'staff_openid', identityValue: openid });
      }
    }
    if (table === 'user_expert') {
      const openid = String(row?.openid ?? '').trim();
      if (openid) {
        keys.push({ identityType: 'user_openid', identityValue: openid });
      }
    }
    if (table === 'user_info') {
      if (isRealUnionid(row?.unionid)) {
        keys.push({ identityType: 'unionid', identityValue: String(row.unionid).trim() });
      }
    }
    return Array.from(
      new Map(
        keys.map(k => [`${k.identityType}:${k.identityValue}`, k] as const)
      ).values()
    );
  }

  /**
   * 改挂源表行到指定 person，或为其新建 person
   * 入参：{ sourceTable, sourceId, personId?, createNew?: boolean|{name?,phone?,remark?}, remark? }
   */
  @CoolTransaction({ isolation: 'READ COMMITTED' })
  async moveSourceRow(param: any = {}, queryRunner?: QueryRunner) {
    const repos = this.repos(queryRunner?.manager);
    const sourceTable = String(param?.sourceTable || '').trim();
    const sourceId = Number(param?.sourceId);
    if (!(SOURCE_TABLES as readonly string[]).includes(sourceTable)) {
      throw new CoolCommException(`不支持的来源表：${sourceTable}`);
    }
    if (!Number.isInteger(sourceId) || sourceId <= 0) {
      throw new CoolCommException('来源表行ID不合法');
    }
    const row = await this.findSourceRow(repos, sourceTable, sourceId);
    if (!row) {
      throw new CoolCommException('来源表行不存在');
    }
    const oldPersonId =
      row.personId != null && Number(row.personId) > 0
        ? Number(row.personId)
        : null;

    const createNewInput =
      param?.createNew === true || param?.createNew === 1
        ? {}
        : param?.createNew
        ? param.createNew
        : null;

    let targetPersonId: number | null = null;
    let targetPerson: any = null;
    if (param?.personId !== undefined && param?.personId !== null && param?.personId !== '') {
      targetPersonId = Number(param.personId);
      if (!Number.isInteger(targetPersonId) || targetPersonId <= 0) {
        throw new CoolCommException('目标人员主档ID不合法');
      }
      targetPerson = await repos.person.findOneBy({ id: targetPersonId });
      if (!targetPerson) {
        throw new CoolCommException('目标人员主档不存在');
      }
      if (Number(targetPerson.status) === PERSON_STATUS.MERGED) {
        throw new CoolCommException('目标人员主档已合并，请选择保留主档');
      }
    } else if (!createNewInput) {
      throw new CoolCommException('请指定目标人员主档，或选择新建人员主档');
    }

    // 幂等：已挂在目标主档
    if (
      targetPersonId &&
      oldPersonId === targetPersonId &&
      !param?.forceResync
    ) {
      return {
        ok: true,
        idempotent: true,
        sourceTable,
        sourceId,
        fromPersonId: oldPersonId,
        toPersonId: targetPersonId,
        changed: false,
      };
    }

    const allIdentities = (await repos.identity.find({})) || [];
    const rowIdentities = allIdentities.filter(
      it =>
        it.sourceTable === sourceTable && Number(it.sourceId) === sourceId
    );
    const desiredKeys = this.keysFromSourceRow(sourceTable, row);

    // 唯一性冲突校验：期望身份键已绑定到其他 person（排除旧主档与目标主档）
    const allowedPersonIds = uniqIds([
      ...(oldPersonId ? [oldPersonId] : []),
      ...(targetPersonId ? [targetPersonId] : []),
    ]);
    const conflicts: any[] = [];
    for (const key of desiredKeys) {
      const normalized = this.basePersonService.normalizeIdentity(
        key.identityType,
        key.identityValue
      );
      if (!normalized) continue;
      const clashes = allIdentities.filter(
        it =>
          it.identityType === key.identityType &&
          String(it.identityValue) === String(normalized) &&
          !(tableOfIdentity(it, sourceTable, sourceId)) &&
          !allowedPersonIds.includes(Number(it.personId))
      );
      if (clashes.length > 0) {
        conflicts.push({
          reason: 'BOUND_TO_OTHER_PERSON',
          identityType: key.identityType,
          identityValue:
            key.identityType === 'phone' ? maskPhone(normalized) : normalized,
          personIds: uniqIds(clashes.map(c => c.personId)),
          detail: `身份键 ${key.identityType} 已被其他人员主档占用`,
        });
      }
    }
    if (conflicts.length > 0) {
      return {
        ok: false,
        reason: 'IDENTITY_CONFLICT',
        message: `身份键存在 ${conflicts.length} 项冲突，改挂已拒绝`,
        conflicts,
      };
    }

    // 新建 person（在冲突校验通过后）
    let createdPerson = false;
    if (!targetPersonId) {
      const nameRaw = createNewInput.name ?? this.sourceRowName(sourceTable, row);
      const phoneRaw =
        createNewInput.phone !== undefined
          ? createNewInput.phone
          : row.phone;
      const phone = normalizePhone(phoneRaw);
      let phoneKind = 'unknown';
      if (phone) {
        // 新口径：命中 dealer_dealer.phone 不再直接标 shared（仅作提示），
        // 仅当同手机号已有 shared 主档或 isShared=1 身份行时沿用 shared
        const personsAll = (await repos.person.find({})) || [];
        const otherShared =
          personsAll.some(
            p =>
              normalizePhone(p.phone) === phone && p.phoneKind === 'shared'
          ) ||
          allIdentities.some(
            it =>
              it.identityType === 'phone' &&
              normalizePhone(it.identityValue) === phone &&
              Number(it.isShared ?? 0) === 1
          );
        phoneKind = otherShared ? 'shared' : 'personal';
      }
      const saved: any = await repos.person.save({
        name: String(nameRaw ?? '').trim() || null,
        phone: phone || null,
        phoneKind,
        status: PERSON_STATUS.ACTIVE,
        mergedIntoId: null,
        remark:
          createNewInput.remark ||
          param?.remark ||
          `人员主档人工新建 来源:${sourceTable}#${sourceId}`,
      });
      targetPersonId = Number(saved.id);
      targetPerson = saved;
      createdPerson = true;
    }

    // 1) 改挂源表行 personId
    const tableRepo =
      sourceTable === 'base_sys_user'
        ? repos.baseSysUser
        : sourceTable === 'staff_staff'
        ? repos.staffStaff
        : sourceTable === 'user_guide'
        ? repos.guide
        : sourceTable === 'user_expert'
        ? repos.expert
        : repos.userInfo;
    await tableRepo.update({ id: sourceId }, { personId: targetPersonId });

    // 2) 迁移该来源行已有 identity 到目标主档
    const movedIdentityIds: number[] = [];
    for (const it of rowIdentities) {
      if (Number(it.personId) !== targetPersonId) {
        await repos.identity.update(
          { id: Number(it.id) },
          { personId: targetPersonId }
        );
      }
      movedIdentityIds.push(Number(it.id));
    }

    // 3) 补写来源行缺少的身份键（按唯一性校验后写入）
    const createdIdentityIds: number[] = [];
    const existingKeys = new Set(
      [
        ...rowIdentities.map(
          it => `${it.identityType}:${String(it.identityValue)}`
        ),
        ...allIdentities
          .filter(
            it =>
              Number(it.personId) === targetPersonId &&
              it.sourceTable === sourceTable &&
              Number(it.sourceId) === sourceId
          )
          .map(it => `${it.identityType}:${String(it.identityValue)}`),
      ]
    );
    for (const key of desiredKeys) {
      const normalized = this.basePersonService.normalizeIdentity(
        key.identityType,
        key.identityValue
      );
      if (!normalized) continue;
      const mapKey = `${key.identityType}:${normalized}`;
      if (existingKeys.has(mapKey)) continue;
      const sharedPhone =
        key.identityType === 'phone' &&
        String((targetPerson as any)?.phoneKind || '') === 'shared';
      const saved: any = await repos.identity.save({
        personId: targetPersonId,
        identityType: key.identityType,
        identityValue: normalized,
        sourceTable,
        sourceId,
        isPrimary:
          key.identityType === 'phone'
            ? 1
            : key.isPrimary !== undefined
            ? Number(key.isPrimary)
            : 0,
        isShared: key.isShared !== undefined ? Number(key.isShared) : sharedPhone ? 1 : 0,
        verified: 1,
      });
      createdIdentityIds.push(Number(saved.id));
    }

    await this.writeOpLog(repos, {
      action: 'moveSourceRow',
      targetType: 'source_row',
      personId: targetPersonId,
      sourceTable,
      sourceId,
      before: {
        sourceTable,
        sourceId,
        sourceName: this.sourceRowName(sourceTable, row),
        phoneMasked: maskPhone(row.phone),
        personId: oldPersonId,
        identityIds: rowIdentities.map(it => Number(it.id)),
      },
      after: {
        personId: targetPersonId,
        createdPerson,
        movedIdentityIds,
        createdIdentityIds,
      },
      remark: param?.remark ? String(param.remark) : null,
    });

    const updatedPerson = await repos.person.findOneBy({
      id: targetPersonId,
    });
    return {
      ok: true,
      sourceTable,
      sourceId,
      fromPersonId: oldPersonId,
      toPersonId: targetPersonId,
      createdPerson,
      movedIdentityIds,
      createdIdentityIds,
      changed: true,
      person: updatedPerson,
    };
  }

  /**
   * 人员状态变更（0 离职/停用，1 在职）
   * - 调用 BasePersonService.setPersonStatus（离职联动停用 staff_staff/base_sys_user
   *   并派发 staff.deactivated）；
   * - 启用只恢复主档状态，不自动恢复已停用的后台/员工端账号（需单独启用，避免误授权）；
   * - 幂等：状态未变化时返回 changed=false，不重复派发事件；写审计。
   */
  async changeStatus(param: any = {}) {
    const repos = this.repos();
    const personId = Number(param?.personId);
    const nextStatus = Number(param?.status);
    if (!Number.isInteger(personId) || personId <= 0) {
      throw new CoolCommException('人员主档ID不合法');
    }
    if (![0, 1].includes(nextStatus)) {
      throw new CoolCommException('人员状态不合法（0离职/停用 1在职；合并请使用合并操作）');
    }
    const person = await repos.person.findOneBy({ id: personId });
    if (!person) {
      throw new CoolCommException('人员主档不存在');
    }
    if (Number(person.status) === PERSON_STATUS.MERGED) {
      throw new CoolCommException('已合并的人员主档不能变更状态');
    }
    const changed = Number(person.status) !== nextStatus;
    let result: any = null;
    if (changed) {
      result = await this.basePersonService.setPersonStatus(
        personId,
        nextStatus
      );
    }
    await this.writeOpLog(repos, {
      action: 'changeStatus',
      targetType: 'person',
      personId,
      before: { status: Number(person.status) },
      after: {
        status: nextStatus,
        changed,
        adminIds: result?.adminIds || [],
        staffIds: result?.staffIds || [],
        emittedStaffIds: result?.emittedStaffIds || [],
      },
      remark: param?.remark ? String(param.remark) : null,
    });
    const updated = await repos.person.findOneBy({ id: personId });
    return {
      ok: true,
      personId,
      status: nextStatus,
      changed,
      result,
      person: updated,
      note:
        nextStatus === 1
          ? '启用仅恢复人员主档为在职，已停用的后台账号与员工端账号需按需单独启用'
          : '离职/停用已联动停用名下后台账号与员工端账号，并派发员工停用事件',
    };
  }

  /** 人工操作审计日志分页 */
  async opLogs(params: any = {}) {
    const repos = this.repos();
    const all = ((await repos.opLog.find({})) || []).slice();
    let list = all;
    if (params?.personId !== undefined && params?.personId !== null && params?.personId !== '') {
      const pid = Number(params.personId);
      if (Number.isInteger(pid) && pid > 0) {
        list = list.filter(log => Number(log.personId) === pid);
      }
    }
    if (params?.action) {
      const action = String(params.action).trim();
      list = list.filter(log => String(log.action) === action);
    }
    list.sort((a: any, b: any) => Number(b.id) - Number(a.id));
    const paged = paginate(list, params?.page, params?.size);
    return {
      list: paged.list.map(log => this.formatOpLog(log)),
      pagination: paged.pagination,
    };
  }
}

/** 辅助：判断 identity 行是否属于指定来源行 */
function tableOfIdentity(
  it: any,
  sourceTable: string,
  sourceId: number
): boolean {
  return (
    it.sourceTable === sourceTable && Number(it.sourceId) === Number(sourceId)
  );
}

function itemLabel(items: ConflictItem[], code: string): string {
  return (
    items.find(item => item.reasonCode === code)?.reasonLabel ||
    CONFLICT_REASON_META[code]?.label ||
    code
  );
}
