import 'reflect-metadata';
import { getClassMetadata, WEB_ROUTER_KEY } from '@midwayjs/core';
import {
  EXAMPLE_BIND_WECOM_IDENTITY_REQUEST,
  EXAMPLE_BIND_WECOM_IDENTITY_RESPONSE,
  STAFF_BIND_WECOM_SCOPE,
  STAFF_ENDPOINTS,
  StaffBindWecomIdentityRequestSchema,
  StaffBindWecomIdentityResponseSchema,
  WECOM_BIND_REASONS,
} from '../src/modules/mall/open_mall_contract';
import {
  OPEN_SCOPES,
  OPEN_SCOPE_OPTIONS,
  openError,
} from '../src/modules/mall/open_error';
import { MallOpenStaffService } from '../src/modules/mall/service/open/staff';
import { OpenMallStaffController } from '../src/modules/mall/controller/open/staff';
import { OpenSignMiddleware } from '../src/modules/mall/middleware/open';
import { BasePersonService } from '../src/modules/base/service/person';
import { StaffLoginService } from '../src/modules/staff/service/login';
import { createFakeRepo } from './person_test_helpers';

/**
 * 员工企微身份绑定写回（POST /open/mall/staff/bind_wecom_identity）单测：
 * 1. 契约/scope 注册与入参出参 schema；
 * 2. 匹配逻辑：wecom 已绑定幂等命中、专家/美导线索、手机号唯一命中、
 *    线索失效回落、线索与手机号冲突、wecom 已绑他人、shared/multi/no match、
 *    STAFF_DISABLED、占位 staff 行创建与身份键写入幂等；
 * 3. 请求校验失败 INVALID_INPUT；
 * 4. 审计日志脱敏（不含明文 userid/手机号）与结果/匹配方式；
 * 5. 控制器 scope 校验与签名中间件鉴权拒绝。
 */

const CRED = {
  appId: 'mall_bind_test',
  brandIds: ['*'],
  scopes: [STAFF_BIND_WECOM_SCOPE],
  credentialId: 9,
} as any;

const BASE_PERSONS = [
  { id: 20, name: '张三', phone: '13800138000', phoneKind: 'personal', status: 1 },
  { id: 21, name: '李四', phone: '13800138001', phoneKind: 'personal', status: 1 },
  { id: 22, name: '王小丽', phone: null, phoneKind: 'unknown', status: 1 },
  { id: 23, name: '张美导', phone: null, phoneKind: 'unknown', status: 1 },
];

const BASE_IDENTITIES = [
  {
    id: 1,
    personId: 20,
    identityType: 'phone',
    identityValue: '13800138000',
    sourceTable: 'base_sys_user',
    sourceId: 20,
    isPrimary: 1,
    isShared: 0,
    verified: 1,
  },
  {
    id: 2,
    personId: 21,
    identityType: 'phone',
    identityValue: '13800138001',
    sourceTable: 'base_sys_user',
    sourceId: 21,
    isPrimary: 1,
    isShared: 0,
    verified: 1,
  },
];

function buildHarness(
  opts: {
    persons?: any[];
    identities?: any[];
    staffs?: any[];
    admins?: any[];
    experts?: any[];
    guides?: any[];
    provision?: any;
  } = {}
) {
  const warns: string[] = [];
  const infos: string[] = [];
  const logger = {
    warn: (msg: string) => warns.push(String(msg)),
    info: (msg: string) => infos.push(String(msg)),
    error: () => undefined,
  };
  const personRepo = createFakeRepo(opts.persons ?? BASE_PERSONS);
  const identityRepo = createFakeRepo(opts.identities ?? BASE_IDENTITIES);
  const adminRepo = createFakeRepo(opts.admins ?? []);
  const staffRepo = createFakeRepo(opts.staffs ?? []);
  const expertRepo = createFakeRepo(opts.experts ?? []);
  const guideRepo = createFakeRepo(opts.guides ?? []);

  const personService = new BasePersonService();
  (personService as any).personEntity = personRepo;
  (personService as any).identityEntity = identityRepo;
  (personService as any).baseSysUserEntity = adminRepo;
  (personService as any).staffStaffEntity = staffRepo;
  (personService as any).dealerDealerEntity = createFakeRepo();
  (personService as any).mallOutboxService = { emit: async () => undefined };
  (personService as any).midwayCache = { del: async () => undefined };
  (personService as any).logger = logger;

  const provisionCalls: string[] = [];
  const login = new StaffLoginService();
  (login as any).logger = logger;
  (login as any).staffStaffEntity = staffRepo;
  (login as any).baseSysUserEntity = adminRepo;
  (login as any).personEntity = personRepo;
  (login as any).userExpertEntity = expertRepo;
  (login as any).userGuideEntity = guideRepo;
  (login as any).basePersonService = personService;
  (login as any).staffProvisionService = {
    provisionByPhone: async (phone: string) => {
      provisionCalls.push(phone);
      return opts.provision ?? null;
    },
  };
  (login as any).staffQywxService = {
    saveStaffQywxUserId: async (staffUserId: number, userId: string) => {
      const staff = await staffRepo.findOneBy({ id: staffUserId });
      if (staff && staff.personId) {
        await personService.bindIdentity({
          personId: Number(staff.personId),
          identityType: 'wecom_userid',
          identityValue: userId,
          sourceTable: 'staff_staff',
          sourceId: staffUserId,
          verified: 1,
        });
      }
      await staffRepo.update({ id: staffUserId }, { qywxUserId: userId });
    },
  };

  const audits: any[] = [];
  const open = new MallOpenStaffService();
  (open as any).staffLoginService = login;
  (open as any).logger = logger;
  (open as any).openMallQueryLogEntity = {
    insert: async (row: any) => {
      audits.push(row);
    },
  };

  return {
    open,
    login,
    personService,
    personRepo,
    identityRepo,
    adminRepo,
    staffRepo,
    expertRepo,
    guideRepo,
    provisionCalls,
    audits,
    warns,
    infos,
    logger,
  };
}

describe('契约与作用域注册', () => {
  it('端点/作用域常量与 OPEN_SCOPES 派生标签', () => {
    expect(STAFF_ENDPOINTS.bind_wecom_identity).toBe(
      '/open/mall/staff/bind_wecom_identity'
    );
    expect(STAFF_BIND_WECOM_SCOPE).toBe('write:person_bind');
    expect([...OPEN_SCOPES]).toContain('write:person_bind');
    const opt = OPEN_SCOPE_OPTIONS.find(o => o.value === 'write:person_bind');
    expect(opt).toMatchObject({
      value: 'write:person_bind',
      label: '企微身份绑定写回',
      group: 'write',
      groupLabel: '写入',
    });
    expect([...WECOM_BIND_REASONS]).toEqual([
      'INVALID_INPUT',
      'NO_PERSON_MATCH',
      'MULTIPLE_PERSON',
      'SHARED_PHONE',
      'WECOM_BOUND_OTHER',
      'STAFF_DISABLED',
      'CONFLICT',
    ]);
  });

  it('请求 schema：必填与非空/规范化手机号/正整数线索严格校验', () => {
    expect(
      StaffBindWecomIdentityRequestSchema.parse({
        wecomUserId: ' zhangsan ',
        mobile: '13800138000',
        matchedExpertId: 301,
      })
    ).toEqual({
      wecomUserId: 'zhangsan',
      mobile: '13800138000',
      matchedExpertId: 301,
    });
    expect(
      StaffBindWecomIdentityRequestSchema.parse(EXAMPLE_BIND_WECOM_IDENTITY_REQUEST)
    ).toEqual(EXAMPLE_BIND_WECOM_IDENTITY_REQUEST);

    const bad = [
      {},
      { wecomUserId: '', mobile: '13800138000' },
      { wecomUserId: '   ', mobile: '13800138000' },
      { wecomUserId: 'zhangsan' },
      { wecomUserId: 'zhangsan', mobile: '12345' },
      { wecomUserId: 'zhangsan', mobile: '+86 138-0013-8000' },
      { wecomUserId: 'zhangsan', mobile: '23800138000' },
      { wecomUserId: 'zhangsan', mobile: '13800138000', matchedExpertId: 0 },
      { wecomUserId: 'zhangsan', mobile: '13800138000', matchedExpertId: -1 },
      { wecomUserId: 'zhangsan', mobile: '13800138000', matchedExpertId: '301' },
      { wecomUserId: 'zhangsan', mobile: '13800138000', matchedGuideId: 1.5 },
    ];
    for (const input of bad) {
      expect(() => StaffBindWecomIdentityRequestSchema.parse(input)).toThrow();
    }
  });

  it('响应 schema：成功/失败示例恒过校验，未知 reason/matchedBy 拒绝', () => {
    expect(
      StaffBindWecomIdentityResponseSchema.safeParse(
        EXAMPLE_BIND_WECOM_IDENTITY_RESPONSE
      ).success
    ).toBe(true);
    expect(
      StaffBindWecomIdentityResponseSchema.safeParse({
        ok: false,
        reason: 'SHARED_PHONE',
      }).success
    ).toBe(true);
    expect(
      StaffBindWecomIdentityResponseSchema.safeParse({
        ok: false,
        reason: 'UNKNOWN',
      }).success
    ).toBe(false);
    expect(
      StaffBindWecomIdentityResponseSchema.safeParse({
        ok: true,
        personId: 20,
        staffId: 9,
        matchedBy: 'other',
      }).success
    ).toBe(false);
  });
});

describe('bind_wecom_identity 匹配与写回', () => {
  it('手机号唯一命中（matchedBy=phone）：绑定 staff、写 phone/wecom 身份键，重复调用幂等', async () => {
    const h = buildHarness({
      staffs: [
        { id: 9, personId: 20, adminId: null, status: 1, isDeleted: 0, phone: '' },
      ],
    });
    const body = { wecomUserId: 'wx_openid_98765', mobile: '13800138000' };
    const res = await h.open.bindWecomIdentity(body, CRED);
    expect(res).toEqual({
      ok: true,
      personId: 20,
      staffId: 9,
      matchedBy: 'phone',
    });
    const staff = h.staffRepo._rows.find((r: any) => r.id === 9);
    expect(staff.qywxUserId).toBe('wx_openid_98765');
    expect(staff.personId).toBe(20);
    const wecomRows = h.identityRepo._rows.filter(
      (r: any) =>
        r.identityType === 'wecom_userid' && r.identityValue === 'wx_openid_98765'
    );
    expect(wecomRows).toHaveLength(1);
    expect(wecomRows[0]).toMatchObject({
      personId: 20,
      sourceTable: 'staff_staff',
      sourceId: 9,
      verified: 1,
    });

    // 重复调用：wecom 已绑定 → 幂等返回同一 person/staff，不重复建身份键/员工行
    const identitiesBefore = h.identityRepo._rows.length;
    const staffCountBefore = h.staffRepo._rows.length;
    const again = await h.open.bindWecomIdentity(body, CRED);
    expect(again).toEqual({
      ok: true,
      personId: 20,
      staffId: 9,
      matchedBy: 'wecom',
    });
    expect(h.identityRepo._rows.length).toBe(identitiesBefore);
    expect(h.staffRepo._rows.length).toBe(staffCountBefore);
  });

  it('专家线索匹配（matchedBy=expert）：手机号无命中时按 user_expert.personId 绑定并建占位 staff', async () => {
    const h = buildHarness({
      experts: [{ id: 301, name: '王小丽', personId: 22, isDeleted: 0 }],
    });
    const res = await h.open.bindWecomIdentity(
      {
        wecomUserId: 'wx_expert_001',
        mobile: '13911112222',
        matchedExpertId: 301,
      },
      CRED
    );
    expect(res).toEqual({
      ok: true,
      personId: 22,
      staffId: 1,
      matchedBy: 'expert',
    });
    const created = h.staffRepo._rows.find((r: any) => r.id === 1);
    expect(created).toMatchObject({
      unionid: 'qywx-wx_expert_001',
      phone: '13911112222',
      personId: 22,
      qywxUserId: 'wx_expert_001',
      status: 1,
      isDeleted: 0,
    });
    expect(
      h.identityRepo._rows.some(
        (r: any) =>
          r.personId === 22 &&
          r.identityType === 'phone' &&
          r.identityValue === '13911112222' &&
          r.verified === 1
      )
    ).toBe(true);
    expect(
      h.identityRepo._rows.some(
        (r: any) =>
          r.personId === 22 &&
          r.identityType === 'wecom_userid' &&
          r.identityValue === 'wx_expert_001'
      )
    ).toBe(true);
    // 重复调用幂等（命中 wecom 绑定）
    const again = await h.open.bindWecomIdentity(
      {
        wecomUserId: 'wx_expert_001',
        mobile: '13911112222',
        matchedExpertId: 301,
      },
      CRED
    );
    expect(again).toEqual({
      ok: true,
      personId: 22,
      staffId: 1,
      matchedBy: 'wecom',
    });
    expect(h.staffRepo._rows).toHaveLength(1);
  });

  it('美导线索匹配（matchedBy=guide）：user_guide.personId → 绑定', async () => {
    const h = buildHarness({
      guides: [{ id: 11, name: '张美导', personId: 23, isDeleted: 0 }],
    });
    const res = await h.open.bindWecomIdentity(
      {
        wecomUserId: 'wx_guide_001',
        mobile: '13922223333',
        matchedGuideId: 11,
      },
      CRED
    );
    expect(res.ok).toBe(true);
    expect(res.matchedBy).toBe('guide');
    expect(res.personId).toBe(23);
    expect(res.staffId).toBe(1);
  });

  it('线索找不到档案/未挂 personId → 记 warn 回落手机号规则', async () => {
    const h = buildHarness({
      staffs: [
        { id: 9, personId: 20, adminId: null, status: 1, isDeleted: 0, phone: '' },
      ],
      experts: [
        { id: 301, name: '无主档专家', personId: null, isDeleted: 0 },
        { id: 302, name: '已删专家', personId: 22, isDeleted: 1 },
      ],
      guides: [],
    });
    for (const matchedExpertId of [301, 302, 999]) {
      const res = await h.open.bindWecomIdentity(
        {
          wecomUserId: `wx_fallback_${matchedExpertId}`,
          mobile: '13800138000',
          matchedExpertId,
        },
        CRED
      );
      expect(res).toEqual({
        ok: true,
        personId: 20,
        staffId: 9,
        matchedBy: 'phone',
      });
    }
    expect(h.warns.some(w => w.includes('user_expert#301 未挂人员主档'))).toBe(
      true
    );
    expect(h.warns.some(w => w.includes('user_expert#302 不存在或已删除'))).toBe(
      true
    );
    expect(h.warns.some(w => w.includes('user_expert#999 不存在或已删除'))).toBe(
      true
    );
  });

  it('线索指向 person 与手机号唯一命中 person 冲突 → CONFLICT，不写绑定', async () => {
    const h = buildHarness({
      experts: [{ id: 301, personId: 22, isDeleted: 0 }],
    });
    const res = await h.open.bindWecomIdentity(
      {
        wecomUserId: 'wx_conflict_001',
        mobile: '13800138000',
        matchedExpertId: 301,
      },
      CRED
    );
    expect(res).toEqual({ ok: false, reason: 'CONFLICT' });
    expect(
      h.identityRepo._rows.some((r: any) => r.identityType === 'wecom_userid')
    ).toBe(false);
    expect(h.staffRepo._rows).toHaveLength(0);
  });

  it('专家/美导两条线索指向不同 person → CONFLICT', async () => {
    const h = buildHarness({
      experts: [{ id: 301, personId: 22, isDeleted: 0 }],
      guides: [{ id: 11, personId: 23, isDeleted: 0 }],
    });
    const res = await h.open.bindWecomIdentity(
      {
        wecomUserId: 'wx_conflict_002',
        mobile: '13933334444',
        matchedExpertId: 301,
        matchedGuideId: 11,
      },
      CRED
    );
    expect(res).toEqual({ ok: false, reason: 'CONFLICT' });
  });

  it('wecom_userid 已绑定他人：手机号/线索指向不同 person → WECOM_BOUND_OTHER', async () => {
    const boundIdentity = {
      id: 100,
      personId: 21,
      identityType: 'wecom_userid',
      identityValue: 'wx_bound_other',
      sourceTable: 'staff_staff',
      sourceId: 21,
      verified: 1,
    };
    // 手机号命中 person 20，与已绑 person 21 冲突
    {
      const h = buildHarness({ identities: [...BASE_IDENTITIES, boundIdentity] });
      const res = await h.open.bindWecomIdentity(
        { wecomUserId: 'wx_bound_other', mobile: '13800138000' },
        CRED
      );
      expect(res).toEqual({ ok: false, reason: 'WECOM_BOUND_OTHER' });
      expect(h.staffRepo._rows).toHaveLength(0);
    }
    // 专家线索指向 person 22，与已绑 person 21 冲突
    {
      const h = buildHarness({
        identities: [...BASE_IDENTITIES, boundIdentity],
        experts: [{ id: 301, personId: 22, isDeleted: 0 }],
      });
      const res = await h.open.bindWecomIdentity(
        {
          wecomUserId: 'wx_bound_other',
          mobile: '13955556666',
          matchedExpertId: 301,
        },
        CRED
      );
      expect(res).toEqual({ ok: false, reason: 'WECOM_BOUND_OTHER' });
    }
    // 已绑定且手机号无其他命中：幂等成功返回该 person（matchedBy=wecom）
    {
      const h = buildHarness({
        identities: [...BASE_IDENTITIES, boundIdentity],
        staffs: [
          { id: 12, personId: 21, adminId: null, status: 1, isDeleted: 0 },
        ],
      });
      const res = await h.open.bindWecomIdentity(
        { wecomUserId: 'wx_bound_other', mobile: '13955556666' },
        CRED
      );
      expect(res).toEqual({
        ok: true,
        personId: 21,
        staffId: 12,
        matchedBy: 'wecom',
      });
    }
  });

  it('手机号公用号 SHARED_PHONE / 多命中 MULTIPLE_PERSON / 无命中 NO_PERSON_MATCH（不新建 person）', async () => {
    // shared（身份行 isShared=1）
    {
      const h = buildHarness({
        identities: [
          ...BASE_IDENTITIES,
          {
            id: 3,
            personId: 21,
            identityType: 'phone',
            identityValue: '13600136000',
            sourceTable: 'base_sys_user',
            sourceId: 21,
            isShared: 1,
            verified: 1,
          },
        ],
      });
      const res = await h.open.bindWecomIdentity(
        { wecomUserId: 'wx_shared', mobile: '13600136000' },
        CRED
      );
      expect(res).toEqual({ ok: false, reason: 'SHARED_PHONE' });
    }
    // multi（同一手机号两条不同 person 身份行）
    {
      const h = buildHarness({
        persons: [
          ...BASE_PERSONS,
          { id: 24, name: '多一', phone: '13500135000', phoneKind: 'personal', status: 1 },
          { id: 25, name: '多二', phone: '13500135000', phoneKind: 'personal', status: 1 },
        ],
        identities: [
          ...BASE_IDENTITIES,
          {
            id: 4,
            personId: 24,
            identityType: 'phone',
            identityValue: '13500135000',
            sourceTable: 'base_sys_user',
            sourceId: 24,
            isShared: 0,
            verified: 1,
          },
          {
            id: 5,
            personId: 25,
            identityType: 'phone',
            identityValue: '13500135000',
            sourceTable: 'base_sys_user',
            sourceId: 25,
            isShared: 0,
            verified: 1,
          },
        ],
      });
      const res = await h.open.bindWecomIdentity(
        { wecomUserId: 'wx_multi', mobile: '13500135000' },
        CRED
      );
      expect(res).toEqual({ ok: false, reason: 'MULTIPLE_PERSON' });
    }
    // no match：主档里没有对应手机号，不新建 person
    {
      const h = buildHarness();
      const personsBefore = h.personRepo._rows.length;
      const res = await h.open.bindWecomIdentity(
        { wecomUserId: 'wx_nomatch', mobile: '13999998888' },
        CRED
      );
      expect(res).toEqual({ ok: false, reason: 'NO_PERSON_MATCH' });
      expect(h.personRepo._rows.length).toBe(personsBefore);
      expect(h.staffRepo._rows).toHaveLength(0);
    }
  });

  it('命中的员工已禁用 → STAFF_DISABLED，不写 wecom 身份键', async () => {
    const h = buildHarness({
      staffs: [
        { id: 11, personId: 20, adminId: null, status: 0, isDeleted: 0 },
      ],
    });
    const res = await h.open.bindWecomIdentity(
      { wecomUserId: 'wx_disabled', mobile: '13800138000' },
      CRED
    );
    expect(res).toEqual({ ok: false, reason: 'STAFF_DISABLED' });
    expect(
      h.identityRepo._rows.some((r: any) => r.identityType === 'wecom_userid')
    ).toBe(false);
  });

  it('请求体校验失败 → INVALID_INPUT，不调用认领与写库', async () => {
    const h = buildHarness();
    const claimSpy = jest.spyOn(h.login, 'claimWecomIdentity');
    const cases: any[] = [
      undefined,
      null,
      [],
      {},
      { wecomUserId: '', mobile: '13800138000' },
      { wecomUserId: 'wx_x', mobile: '+86 138-0013-8000' },
      { wecomUserId: 'wx_x', mobile: '13800138000', matchedExpertId: 0 },
    ];
    for (const input of cases) {
      const res = await h.open.bindWecomIdentity(input, CRED);
      expect(res).toEqual({ ok: false, reason: 'INVALID_INPUT' });
    }
    expect(claimSpy).not.toHaveBeenCalled();
    expect(
      h.identityRepo._rows.some((r: any) => r.identityType === 'wecom_userid')
    ).toBe(false);
    expect(h.audits.every((a: any) => a.result === 'INVALID_INPUT')).toBe(true);
    expect(h.audits.every((a: any) => a.rowCount === 0)).toBe(true);
  });
});

describe('审计日志脱敏与字段', () => {
  it('成功审计：wecomUserId 与手机号脱敏，记录 matchedBy/结果，不落明文', async () => {
    const h = buildHarness({
      staffs: [
        { id: 9, personId: 20, adminId: null, status: 1, isDeleted: 0, phone: '' },
      ],
    });
    await h.open.bindWecomIdentity(
      {
        wecomUserId: 'wx_openid_98765',
        mobile: '13800138000',
        matchedExpertId: 301,
      },
      CRED
    );
    expect(h.audits).toHaveLength(1);
    const audit = h.audits[0];
    expect(audit).toMatchObject({
      credentialId: 9,
      appId: 'mall_bind_test',
      adminUserId: null,
      staffUserId: null,
      queryType: 'staff_bind_wecom_identity',
      scopeType: null,
      rowCount: 1,
      result: 'OK',
    });
    expect(audit.query).toEqual({
      wecomUserId: 'wx***65',
      mobile: '138****8000',
      matchedExpertId: 301,
      matchedGuideId: null,
      matchedBy: 'phone',
      reason: null,
    });
    const serialized = JSON.stringify(audit);
    expect(serialized).not.toContain('wx_openid_98765');
    expect(serialized).not.toContain('13800138000');
    // 结构化日志同样只含脱敏值
    const logLine = h.infos.find(l => l.includes('开放通道审计')) || '';
    expect(logLine).not.toContain('wx_openid_98765');
    expect(logLine).not.toContain('13800138000');
  });

  it('失败审计：result=reason，rowCount=0，query 记录 reason', async () => {
    const h = buildHarness();
    const res = await h.open.bindWecomIdentity(
      { wecomUserId: 'wx_no_person_123', mobile: '13999998888' },
      CRED
    );
    expect(res.ok).toBe(false);
    expect(h.audits).toHaveLength(1);
    expect(h.audits[0]).toMatchObject({
      queryType: 'staff_bind_wecom_identity',
      rowCount: 0,
      result: 'NO_PERSON_MATCH',
    });
    expect(h.audits[0].query).toMatchObject({
      wecomUserId: 'wx***23',
      mobile: '139****8888',
      reason: 'NO_PERSON_MATCH',
      matchedBy: null,
    });
    expect(JSON.stringify(h.audits[0])).not.toContain('13999998888');
  });
});

describe('控制器与鉴权', () => {
  const routesOf = () => {
    const meta = (getClassMetadata(WEB_ROUTER_KEY, OpenMallStaffController) ||
      []) as any[];
    return meta.map(r => ({
      method: r.method,
      path: r.path,
      requestMethod: r.requestMethod,
    }));
  };

  function makeController(credential: any, service: any, logger: any) {
    const ctx: any = { credential, status: 200, body: undefined };
    const ctrl: any = new OpenMallStaffController();
    ctrl.baseCtx = ctx;
    ctrl.mallOpenStaffService = service;
    ctrl.logger = logger;
    return { ctrl, ctx };
  }

  it('路由元数据：POST /bind_wecom_identity', () => {
    expect(routesOf()).toEqual(
      expect.arrayContaining([
        {
          method: 'bindWecomIdentity',
          path: '/bind_wecom_identity',
          requestMethod: 'post',
        },
      ])
    );
  });

  it('凭据缺少 write:person_bind → 403 SCOPE_DENIED，不调用 service', async () => {
    const service = { bindWecomIdentity: jest.fn() };
    const { ctrl, ctx } = makeController(
      { ...CRED, scopes: ['query:guide_overview', 'write:guide_stores'] },
      service,
      { error: jest.fn() }
    );
    await ctrl.bindWecomIdentity({});
    expect(ctx.status).toBe(403);
    expect(ctx.body).toEqual({
      error: { code: 'SCOPE_DENIED', message: '凭据无此接口权限' },
    });
    expect(service.bindWecomIdentity).not.toHaveBeenCalled();
  });

  it('凭据已授权 → 透传 service 结果与入参', async () => {
    const service = {
      bindWecomIdentity: jest.fn(async () => EXAMPLE_BIND_WECOM_IDENTITY_RESPONSE),
    };
    const { ctrl, ctx } = makeController(CRED, service, { error: jest.fn() });
    const body = { wecomUserId: 'zhangsan', mobile: '13800138000' };
    const res = await ctrl.bindWecomIdentity(body);
    expect(res).toEqual(EXAMPLE_BIND_WECOM_IDENTITY_RESPONSE);
    expect(service.bindWecomIdentity).toHaveBeenCalledWith(body, ctx.credential);
  });

  it('service 抛 OpenChannelError → 直写契约错误体', async () => {
    const service = {
      bindWecomIdentity: jest.fn(async () => {
        throw openError(500, 'INTERNAL_ERROR', '企微身份绑定处理失败，请稍后重试');
      }),
    };
    const { ctrl, ctx } = makeController(CRED, service, { error: jest.fn() });
    await ctrl.bindWecomIdentity({});
    expect(ctx.status).toBe(500);
    expect(ctx.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: '企微身份绑定处理失败，请稍后重试' },
    });
  });

  it('签名中间件：/open/mall/staff/bind_wecom_identity 缺少签名头被 401 拒绝', async () => {
    const mw = new OpenSignMiddleware();
    (mw as any).mallSignService = {
      verifyRequest: jest.fn(async () => ({
        kind: 'error',
        status: 401,
        code: 'SIGN_INVALID',
        message: '缺少签名请求头',
      })),
    };
    (mw as any).mallModuleConfig = {};
    const next = jest.fn();
    const ctx: any = {
      url: '/open/mall/staff/bind_wecom_identity',
      status: 200,
      body: undefined,
      get: () => '',
    };
    const handler = mw.resolve();
    await handler(ctx, next);
    expect(next).not.toHaveBeenCalled();
    expect(ctx.status).toBe(401);
    expect(ctx.body).toEqual({
      error: { code: 'SIGN_INVALID', message: '缺少签名请求头' },
    });
  });
});
