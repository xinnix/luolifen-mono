import 'reflect-metadata';
import { BasePersonAdminService } from '../src/modules/base/service/person_admin';
import { BasePersonService } from '../src/modules/base/service/person';
import { createFakeRepo } from './person_test_helpers';

/**
 * 人员主档管理端（批 4）单测（不连库）：
 * 列表筛选 / 详情 / 冲突清单 / 合并冲突拒绝与成功迁移 / 解绑 /
 * 绑定唯一性 / 标记公用号（后端兼容能力）/ 改挂源表行 / 状态变更 / 审计写入。
 */

const buildFixture = () => ({
  persons: [
    {
      id: 1,
      name: '张三',
      phone: '13800138000',
      phoneKind: 'personal',
      status: 1,
      mergedIntoId: null,
    },
    {
      id: 2,
      name: '张三',
      phone: '13800138000',
      phoneKind: 'personal',
      status: 1,
      mergedIntoId: null,
    },
    {
      id: 3,
      name: '李四',
      phone: '13900139000',
      phoneKind: 'personal',
      status: 1,
      mergedIntoId: null,
    },
    {
      id: 4,
      name: '王五',
      phone: '13700137000',
      phoneKind: 'shared',
      status: 1,
      mergedIntoId: null,
    },
    {
      id: 5,
      name: '赵六',
      phone: '13600136000',
      phoneKind: 'personal',
      status: 2,
      mergedIntoId: 3,
    },
  ],
  identities: [
    {
      id: 1,
      personId: 1,
      identityType: 'phone',
      identityValue: '13800138000',
      sourceTable: 'base_sys_user',
      sourceId: 10,
      isPrimary: 1,
      isShared: 0,
      verified: 1,
    },
    {
      id: 2,
      personId: 2,
      identityType: 'phone',
      identityValue: '13800138000',
      sourceTable: 'staff_staff',
      sourceId: 20,
      isPrimary: 1,
      isShared: 0,
      verified: 0,
    },
    {
      id: 3,
      personId: 3,
      identityType: 'phone',
      identityValue: '13900139000',
      sourceTable: 'base_sys_user',
      sourceId: 11,
      isPrimary: 1,
      isShared: 0,
      verified: 1,
    },
    {
      id: 4,
      personId: 4,
      identityType: 'phone',
      identityValue: '13700137000',
      sourceTable: 'base_sys_user',
      sourceId: 12,
      isPrimary: 1,
      isShared: 1,
      verified: 1,
    },
    {
      id: 5,
      personId: 1,
      identityType: 'wecom_userid',
      identityValue: 'wx_zhangsan',
      sourceTable: 'base_sys_user',
      sourceId: 10,
      isPrimary: 0,
      isShared: 0,
      verified: 1,
    },
  ],
  admins: [
    {
      id: 1,
      username: 'admin',
      name: '超级管理员',
      phone: '13000130000',
      status: 1,
      isDeleted: 0,
      personId: null,
    },
    {
      id: 10,
      username: 'zhangsan',
      name: '张三',
      phone: '13800138000',
      qywxUserId: 'wx_zhangsan',
      status: 1,
      isDeleted: 0,
      personId: 1,
    },
    {
      id: 11,
      username: 'lisi',
      name: '李四',
      phone: '13900139000',
      status: 1,
      isDeleted: 0,
      personId: 3,
    },
    {
      id: 12,
      username: 'wangwu',
      name: '王五',
      phone: '13700137000',
      status: 1,
      isDeleted: 0,
      personId: 4,
    },
    {
      id: 13,
      username: 'unbound',
      name: '未挂接',
      phone: '13500135000',
      status: 1,
      isDeleted: 0,
      personId: null,
    },
    {
      id: 14,
      username: 'zhangsanfeng',
      name: '张三丰',
      phone: '13800138000',
      status: 1,
      isDeleted: 0,
      personId: null,
    },
    {
      id: 99,
      username: 'admin_sys',
      name: 'admin',
      phone: '13000130001',
      status: 1,
      isDeleted: 0,
      personId: null,
    },
  ],
  staffs: [
    {
      id: 20,
      phone: '13800138000',
      adminId: null,
      qywxUserId: 'wx_staff_20',
      unionid: 'admin-20',
      openid: '',
      nickname: '张三',
      status: 1,
      isDeleted: 0,
      personId: 2,
    },
    {
      id: 21,
      phone: '',
      adminId: null,
      qywxUserId: '',
      unionid: 'demo-1',
      openid: '',
      nickname: '黑户',
      status: 1,
      isDeleted: 0,
      personId: null,
    },
    {
      id: 22,
      phone: '13800138000',
      adminId: 10,
      qywxUserId: '',
      unionid: 'oUNION_123',
      openid: 'oOPEN',
      nickname: '张三',
      status: 1,
      isDeleted: 0,
      personId: 1,
    },
    {
      id: 23,
      phone: '13900139000',
      adminId: 11,
      qywxUserId: '',
      unionid: 'oUNION_LISI',
      openid: '',
      nickname: '李四',
      status: 1,
      isDeleted: 0,
      personId: 3,
    },
  ],
  guides: [
    {
      id: 30,
      name: '美导A',
      phone: '13900139000',
      guideCode: 'G001',
      status: 1,
      adminUserId: 11,
      isDeleted: 0,
      personId: 3,
    },
  ],
  experts: [
    {
      id: 40,
      name: '美容师A',
      phone: '13600136000',
      salerCode: 'E001',
      openid: '',
      status: 1,
      adminUserId: null,
      isDeleted: 0,
      personId: 5,
    },
  ],
  userInfos: [],
  dealers: [],
  opLogs: [],
});

const buildAdminService = (overrides: any = {}) => {
  const fixture: any = { ...buildFixture(), ...overrides };
  const repos = {
    person: createFakeRepo(fixture.persons),
    identity: createFakeRepo(fixture.identities),
    opLog: createFakeRepo(fixture.opLogs),
    admin: createFakeRepo(fixture.admins),
    staff: createFakeRepo(fixture.staffs),
    guide: createFakeRepo(fixture.guides),
    expert: createFakeRepo(fixture.experts),
    userInfo: createFakeRepo(fixture.userInfos),
    dealer: createFakeRepo(fixture.dealers),
  };
  const svc = new BasePersonAdminService();
  (svc as any).personEntity = repos.person;
  (svc as any).identityEntity = repos.identity;
  (svc as any).opLogEntity = repos.opLog;
  (svc as any).baseSysUserEntity = repos.admin;
  (svc as any).staffStaffEntity = repos.staff;
  (svc as any).userGuideEntity = repos.guide;
  (svc as any).userExpertEntity = repos.expert;
  (svc as any).userInfoEntity = repos.userInfo;
  (svc as any).dealerDealerEntity = repos.dealer;
  (svc as any).ctx = { admin: { userId: 1, username: 'admin' } };
  (svc as any).logger = {
    warn: jest.fn(),
    info: jest.fn(),
    error: jest.fn(),
  };

  const emits: any[] = [];
  const core = new BasePersonService();
  (core as any).personEntity = repos.person;
  (core as any).identityEntity = repos.identity;
  (core as any).baseSysUserEntity = repos.admin;
  (core as any).staffStaffEntity = repos.staff;
  (core as any).dealerDealerEntity = repos.dealer;
  (core as any).userExpertEntity = repos.expert;
  (core as any).mallOutboxService = {
    emit: async (p: any) => {
      emits.push(p);
    },
  };
  (core as any).midwayCache = { del: async () => undefined };
  (core as any).logger = {
    warn: jest.fn(),
    info: jest.fn(),
    error: jest.fn(),
  };
  (svc as any).basePersonService = core;

  return { svc, repos, core, emits };
};

describe('BasePersonAdminService 列表与详情', () => {
  it('personPage：返回主档、脱敏手机号、外部标识、关联账号与冲突摘要', async () => {
    const { svc } = buildAdminService();
    const res = await svc.personPage({ page: 1, size: 20 });
    expect(res.pagination.total).toBe(5);
    expect(res.counts.total).toBe(5);
    expect(res.counts.merged).toBe(1);
    const p1 = res.list.find((x: any) => x.personId === 1);
    expect(p1).toBeTruthy();
    expect(p1.phoneMasked).toBe('138****8000');
    expect(p1.wecomUserids).toEqual(expect.arrayContaining(['wx_zhangsan']));
    expect(p1.unionids).toEqual(expect.arrayContaining(['oUNION_123']));
    expect(p1.openids).toEqual(expect.arrayContaining(['oOPEN']));
    expect(p1.baseSysUsers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 10, username: 'zhangsan' }),
      ])
    );
    expect(p1.staffStaffs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 22, phoneMasked: '138****8000' }),
      ])
    );
    expect(p1.roles).toEqual(expect.arrayContaining(['后台账号', '员工端']));
    expect(p1.conflictCount).toBeGreaterThan(0);
  });

  it('personPage：关键词/状态/类型筛选', async () => {
    const { svc } = buildAdminService();
    // 关键词按姓名
    const byName = await svc.personPage({ keyword: '李四', page: 1, size: 20 });
    expect(byName.list.map((x: any) => x.personId)).toEqual([3]);
    // 关键词按手机号（支持带空格/规范化）
    const byPhone = await svc.personPage({
      keyword: '13900139000',
      page: 1,
      size: 20,
    });
    expect(byPhone.list.map((x: any) => x.personId)).toEqual([3]);
    // 关键词按企微 userid
    const byWecom = await svc.personPage({
      keyword: 'wx_zhangsan',
      page: 1,
      size: 20,
    });
    expect(byWecom.list.map((x: any) => x.personId)).toEqual([1]);
    // 状态筛选：已合并
    const merged = await svc.personPage({
      status: 2,
      page: 1,
      size: 20,
    });
    expect(merged.list.map((x: any) => x.personId)).toEqual([5]);
    // 类型筛选：已合并
    const typeMerged = await svc.personPage({
      type: 'merged',
      page: 1,
      size: 20,
    });
    expect(typeMerged.list.map((x: any) => x.personId)).toEqual([5]);
    // 类型筛选：仅冲突
    const conflict = await svc.personPage({
      type: 'conflict',
      page: 1,
      size: 20,
    });
    expect(conflict.list.map((x: any) => x.personId)).toEqual(
      expect.arrayContaining([1, 2])
    );
    expect(conflict.list.map((x: any) => x.personId)).not.toContain(5);
    // 分页
    const paged = await svc.personPage({ page: 2, size: 2 });
    expect(paged.list).toHaveLength(2);
    expect(paged.pagination).toMatchObject({ page: 2, size: 2, total: 5 });
  });

  it('personPage：按 personIds 限定候选主档范围', async () => {
    const { svc } = buildAdminService();
    // 仅返回指定主档，按主档 ID 倒序
    const scoped = await svc.personPage({
      personIds: [1, 3],
      page: 1,
      size: 20,
    });
    expect(scoped.list.map((x: any) => x.personId)).toEqual([3, 1]);
    expect(scoped.pagination.total).toBe(2);
    // 逗号分隔字符串入参同样生效，可与关键词组合
    const byKeyword = await svc.personPage({
      personIds: '1,2',
      keyword: '李四',
      page: 1,
      size: 20,
    });
    expect(byKeyword.list).toEqual([]);
    expect(byKeyword.pagination.total).toBe(0);
    // 空集合返回空列表，不退化为全量
    const empty = await svc.personPage({ personIds: [], page: 1, size: 20 });
    expect(empty.list).toEqual([]);
    expect(empty.pagination.total).toBe(0);
  });

  it('personPage：仅命中 DEALER_PHONE_HINT（low）的主档不计入待人工', async () => {
    const { svc } = buildAdminService({
      persons: [
        {
          id: 10,
          name: '门店号',
          phone: '13300133000',
          phoneKind: 'personal',
          status: 1,
          mergedIntoId: null,
        },
      ],
      identities: [
        {
          id: 10,
          personId: 10,
          identityType: 'phone',
          identityValue: '13300133000',
          sourceTable: 'base_sys_user',
          sourceId: 100,
          isPrimary: 1,
          isShared: 0,
          verified: 1,
        },
      ],
      admins: [
        {
          id: 100,
          username: 'store',
          name: '门店号',
          phone: '13300133000',
          status: 1,
          isDeleted: 0,
          personId: 10,
        },
      ],
      staffs: [],
      guides: [],
      experts: [],
      dealers: [{ id: 900, phone: '13300133000' }],
    });
    const res = await svc.personPage({ page: 1, size: 20 });
    expect(res.list).toHaveLength(1);
    const view = res.list[0];
    // 提示仍保留在身份对账冲突列表与原因统计中
    expect(view.conflictReasons.map((r: any) => r.reasonCode)).toEqual([
      'DEALER_PHONE_HINT',
    ]);
    expect(view.conflictCount).toBe(1);
    expect(view.hasConflict).toBe(false);
    // 仅 low 提示 → 不进入待人工
    expect(view.pending).toBe(false);
    expect(res.counts.pending).toBe(0);
    expect(res.counts.conflict).toBe(0);
    expect(res.counts.normal).toBe(1);
    const pendingPage = await svc.personPage({
      type: 'pending',
      page: 1,
      size: 20,
    });
    expect(pendingPage.list).toHaveLength(0);
    // 冲突清单仍照常展示该提示
    const conflicts = await svc.conflictList({ page: 1, size: 20 });
    expect(conflicts.list.map((x: any) => x.reasonCode)).toContain(
      'DEALER_PHONE_HINT'
    );
  });

  it('personPage：存在 high 冲突时主档进入待人工', async () => {
    const { svc } = buildAdminService();
    const res = await svc.personPage({ page: 1, size: 20 });
    const p1 = res.list.find((x: any) => x.personId === 1);
    expect(p1.hasConflict).toBe(true);
    expect(p1.pending).toBe(true);
    expect(res.counts.pending).toBeGreaterThan(0);
    const pendingPage = await svc.personPage({
      type: 'pending',
      page: 1,
      size: 20,
    });
    expect(pendingPage.list.map((x: any) => x.personId)).toContain(1);
  });

  it('personPage：存在 medium 冲突时主档进入待人工', async () => {
    const { svc } = buildAdminService({
      persons: [
        {
          id: 10,
          name: '门店号',
          phone: '13300133000',
          phoneKind: 'personal',
          status: 1,
          mergedIntoId: null,
        },
      ],
      identities: [
        {
          id: 10,
          personId: 10,
          identityType: 'phone',
          identityValue: '13300133000',
          sourceTable: 'base_sys_user',
          sourceId: 100,
          isPrimary: 1,
          isShared: 0,
          verified: 1,
        },
      ],
      admins: [
        {
          id: 100,
          username: 'store',
          name: '门店号',
          phone: '13300133000',
          status: 1,
          isDeleted: 0,
          personId: 10,
        },
      ],
      staffs: [
        {
          id: 200,
          phone: '13300133000',
          adminId: 100,
          qywxUserId: '',
          unionid: 'admin-200',
          openid: '',
          nickname: '门店号',
          status: 1,
          isDeleted: 0,
          personId: 10,
        },
      ],
      guides: [],
      experts: [],
      dealers: [],
    });
    const res = await svc.personPage({ page: 1, size: 20 });
    const view = res.list.find((x: any) => x.personId === 10);
    expect(view.conflictReasons.map((r: any) => r.reasonCode)).toContain(
      'PLACEHOLDER_UNIONID'
    );
    expect(view.hasConflict).toBe(true);
    expect(view.pending).toBe(true);
    expect(res.counts.pending).toBe(1);
  });

  it('personDetail：完整标识列表、关联源表行、冲突与审计', async () => {
    const { svc } = buildAdminService();
    const detail: any = await svc.personDetail({ personId: 1 });
    expect(detail.personId).toBe(1);
    expect(detail.identities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 1,
          identityType: 'phone',
          identityValueMasked: '138****8000',
          sourceTable: 'base_sys_user',
          sourceId: 10,
          verified: 1,
          isShared: 0,
          sourceName: '张三',
        }),
        expect.objectContaining({
          id: 5,
          identityType: 'wecom_userid',
          identityValue: 'wx_zhangsan',
          verified: 1,
        }),
      ])
    );
    expect(detail.baseSysUsers.map((u: any) => u.id)).toEqual([10]);
    expect(detail.staffStaffs.map((s: any) => s.id)).toEqual([22]);
    expect(detail.conflicts.length).toBeGreaterThan(0);
    expect(detail.conflicts.map((c: any) => c.reasonCode)).toEqual(
      expect.arrayContaining(['IDENTITY_DUPLICATE_UNVERIFIED'])
    );

    // 已合并主档展示合并指向 / 被合并来源
    const mergedDetail: any = await svc.personDetail({ personId: 5 });
    expect(mergedDetail.mergedInto).toMatchObject({
      personId: 3,
      name: '李四',
    });
    const targetDetail: any = await svc.personDetail({ personId: 3 });
    expect(targetDetail.mergedFrom.map((p: any) => p.personId)).toEqual([5]);
    expect(targetDetail.guides.map((g: any) => g.id)).toEqual([30]);

    await expect(svc.personDetail({ personId: 999 })).rejects.toThrow(
      '人员主档不存在'
    );
  });
});

describe('BasePersonAdminService 冲突清单', () => {
  it('复用回填分类并补充全局冲突：同号异名/占位 unionid/空号无 admin/未挂接/标识重复（不再产出共用手机号项）', async () => {
    const { svc } = buildAdminService();
    const res = await svc.conflictList({ page: 1, size: 100 });
    const codes = new Set(res.list.map((x: any) => x.reasonCode));
    expect(codes.has('SAME_PHONE_DIFF_NAME')).toBe(true);
    expect(codes.has('SHARED_PHONE')).toBe(false);
    expect(res.reasons.some((r: any) => r.reasonCode === 'SHARED_PHONE')).toBe(false);
    expect(
      res.list.every((x: any) => x.reasonCode !== 'SHARED_PHONE')
    ).toBe(true);
    // 建议动作中不再出现 markShared / unmarkShared
    expect(
      res.list.every(
        (x: any) =>
          !(x.actionTypes || []).includes('markShared') &&
          !(x.actionTypes || []).includes('unmarkShared')
      )
    ).toBe(true);
    expect(codes.has('PLACEHOLDER_UNIONID')).toBe(true);
    expect(codes.has('NO_PHONE_NO_ADMIN')).toBe(true);
    expect(codes.has('UNBOUND_SOURCE')).toBe(true);
    expect(codes.has('IDENTITY_DUPLICATE_UNVERIFIED')).toBe(true);
    expect(codes.has('PHONE_MULTI_PERSON')).toBe(true);

    // 同号异名带出姓名与候选主档
    const samePhone = res.list.find(
      (x: any) => x.reasonCode === 'SAME_PHONE_DIFF_NAME'
    );
    expect(samePhone.phoneMasked).toBe('138****8000');
    expect(samePhone.detail).toContain('张三');
    expect(samePhone.detail).toContain('张三丰');
    expect(samePhone.candidatePersonIds).toEqual(
      expect.arrayContaining([1, 2])
    );

    // 占位 unionid 2 行（admin-20 / demo-1）
    const placeholders = res.list.filter(
      (x: any) => x.reasonCode === 'PLACEHOLDER_UNIONID'
    );
    expect(placeholders).toHaveLength(2);
    expect(placeholders.map((x: any) => x.sourceId)).toEqual(
      expect.arrayContaining([20, 21])
    );

    // 分组统计
    const reasonMap = new Map(
      res.reasons.map((r: any) => [r.reasonCode, r] as const)
    );
    expect(reasonMap.get('PLACEHOLDER_UNIONID')?.count).toBe(2);
    expect(res.counts.byReason.PLACEHOLDER_UNIONID).toBe(2);

    // 按原因筛选
    const filtered = await svc.conflictList({
      reason: 'PLACEHOLDER_UNIONID',
      page: 1,
      size: 100,
    });
    expect(filtered.list).toHaveLength(2);
    expect(filtered.pagination.total).toBe(2);
    expect(filtered.list.every((x: any) => x.reasonCode === 'PLACEHOLDER_UNIONID')).toBe(
      true
    );

    // 带出候选主档摘要
    const unbound = res.list.find(
      (x: any) =>
        x.reasonCode === 'UNBOUND_SOURCE' &&
        x.sourceTable === 'base_sys_user' &&
        x.sourceId === 13
    );
    expect(unbound).toBeTruthy();
    const item14 = res.list.find(
      (x: any) => x.sourceTable === 'base_sys_user' && x.sourceId === 14
    );
    expect(item14).toBeTruthy();
    // base14 手机号 138 已存在主档 → 候选带出
    expect(item14.candidatePersonIds).toEqual(expect.arrayContaining([1, 2]));
    expect(item14.persons.map((p: any) => p.personId)).toEqual(
      expect.arrayContaining([1, 2])
    );
  });

  it('命中 dealer_dealer.phone 仅作为 DEALER_PHONE_HINT 提示，不影响 shared 与认领', async () => {
    const { svc, repos } = buildAdminService({
      dealers: [{ id: 900, phone: '13800138000' }],
    });
    const res = await svc.conflictList({ page: 1, size: 200 });
    const hint = res.list.find(
      (x: any) => x.reasonCode === 'DEALER_PHONE_HINT'
    );
    expect(hint).toBeTruthy();
    expect(hint.severity).toBe('low');
    expect(hint.phoneMasked).toBe('138****8000');
    expect(hint.detail).toContain('仅作提示');
    expect(hint.detail).toContain('不影响企微自动认领');
    expect(hint.detail).not.toContain('公用号');
    expect(hint.actionTypes).not.toEqual(
      expect.arrayContaining(['markShared'])
    );
    expect(res.list.filter((x: any) => x.reasonCode === 'DEALER_PHONE_HINT')).toHaveLength(1);
    // 主档标记不受 dealer 命中影响
    expect((await repos.person.findOneBy({ id: 1 })).phoneKind).toBe('personal');
  });
});

describe('BasePersonAdminService 合并主档', () => {
  it('身份键被第三方主档占用时拒绝合并并列出冲突，不改数据、不写审计', async () => {
    const { svc, repos } = buildAdminService();
    // 源 person2(phone 138) → 目标 person3(phone 139)，但 phone 138 仍被 person1 占用
    const res: any = await svc.mergePersons({
      sourcePersonId: 2,
      targetPersonId: 3,
    });
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('IDENTITY_CONFLICT');
    expect(res.conflicts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          reason: 'BOUND_TO_OTHER_PERSON',
          identityType: 'phone',
          personIds: [1],
        }),
      ])
    );
    const source = await repos.person.findOneBy({ id: 2 });
    expect(source.status).toBe(1);
    expect(source.mergedIntoId).toBeNull();
    const identity2 = await repos.identity.findOneBy({ id: 2 });
    expect(identity2.personId).toBe(2);
    expect(await repos.opLog.find({})).toHaveLength(0);
  }, 15000);

  it('合并成功：迁移 identity 与四张源表 personId、标记源主档已合并、写审计，重复调用幂等', async () => {
    const { svc, repos } = buildAdminService();
    const res: any = await svc.mergePersons({
      sourcePersonId: 2,
      targetPersonId: 1,
      remark: '同号同人合并',
    });
    expect(res.ok).toBe(true);
    expect(res.sourcePersonId).toBe(2);
    expect(res.targetPersonId).toBe(1);
    expect(res.movedIdentities).toBe(1);
    expect(res.movedRows.staff_staff).toBe(1);

    const source = await repos.person.findOneBy({ id: 2 });
    expect(source.status).toBe(2);
    expect(source.mergedIntoId).toBe(1);
    const identity2 = await repos.identity.findOneBy({ id: 2 });
    expect(identity2.personId).toBe(1);
    const staff20 = await repos.staff.findOneBy({ id: 20 });
    expect(staff20.personId).toBe(1);

    const logs = await repos.opLog.find({});
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      action: 'mergePersons',
      targetType: 'person',
      personId: 1,
      operatorId: 1,
      operatorName: '超级管理员',
      remark: '同号同人合并',
    });
    const before = JSON.parse(logs[0].beforeJson);
    const after = JSON.parse(logs[0].afterJson);
    expect(before.sourcePerson.id).toBe(2);
    expect(after.mergedIntoId).toBe(1);
    expect(after.movedRows.staff_staff).toBe(1);

    // 幂等：再次合并同一对主档
    const again: any = await svc.mergePersons({
      sourcePersonId: 2,
      targetPersonId: 1,
    });
    expect(again.ok).toBe(true);
    expect(again.idempotent).toBe(true);
    expect(await repos.opLog.find({})).toHaveLength(1);
  }, 15000);

  it('目标主档已合并 / 合并到自身 / 不存在时拒绝', async () => {
    const { svc } = buildAdminService();
    await expect(
      svc.mergePersons({ sourcePersonId: 1, targetPersonId: 5 })
    ).rejects.toThrow('目标人员主档已合并');
    await expect(
      svc.mergePersons({ sourcePersonId: 1, targetPersonId: 1 })
    ).rejects.toThrow('不能将人员主档合并到自身');
    await expect(
      svc.mergePersons({ sourcePersonId: 1, targetPersonId: 999 })
    ).rejects.toThrow('目标人员主档不存在');
  }, 15000);
});

describe('BasePersonAdminService 身份标识操作', () => {
  it('unbindIdentity：删除标识并写审计；已删除时幂等返回', async () => {
    const { svc, repos } = buildAdminService();
    const res: any = await svc.unbindIdentity({
      identityId: 5,
      remark: '解绑企微',
    });
    expect(res.ok).toBe(true);
    expect(res.deleted).toBe(1);
    expect(await repos.identity.findOneBy({ id: 5 })).toBeNull();
    const logs = await repos.opLog.find({});
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      action: 'unbindIdentity',
      targetType: 'identity',
      personId: 1,
      remark: '解绑企微',
    });
    const again: any = await svc.unbindIdentity({ identityId: 5 });
    expect(again.ok).toBe(true);
    expect(again.alreadyGone).toBe(true);
    expect(await repos.opLog.find({})).toHaveLength(1);
  });

  it('unbindIdentity：按 personId + 类型 + 值删除（phone 规范化）', async () => {
    const { svc, repos } = buildAdminService();
    const res: any = await svc.unbindIdentity({
      personId: 3,
      identityType: 'phone',
      identityValue: '139-0013-9000',
    });
    expect(res.ok).toBe(true);
    expect(res.deleted).toBe(1);
    expect(await repos.identity.findOneBy({ id: 3 })).toBeNull();
  });

  it('bindIdentityManual：全库唯一冲突拒绝，成功写入并记录审计，重复调用幂等', async () => {
    const { svc, repos } = buildAdminService();
    // 冲突：13800138000 已被 person1/person2 占用
    const conflict: any = await svc.bindIdentityManual({
      personId: 3,
      identityType: 'phone',
      identityValue: '13800138000',
    });
    expect(conflict.ok).toBe(false);
    expect(conflict.reason).toBe('CONFLICT');
    expect(conflict.conflictPersonIds).toEqual(expect.arrayContaining([1, 2]));

    // 成功绑定新手机号到 person3（manual 来源，sourceId 默认 0）
    const ok: any = await svc.bindIdentityManual({
      personId: 3,
      identityType: 'phone',
      identityValue: '+86 135 0013 5000',
      remark: '手工补充',
    });
    expect(ok.ok).toBe(true);
    expect(ok.identity).toMatchObject({
      personId: 3,
      identityType: 'phone',
      identityValue: '13500135000',
      sourceTable: 'manual',
      sourceId: 0,
      verified: 1,
    });

    // 同一标识再绑到 person1 → 冲突
    const conflict2: any = await svc.bindIdentityManual({
      personId: 1,
      identityType: 'phone',
      identityValue: '13500135000',
    });
    expect(conflict2.ok).toBe(false);
    expect(conflict2.conflictPersonIds).toEqual([3]);

    // 同 person 同值重复提交（manual#0）→ 幂等
    const again: any = await svc.bindIdentityManual({
      personId: 3,
      identityType: 'phone',
      identityValue: '13500135000',
    });
    expect(again.ok).toBe(true);
    expect(again.idempotent).toBe(true);

    const logs = await repos.opLog.find({ action: 'bindIdentity' });
    expect(logs.length).toBeGreaterThanOrEqual(1);
    expect(logs[0]).toMatchObject({
      action: 'bindIdentity',
      targetType: 'identity',
      personId: 3,
      sourceTable: 'manual',
    });
  });

  it('bindIdentityManual：非法值与已合并主档校验', async () => {
    const { svc } = buildAdminService();
    await expect(
      svc.bindIdentityManual({
        personId: 3,
        identityType: 'phone',
        identityValue: '12345',
      })
    ).rejects.toThrow('身份标识类型或取值不合法');
    await expect(
      svc.bindIdentityManual({
        personId: 5,
        identityType: 'wecom_userid',
        identityValue: 'wx_new',
      })
    ).rejects.toThrow('已合并的人员主档不能绑定标识');
  });

  it('setPhoneShared：标记公用号同步 phoneKind/isShared，恢复个人号，写审计', async () => {
    const { svc, repos } = buildAdminService();
    const mark: any = await svc.setPhoneShared({
      personId: 3,
      shared: true,
      remark: '门店共用号',
    });
    expect(mark.ok).toBe(true);
    expect(mark.shared).toBe(true);
    expect(mark.phoneKind).toBe('shared');
    expect(mark.changed).toBe(true);
    const p3 = await repos.person.findOneBy({ id: 3 });
    expect(p3.phoneKind).toBe('shared');
    const id3 = await repos.identity.findOneBy({ id: 3 });
    expect(id3.isShared).toBe(1);

    const restore: any = await svc.setPhoneShared({
      personId: 3,
      shared: false,
    });
    expect(restore.ok).toBe(true);
    expect(restore.phoneKind).toBe('personal');
    expect((await repos.person.findOneBy({ id: 3 })).phoneKind).toBe('personal');
    expect((await repos.identity.findOneBy({ id: 3 })).isShared).toBe(0);

    // 幂等：已是个人号再恢复 → changed=false
    const again: any = await svc.setPhoneShared({
      personId: 3,
      shared: false,
    });
    expect(again.ok).toBe(true);
    expect(again.changed).toBe(false);

    const logs = await repos.opLog.find({ action: 'setPhoneShared' });
    expect(logs).toHaveLength(3);
    const before = JSON.parse(logs[0].beforeJson);
    expect(before.phoneKind).toBe('personal');

    // 无手机号主档报错
    await repos.person.save({ id: 90, name: '无号', phone: null, phoneKind: 'unknown', status: 1 });
    await expect(
      svc.setPhoneShared({ personId: 90, shared: true })
    ).rejects.toThrow('没有可用手机号');
  });

  it('setPhoneShared：同手机号多主档一并标记/恢复', async () => {
    const { svc, repos } = buildAdminService();
    await svc.setPhoneShared({ personId: 1, shared: true });
    expect((await repos.person.findOneBy({ id: 1 })).phoneKind).toBe('shared');
    expect((await repos.person.findOneBy({ id: 2 })).phoneKind).toBe('shared');
    expect((await repos.identity.findOneBy({ id: 1 })).isShared).toBe(1);
    expect((await repos.identity.findOneBy({ id: 2 })).isShared).toBe(1);
  });
});

describe('BasePersonAdminService 改挂源表行', () => {
  it('改挂到指定 person：更新源表行 personId、补写缺失身份键并写审计', async () => {
    const { svc, repos } = buildAdminService();
    const res: any = await svc.moveSourceRow({
      sourceTable: 'base_sys_user',
      sourceId: 13,
      personId: 3,
      remark: '改挂李四',
    });
    expect(res.ok).toBe(true);
    expect(res.fromPersonId).toBeNull();
    expect(res.toPersonId).toBe(3);
    expect(res.createdPerson).toBe(false);
    expect((await repos.admin.findOneBy({ id: 13 })).personId).toBe(3);
    const created = res.createdIdentityIds;
    expect(created.length).toBe(1);
    const identity = await repos.identity.findOneBy({ id: created[0] });
    expect(identity).toMatchObject({
      personId: 3,
      identityType: 'phone',
      identityValue: '13500135000',
      sourceTable: 'base_sys_user',
      sourceId: 13,
    });

    const logs = await repos.opLog.find({ action: 'moveSourceRow' });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      action: 'moveSourceRow',
      targetType: 'source_row',
      personId: 3,
      sourceTable: 'base_sys_user',
      sourceId: 13,
    });

    // 幂等：已挂在目标主档
    const again: any = await svc.moveSourceRow({
      sourceTable: 'base_sys_user',
      sourceId: 13,
      personId: 3,
    });
    expect(again.ok).toBe(true);
    expect(again.idempotent).toBe(true);
    expect(again.changed).toBe(false);
    expect(await repos.opLog.find({ action: 'moveSourceRow' })).toHaveLength(1);
  }, 15000);

  it('改挂并新建 person：创建主档、更新源表行并写审计', async () => {
    const { svc, repos } = buildAdminService();
    const res: any = await svc.moveSourceRow({
      sourceTable: 'staff_staff',
      sourceId: 21,
      createNew: { name: '黑户新主档' },
      remark: '人工建档',
    });
    expect(res.ok).toBe(true);
    expect(res.createdPerson).toBe(true);
    expect(res.toPersonId).toBeGreaterThan(5);
    const person = await repos.person.findOneBy({ id: res.toPersonId });
    expect(person).toMatchObject({
      name: '黑户新主档',
      phoneKind: 'unknown',
      status: 1,
    });
    expect((await repos.staff.findOneBy({ id: 21 })).personId).toBe(
      res.toPersonId
    );
    expect(await repos.opLog.find({ action: 'moveSourceRow' })).toHaveLength(1);
  }, 15000);

  it('改挂并新建 person：手机号命中 dealer_dealer.phone 仍建 personal 主档', async () => {
    const { svc, repos } = buildAdminService({
      dealers: [{ id: 900, phone: '13100131000' }],
    });
    const res: any = await svc.moveSourceRow({
      sourceTable: 'staff_staff',
      sourceId: 21,
      createNew: { name: '经销商号', phone: '13100131000' },
    });
    expect(res.ok).toBe(true);
    expect(res.createdPerson).toBe(true);
    const person = await repos.person.findOneBy({ id: res.toPersonId });
    expect(person).toMatchObject({
      name: '经销商号',
      phone: '13100131000',
      phoneKind: 'personal',
    });
    for (const it of await repos.identity.find({
      where: { personId: res.toPersonId },
    })) {
      if (it.identityType === 'phone') expect(Number(it.isShared)).toBe(0);
    }
  }, 15000);

  it('身份键被第三方主档占用时拒绝改挂', async () => {
    const { svc, repos } = buildAdminService();
    // staff20（phone 138，当前 person2）改挂到 person3，但 phone 138 仍被 person1 占用
    const res: any = await svc.moveSourceRow({
      sourceTable: 'staff_staff',
      sourceId: 20,
      personId: 3,
    });
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('IDENTITY_CONFLICT');
    expect(res.conflicts[0]).toMatchObject({
      reason: 'BOUND_TO_OTHER_PERSON',
      identityType: 'phone',
      personIds: [1],
    });
    expect((await repos.staff.findOneBy({ id: 20 })).personId).toBe(2);
    expect(await repos.opLog.find({})).toHaveLength(0);
  }, 15000);

  it('不支持的来源表 / 不存在的源表行 / 未指定目标均校验', async () => {
    const { svc } = buildAdminService();
    await expect(
      svc.moveSourceRow({ sourceTable: 'evil_table', sourceId: 1, personId: 1 })
    ).rejects.toThrow('不支持的来源表');
    await expect(
      svc.moveSourceRow({
        sourceTable: 'base_sys_user',
        sourceId: 9999,
        personId: 1,
      })
    ).rejects.toThrow('来源表行不存在');
    await expect(
      svc.moveSourceRow({ sourceTable: 'base_sys_user', sourceId: 13 })
    ).rejects.toThrow('请指定目标人员主档');
  }, 15000);
});

describe('BasePersonAdminService 人员状态变更与审计', () => {
  it('changeStatus(0)：联动停用后台账号/员工端并派发 staff.deactivated，写审计', async () => {
    const { svc, repos, emits } = buildAdminService();
    const res: any = await svc.changeStatus({
      personId: 3,
      status: 0,
      remark: '离职',
    });
    expect(res.ok).toBe(true);
    expect(res.changed).toBe(true);
    expect(res.status).toBe(0);
    expect(res.result.adminIds).toEqual([11]);
    expect(res.result.staffIds).toEqual(expect.arrayContaining([23]));
    expect(res.result.emittedStaffIds).toEqual(expect.arrayContaining([23]));
    expect(emits.length).toBeGreaterThanOrEqual(1);
    expect(emits[0].type).toBe('staff.deactivated');

    expect((await repos.person.findOneBy({ id: 3 })).status).toBe(0);
    expect((await repos.admin.findOneBy({ id: 11 })).status).toBe(0);
    expect((await repos.staff.findOneBy({ id: 23 })).status).toBe(0);

    const logs = await repos.opLog.find({ action: 'changeStatus' });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      action: 'changeStatus',
      targetType: 'person',
      personId: 3,
      operatorName: '超级管理员',
      remark: '离职',
    });
    expect(JSON.parse(logs[0].beforeJson)).toEqual({ status: 1 });
    expect(JSON.parse(logs[0].afterJson)).toMatchObject({
      status: 0,
      changed: true,
      adminIds: [11],
    });
  }, 15000);

  it('changeStatus：同状态幂等不重复派发事件；启用只恢复主档状态；非法状态/已合并拒绝', async () => {
    const { svc, repos, emits } = buildAdminService();
    await svc.changeStatus({ personId: 3, status: 0 });
    const emittedBefore = emits.length;
    const again: any = await svc.changeStatus({ personId: 3, status: 0 });
    expect(again.ok).toBe(true);
    expect(again.changed).toBe(false);
    expect(emits.length).toBe(emittedBefore);

    // 启用：只恢复 person.status=1，不自动恢复已停用的后台/员工端账号
    const enable: any = await svc.changeStatus({ personId: 3, status: 1 });
    expect(enable.ok).toBe(true);
    expect(enable.changed).toBe(true);
    expect(enable.note).toContain('启用');
    expect((await repos.person.findOneBy({ id: 3 })).status).toBe(1);
    expect((await repos.admin.findOneBy({ id: 11 })).status).toBe(0);
    expect((await repos.staff.findOneBy({ id: 23 })).status).toBe(0);

    await expect(
      svc.changeStatus({ personId: 3, status: 2 })
    ).rejects.toThrow('人员状态不合法');
    await expect(
      svc.changeStatus({ personId: 5, status: 0 })
    ).rejects.toThrow('已合并的人员主档不能变更状态');
    await expect(
      svc.changeStatus({ personId: 999, status: 0 })
    ).rejects.toThrow('人员主档不存在');
  }, 15000);

  it('opLogs：按 personId / action 筛选并解析前后摘要', async () => {
    const { svc } = buildAdminService();
    await svc.setPhoneShared({ personId: 3, shared: true });
    await svc.changeStatus({ personId: 3, status: 0 });
    await svc.unbindIdentity({ identityId: 5 });

    const all: any = await svc.opLogs({ page: 1, size: 20 });
    expect(all.pagination.total).toBe(3);
    expect(all.list[0].action).toBe('unbindIdentity');
    expect(all.list[0].before).toBeTruthy();

    const byPerson: any = await svc.opLogs({ personId: 3, page: 1, size: 20 });
    expect(byPerson.pagination.total).toBe(2);
    expect(byPerson.list.map((l: any) => l.action)).toEqual([
      'changeStatus',
      'setPhoneShared',
    ]);
    const byAction: any = await svc.opLogs({
      action: 'setPhoneShared',
      page: 1,
      size: 20,
    });
    expect(byAction.pagination.total).toBe(1);
  }, 15000);
});
