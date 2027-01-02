import 'reflect-metadata';
import { BasePersonService } from '../src/modules/base/service/person';
import { StaffLoginService } from '../src/modules/staff/service/login';
import { StaffQywxService } from '../src/modules/staff/service/qywx';
import { StaffWxService } from '../src/modules/staff/service/wx';
import { StaffStaffService } from '../src/modules/staff/service/info';
import { createFakeRepo } from './person_test_helpers';

/**
 * 员工端三种登录路径身份统一单测（不连库）：
 * - 企微登录（qywxCode + wxCode）按 openid / 真实 unionid / 占位行补写匹配同一员工行；
 * - wxCode 解析失败不阻断企微登录；
 * - 先企微后微信 / 先微信后企微落到同一 staff 行与同一 person；
 * - bindPhone 空自动主档冲突回指合并 / 非空不合并 / 无 personId 直接解析；
 * - miniIdentityByCode 校验 errcode 且返回真实 unionid（不拿 openid 顶替）。
 */

const buildEnv = (
  opts: {
    staffs?: any[];
    admins?: any[];
    persons?: any[];
    identities?: any[];
    guides?: any[];
    experts?: any[];
    userInfos?: any[];
    wxIdentity?: any;
    wxError?: Error;
    qywxUserId?: string;
    qywxMobile?: string | null;
    provision?: any;
  } = {}
) => {
  const staffRepo = createFakeRepo(opts.staffs ?? []);
  const adminRepo = createFakeRepo(opts.admins ?? []);
  const personRepo = createFakeRepo(opts.persons ?? []);
  const identityRepo = createFakeRepo(opts.identities ?? []);
  const guideRepo = createFakeRepo(opts.guides ?? []);
  const expertRepo = createFakeRepo(opts.experts ?? []);
  const userInfoRepo = createFakeRepo(opts.userInfos ?? []);
  const warns: string[] = [];
  const logger = {
    warn: (msg: string) => warns.push(String(msg)),
    info: () => undefined,
    error: () => undefined,
  };

  const basePersonService = new BasePersonService();
  (basePersonService as any).personEntity = personRepo;
  (basePersonService as any).identityEntity = identityRepo;
  (basePersonService as any).baseSysUserEntity = adminRepo;
  (basePersonService as any).staffStaffEntity = staffRepo;
  (basePersonService as any).userGuideEntity = guideRepo;
  (basePersonService as any).userExpertEntity = expertRepo;
  (basePersonService as any).userInfoEntity = userInfoRepo;
  (basePersonService as any).logger = logger;

  const qywxSvc = new StaffQywxService();
  (qywxSvc as any).groupWecomService = {
    jscode2session: async () => ({ userid: opts.qywxUserId ?? 'zhangsan' }),
    getMemberMobile: async () => opts.qywxMobile ?? null,
  };
  (qywxSvc as any).staffStaffEntity = staffRepo;
  (qywxSvc as any).basePersonService = basePersonService;
  (qywxSvc as any).jwtConfig = { secret: 'test-secret' };
  (qywxSvc as any).logger = logger;

  const login = new StaffLoginService();
  (login as any).staffStaffEntity = staffRepo;
  (login as any).baseSysUserEntity = adminRepo;
  (login as any).personEntity = personRepo;
  (login as any).userGuideEntity = guideRepo;
  (login as any).userExpertEntity = expertRepo;
  (login as any).basePersonService = basePersonService;
  (login as any).staffQywxService = qywxSvc;
  (login as any).logger = logger;
  (login as any).token = async (info: any) => ({
    token: `token-${info.id}`,
    refreshToken: `refresh-${info.id}`,
    expire: 100,
    refreshExpire: 200,
  });
  (login as any).staffProvisionService = {
    provisionByPhone: async () => opts.provision ?? null,
  };
  (login as any).staffWxService = {
    miniIdentityByCode: async () => {
      if (opts.wxError) {
        throw opts.wxError;
      }
      return opts.wxIdentity;
    },
  };

  return {
    login,
    qywxSvc,
    basePersonService,
    staffRepo,
    adminRepo,
    personRepo,
    identityRepo,
    warns,
    logger,
  };
};

describe('StaffWxService 微信 jscode2session 身份解析', () => {
  const buildWx = (session: any) => {
    const svc = new StaffWxService();
    (svc as any).config = { wx: { mini: { appid: 'appid', secret: 'secret' } } };
    (svc as any).jscode2Session = async () => session;
    return svc;
  };

  it('miniIdentityByCode 返回真实 unionid，缺失时为 null（不拿 openid 顶替）', async () => {
    await expect(
      buildWx({ openid: 'o_1', unionid: 'u_1' }).miniIdentityByCode('c1')
    ).resolves.toEqual({ openid: 'o_1', unionid: 'u_1' });
    await expect(
      buildWx({ openid: 'o_1' }).miniIdentityByCode('c1')
    ).resolves.toEqual({ openid: 'o_1', unionid: null });
  });

  it('errcode / 缺 openid / 空 code 抛业务异常，不返回身份', async () => {
    await expect(
      buildWx({ errcode: 40029, errmsg: 'invalid code' }).miniIdentityByCode('c')
    ).rejects.toThrow('微信登录凭证校验失败');
    await expect(
      buildWx({ openid: '' }).miniIdentityByCode('c')
    ).rejects.toThrow('未返回 openid');
    await expect(buildWx({ openid: 'o' }).miniIdentityByCode('   ')).rejects.toThrow(
      '缺少微信登录凭证'
    );
  });

  it('miniUserInfo 不再用 openid 顶替 unionid', async () => {
    const svc = buildWx({ openid: 'o_1' });
    (svc as any).miniSession = async () => ({ openid: 'o_1' });
    (svc as any).miniDecryptData = async () => ({ nickName: '张三' });
    const info: any = await svc.miniUserInfo('code', 'enc', 'iv', null, null);
    expect(info.unionid).toBeNull();
    expect(info.openid).toBe('o_1');
  });
});

describe('qywxLogin 微信身份命中与统一回写', () => {
  it('按 staff_staff.openid 命中：同一行写回 qywxUserId/unionid，挂接主档并写身份键', async () => {
    const env = buildEnv({
      staffs: [
        {
          id: 10,
          openid: 'o_open_1',
          unionid: 'qywx-zhangsan',
          qywxUserId: null,
          phone: '',
          status: 1,
          isDeleted: 0,
          personId: null,
        },
      ],
      wxIdentity: { openid: 'o_open_1', unionid: 'o_union_1' },
    });
    const res: any = await env.login.qywxLogin({
      code: 'qy-code-1',
      wxCode: 'wx-code-1',
    });
    expect(res.staffId).toBe(10);
    expect(env.staffRepo._rows).toHaveLength(1);
    const row = env.staffRepo._rows[0];
    expect(row.qywxUserId).toBe('zhangsan');
    // 占位 unionid 被真实 unionid 覆盖
    expect(row.unionid).toBe('o_union_1');
    expect(row.personId).toBeTruthy();
    const ids = env.identityRepo._rows.filter(
      (r: any) => r.sourceTable === 'staff_staff' && r.sourceId === 10
    );
    expect(ids.some((r: any) => r.identityType === 'staff_openid' && r.identityValue === 'o_open_1')).toBe(true);
    expect(ids.some((r: any) => r.identityType === 'unionid' && r.identityValue === 'o_union_1')).toBe(true);
    expect(ids.some((r: any) => r.identityType === 'wecom_userid' && r.identityValue === 'zhangsan')).toBe(true);
    expect(env.personRepo._rows).toHaveLength(1);
  });

  it('按真实 unionid 命中 staff_staff.unionid（openid 为空时回填 openid）', async () => {
    const env = buildEnv({
      staffs: [
        {
          id: 11,
          openid: '',
          unionid: 'o_union_2',
          qywxUserId: null,
          phone: '',
          status: 1,
          isDeleted: 0,
        },
      ],
      wxIdentity: { openid: 'o_open_2', unionid: 'o_union_2' },
    });
    const res: any = await env.login.qywxLogin({
      code: 'qy-code-2',
      wxCode: 'wx-code-2',
    });
    expect(res.staffId).toBe(11);
    expect(env.staffRepo._rows).toHaveLength(1);
    expect(env.staffRepo._rows[0]).toMatchObject({
      openid: 'o_open_2',
      unionid: 'o_union_2',
      qywxUserId: 'zhangsan',
    });
  });

  it('按真实 unionid 经 base_person_identity 唯一命中 person → 其下员工行', async () => {
    const env = buildEnv({
      staffs: [
        {
          id: 12,
          openid: '',
          unionid: '',
          qywxUserId: null,
          phone: '',
          status: 1,
          isDeleted: 0,
          personId: 30,
        },
      ],
      persons: [{ id: 30, name: '张三', status: 1 }],
      identities: [
        {
          id: 1,
          personId: 30,
          identityType: 'unionid',
          identityValue: 'o_union_3',
          sourceTable: 'base_sys_user',
          sourceId: 1,
          isShared: 0,
        },
      ],
      wxIdentity: { openid: 'o_open_3', unionid: 'o_union_3' },
    });
    const res: any = await env.login.qywxLogin({
      code: 'qy-code-3',
      wxCode: 'wx-code-3',
    });
    expect(res.staffId).toBe(12);
    expect(env.staffRepo._rows).toHaveLength(1);
    expect(env.staffRepo._rows[0]).toMatchObject({
      openid: 'o_open_3',
      qywxUserId: 'zhangsan',
      personId: 30,
    });
    expect(
      env.identityRepo._rows.some(
        (r: any) =>
          r.personId === 30 &&
          r.identityType === 'staff_openid' &&
          r.identityValue === 'o_open_3' &&
          r.sourceId === 12
      )
    ).toBe(true);
  });

  it('真实 unionid 多命中 person / 员工已绑其他 qywxUserId：只 warn 跳过不认领', async () => {
    // person 多命中
    const envMulti = buildEnv({
      staffs: [
        { id: 12, openid: '', unionid: '', qywxUserId: null, status: 1, isDeleted: 0, personId: 30 },
      ],
      persons: [
        { id: 30, name: 'A', status: 1 },
        { id: 31, name: 'B', status: 1 },
      ],
      identities: [
        { id: 1, personId: 30, identityType: 'unionid', identityValue: 'o_union_multi', sourceTable: 'base_sys_user', sourceId: 1, isShared: 0 },
        { id: 2, personId: 31, identityType: 'unionid', identityValue: 'o_union_multi', sourceTable: 'base_sys_user', sourceId: 2, isShared: 0 },
      ],
      wxIdentity: { openid: '', unionid: 'o_union_multi' },
    });
    const resMulti: any = await envMulti.login.qywxLogin({
      code: 'qy-multi',
      wxCode: 'wx-multi',
    });
    expect(resMulti.code).toBe('QYWX_NOT_BOUND');
    expect(envMulti.warns.some(w => w.includes('命中多个人员主档'))).toBe(true);
    expect(envMulti.staffRepo._rows[0].qywxUserId).toBeNull();

    // 员工已绑其他 qywxUserId
    const envOther = buildEnv({
      staffs: [
        { id: 13, openid: 'o_open_other', unionid: '', qywxUserId: 'other-user', status: 1, isDeleted: 0 },
      ],
      wxIdentity: { openid: 'o_open_other', unionid: null },
    });
    const resOther: any = await envOther.login.qywxLogin({
      code: 'qy-other',
      wxCode: 'wx-other',
    });
    expect(resOther.code).toBe('QYWX_NOT_BOUND');
    expect(envOther.warns.some(w => w.includes('已绑定其他企微 userid'))).toBe(true);
    expect(envOther.staffRepo._rows[0].qywxUserId).toBe('other-user');
  });

  it('已有企微占位行（qywx- 占位 unionid + 空 openid）按 qywxUserId 命中后补写微信身份', async () => {
    const env = buildEnv({
      staffs: [
        {
          id: 14,
          openid: '',
          unionid: 'qywx-zhangsan',
          qywxUserId: 'zhangsan',
          phone: '',
          status: 1,
          isDeleted: 0,
          personId: 40,
        },
      ],
      persons: [{ id: 40, name: '占位人', status: 1, phone: null, phoneKind: 'unknown', remark: '人员主档自动建 来源:staff_staff#14' }],
      wxIdentity: { openid: 'o_open_14', unionid: 'o_union_14' },
    });
    const res: any = await env.login.qywxLogin({
      code: 'qy-code-14',
      wxCode: 'wx-code-14',
    });
    expect(res.staffId).toBe(14);
    expect(env.staffRepo._rows[0]).toMatchObject({
      openid: 'o_open_14',
      unionid: 'o_union_14',
    });
    const ids = env.identityRepo._rows.filter((r: any) => r.personId === 40);
    expect(ids.some((r: any) => r.identityType === 'staff_openid' && r.identityValue === 'o_open_14')).toBe(true);
    expect(ids.some((r: any) => r.identityType === 'unionid' && r.identityValue === 'o_union_14')).toBe(true);
  });

  it('wxCode 解析失败不阻断企微登录，只记 warn', async () => {
    const env = buildEnv({
      staffs: [
        { id: 15, openid: '', unionid: '', qywxUserId: 'zhangsan', status: 1, isDeleted: 0, personId: 50 },
      ],
      persons: [{ id: 50, name: '员工', status: 1 }],
      wxError: new Error('微信接口超时'),
    });
    const res: any = await env.login.qywxLogin({
      code: 'qy-code-15',
      wxCode: 'wx-bad',
    });
    expect(res.staffId).toBe(15);
    expect(res.token).toBe('token-15');
    expect(env.warns.some(w => w.includes('解析微信 code 失败'))).toBe(true);
    expect(env.staffRepo._rows[0].openid).toBe('');
  });
});

describe('多路径登录落到同一员工行 / 同一主档', () => {
  it('场景②先企微后微信：同一 openid/unionid 复用同一 staff 行与 person', async () => {
    const env = buildEnv({
      persons: [{ id: 60, name: '张三', phone: '13800138000', phoneKind: 'personal', status: 1 }],
      identities: [
        {
          id: 1,
          personId: 60,
          identityType: 'phone',
          identityValue: '13800138000',
          sourceTable: 'base_sys_user',
          sourceId: 3,
          isShared: 0,
        },
      ],
      qywxUserId: 'zhangsan',
      qywxMobile: '13800138000',
      wxIdentity: { openid: 'o_same_1', unionid: 'o_same_union_1' },
    });
    const qyRes: any = await env.login.qywxLogin({
      code: 'qy-same',
      wxCode: 'wx-same',
    });
    expect(qyRes.staffId).toBeTruthy();
    expect(env.staffRepo._rows).toHaveLength(1);
    const staffId = qyRes.staffId;
    expect(env.staffRepo._rows[0]).toMatchObject({
      openid: 'o_same_1',
      unionid: 'o_same_union_1',
      personId: 60,
      qywxUserId: 'zhangsan',
    });

    const wxRes: any = await env.login.wxLoginToken({
      openid: 'o_same_1',
      unionid: 'o_same_union_1',
      nickName: '张三',
      avatarUrl: '',
      gender: 0,
    });
    expect(wxRes.token).toBe(`token-${staffId}`);
    expect(env.staffRepo._rows).toHaveLength(1);
    expect(env.personRepo._rows).toHaveLength(1);
    expect(env.personRepo._rows[0].id).toBe(60);
  });

  it('场景②先企微（仅 openid，无真实 unionid）后微信：仍落到同一行', async () => {
    const env = buildEnv({
      persons: [{ id: 61, name: '李四', phone: '13900139000', phoneKind: 'personal', status: 1 }],
      identities: [
        {
          id: 1,
          personId: 61,
          identityType: 'phone',
          identityValue: '13900139000',
          sourceTable: 'base_sys_user',
          sourceId: 4,
          isShared: 0,
        },
      ],
      qywxUserId: 'lisi',
      qywxMobile: '13900139000',
      wxIdentity: { openid: 'o_same_only', unionid: null },
    });
    const qyRes: any = await env.login.qywxLogin({
      code: 'qy-same-2',
      wxCode: 'wx-same-2',
    });
    const staffId = qyRes.staffId;
    expect(env.staffRepo._rows[0]).toMatchObject({
      openid: 'o_same_only',
      unionid: 'o_same_only',
      personId: 61,
    });
    // 只写 staff_openid 身份，不写假 unionid
    expect(
      env.identityRepo._rows.some(
        (r: any) => r.sourceTable === 'staff_staff' && r.sourceId === staffId && r.identityType === 'unionid'
      )
    ).toBe(false);

    const wxRes: any = await env.login.wxLoginToken({
      openid: 'o_same_only',
      unionid: null,
      nickName: '李四',
      avatarUrl: '',
      gender: 0,
    });
    expect(wxRes.token).toBe(`token-${staffId}`);
    expect(env.staffRepo._rows).toHaveLength(1);
    expect(env.personRepo._rows).toHaveLength(1);
  });

  it('场景③先微信后企微：企微登录按 openid 命中同一员工行并落 qywxUserId', async () => {
    const env = buildEnv({
      qywxUserId: 'wangwu',
      qywxMobile: null,
      wxIdentity: { openid: 'o_wx_first', unionid: 'o_wx_union_first' },
    });
    // 先普通微信登录（无真实 unionid，仅 openid）
    const wxRes: any = await env.login.wxLoginToken({
      openid: 'o_wx_first',
      unionid: null,
      nickName: '王五',
      avatarUrl: '',
      gender: 0,
    });
    expect(env.staffRepo._rows).toHaveLength(1);
    const staffId = env.staffRepo._rows[0].id;
    expect(wxRes.token).toBe(`token-${staffId}`);
    expect(env.staffRepo._rows[0]).toMatchObject({
      openid: 'o_wx_first',
      unionid: 'o_wx_first',
    });

    // 再企微登录：带 wxCode → 按 openid 命中同一行
    const qyRes: any = await env.login.qywxLogin({
      code: 'qy-after-wx',
      wxCode: 'wx-after-qy',
    });
    expect(qyRes.staffId).toBe(staffId);
    expect(env.staffRepo._rows).toHaveLength(1);
    expect(env.personRepo._rows).toHaveLength(1);
    expect(env.staffRepo._rows[0]).toMatchObject({
      qywxUserId: 'wangwu',
      openid: 'o_wx_first',
      // 占位 openid 顶替值升级为真实 unionid
      unionid: 'o_wx_union_first',
      personId: env.personRepo._rows[0].id,
    });
    const personId = env.personRepo._rows[0].id;
    expect(
      env.identityRepo._rows.some(
        (r: any) => r.personId === personId && r.identityType === 'unionid' && r.identityValue === 'o_wx_union_first'
      )
    ).toBe(true);
  });

  it('wxLoginWithBind 先 openid 查找：bindStaff 使用同一 staff.id', async () => {
    const env = buildEnv({
      staffs: [{ id: 17, openid: 'o_bind_17', unionid: '', status: 1, isDeleted: 0, personId: 70 }],
      persons: [{ id: 70, name: '员工', status: 1 }],
    });
    const bindCalls: any[] = [];
    (env.qywxSvc as any).bindStaff = async (
      staffId: number,
      code?: string,
      bindToken?: string
    ) => {
      bindCalls.push({ staffId, code, bindToken });
    };
    await env.login.wxLoginWithBind(
      { openid: 'o_bind_17', unionid: null },
      undefined,
      'bind-token-17'
    );
    expect(bindCalls).toHaveLength(1);
    expect(bindCalls[0].staffId).toBe(17);
    expect(bindCalls[0].bindToken).toBe('bind-token-17');
  });
});

describe('bindPhone 冲突回指合并', () => {
  const buildBindEnv = (opts: {
    staffs: any[];
    persons: any[];
    identities?: any[];
    admins?: any[];
  }) => {
    const env = buildEnv(opts);
    const staffSvc = new StaffStaffService();
    (staffSvc as any).staffStaffEntity = env.staffRepo;
    (staffSvc as any).basePersonService = env.basePersonService;
    (staffSvc as any).staffWxService = {
      getPhoneNumber: async () => ({ phoneNumber: '13800138000' }),
    };
    return { ...env, staffSvc };
  };

  it('P1 为空自动主档：改挂 P2、写 phone/staff_openid/unionid 身份并标记 P1 已合并', async () => {
    const env = buildBindEnv({
      staffs: [
        {
          id: 3,
          phone: '',
          personId: 10,
          openid: 'o_staff_3',
          unionid: 'o_union_staff_3',
          status: 1,
          isDeleted: 0,
        },
      ],
      persons: [
        {
          id: 10,
          name: '旧昵称',
          phone: null,
          phoneKind: 'unknown',
          status: 1,
          mergedIntoId: null,
          remark: '人员主档自动建 来源:staff_staff#3',
        },
        {
          id: 20,
          name: '李四',
          phone: '13800138000',
          phoneKind: 'personal',
          status: 1,
          mergedIntoId: null,
          remark: null,
        },
      ],
      identities: [
        {
          id: 1,
          personId: 10,
          identityType: 'staff_openid',
          identityValue: 'o_staff_3',
          sourceTable: 'staff_staff',
          sourceId: 3,
          isShared: 0,
          isPrimary: 0,
          verified: 1,
        },
        {
          id: 2,
          personId: 20,
          identityType: 'phone',
          identityValue: '13800138000',
          sourceTable: 'base_sys_user',
          sourceId: 1,
          isShared: 0,
          isPrimary: 1,
          verified: 1,
        },
      ],
    });

    const res: any = await env.staffSvc.bindPhone(3, 'phone-code');
    expect(res).toEqual({ phoneNumber: '13800138000' });
    expect(env.staffRepo._rows).toHaveLength(1);
    expect(env.staffRepo._rows[0]).toMatchObject({
      phone: '13800138000',
      personId: 20,
    });
    const p1 = env.personRepo._rows.find((p: any) => p.id === 10);
    expect(p1).toMatchObject({ status: 2, mergedIntoId: 20 });
    const p2 = env.personRepo._rows.find((p: any) => p.id === 20);
    expect(p2.status).toBe(1);
    expect(env.personRepo._rows).toHaveLength(2);

    const staffIds = env.identityRepo._rows.filter(
      (r: any) => r.sourceTable === 'staff_staff' && r.sourceId === 3
    );
    // 原 staff_openid 身份行迁移到 P2（不重复）
    expect(
      staffIds.filter(
        (r: any) => r.identityType === 'staff_openid' && r.identityValue === 'o_staff_3'
      )
    ).toEqual([expect.objectContaining({ personId: 20 })]);
    expect(
      env.identityRepo._rows.some(
        (r: any) =>
          r.personId === 20 &&
          r.identityType === 'phone' &&
          r.identityValue === '13800138000' &&
          r.sourceTable === 'staff_staff' &&
          r.sourceId === 3
      )
    ).toBe(true);
    expect(
      env.identityRepo._rows.some(
        (r: any) =>
          r.personId === 20 &&
          r.identityType === 'unionid' &&
          r.identityValue === 'o_union_staff_3' &&
          r.sourceId === 3
      )
    ).toBe(true);
    // P1 已无残留身份行
    expect(env.identityRepo._rows.filter((r: any) => r.personId === 10)).toHaveLength(0);
  });

  it('P1 非空（有其他来源行引用）不自动合并，保留冲突只记 warn', async () => {
    const env = buildBindEnv({
      staffs: [
        {
          id: 3,
          phone: '',
          personId: 10,
          openid: '',
          unionid: '',
          status: 1,
          isDeleted: 0,
          adminId: 8,
        },
      ],
      admins: [{ id: 8, personId: 10, name: '管理员' }],
      persons: [
        {
          id: 10,
          name: '旧昵称',
          phone: null,
          phoneKind: 'unknown',
          status: 1,
          remark: '人员主档自动建 来源:staff_staff#3',
        },
        {
          id: 20,
          name: '李四',
          phone: '13800138000',
          phoneKind: 'personal',
          status: 1,
        },
      ],
      identities: [
        {
          id: 2,
          personId: 20,
          identityType: 'phone',
          identityValue: '13800138000',
          sourceTable: 'base_sys_user',
          sourceId: 1,
          isShared: 0,
        },
      ],
    });
    await env.staffSvc.bindPhone(3, 'code');
    expect(env.staffRepo._rows[0].personId).toBe(10);
    expect(env.personRepo._rows.find((p: any) => p.id === 10).status).toBe(1);
    expect(env.personRepo._rows.find((p: any) => p.id === 10).mergedIntoId).toBeUndefined();
    expect(env.warns.some(w => w.includes('回指跳过'))).toBe(true);
    // 冲突的 phone 身份键未写到 P1（也不覆盖 P2）
    expect(
      env.identityRepo._rows.some(
        (r: any) => r.sourceTable === 'staff_staff' && r.sourceId === 3 && r.identityType === 'phone'
      )
    ).toBe(false);
  });

  it('手机号命中 shared / inactive 不自动合并，只记 warn', async () => {
    for (const kind of ['shared', 'inactive'] as const) {
      const env = buildBindEnv({
        staffs: [
          { id: 3, phone: '', personId: 10, openid: '', unionid: '', status: 1, isDeleted: 0 },
        ],
        persons: [
          {
            id: 10,
            name: '旧',
            phone: null,
            phoneKind: 'unknown',
            status: 1,
            remark: '人员主档自动建 来源:staff_staff#3',
          },
          {
            id: 20,
            name: '李四',
            phone: '13800138000',
            phoneKind: kind === 'shared' ? 'shared' : 'personal',
            status: kind === 'inactive' ? 0 : 1,
          },
        ],
        identities: [
          {
            id: 2,
            personId: 20,
            identityType: 'phone',
            identityValue: '13800138000',
            sourceTable: 'base_sys_user',
            sourceId: 1,
            isShared: kind === 'shared' ? 1 : 0,
          },
        ],
      });
      await env.staffSvc.bindPhone(3, 'code');
      expect(env.staffRepo._rows[0].personId).toBe(10);
      expect(env.personRepo._rows.find((p: any) => p.id === 10).status).toBe(1);
      expect(env.warns.some(w => w.includes('回指跳过'))).toBe(true);
    }
  });

  it('staff 无 personId：ensureStaffPerson 直接用新 phone 解析 P2，不新建主档', async () => {
    const env = buildBindEnv({
      staffs: [
        {
          id: 5,
          phone: '',
          personId: null,
          openid: 'o_staff_5',
          unionid: '',
          status: 1,
          isDeleted: 0,
        },
      ],
      persons: [
        {
          id: 20,
          name: '李四',
          phone: '13800138000',
          phoneKind: 'personal',
          status: 1,
        },
      ],
      identities: [
        {
          id: 2,
          personId: 20,
          identityType: 'phone',
          identityValue: '13800138000',
          sourceTable: 'base_sys_user',
          sourceId: 1,
          isShared: 0,
        },
      ],
    });
    await env.staffSvc.bindPhone(5, 'code');
    expect(env.staffRepo._rows).toHaveLength(1);
    expect(env.staffRepo._rows[0]).toMatchObject({
      phone: '13800138000',
      personId: 20,
    });
    expect(env.personRepo._rows).toHaveLength(1);
    expect(
      env.identityRepo._rows.some(
        (r: any) =>
          r.personId === 20 &&
          r.sourceTable === 'staff_staff' &&
          r.sourceId === 5 &&
          r.identityType === 'staff_openid' &&
          r.identityValue === 'o_staff_5'
      )
    ).toBe(true);
  });
});

describe('qywxLogin 返回统一身份列表（P1 链路）', () => {
  it('单身份自动带入 identityId；多身份不自动选中', async () => {
    const single = [
      { staffId: 20, adminId: 10, identityId: 7, identityType: 'GUIDE', label: '美导', isCurrent: false },
    ];
    const env = buildEnv({
      staffs: [
        {
          id: 20,
          openid: '',
          unionid: 'qywx-zhangsan',
          qywxUserId: 'zhangsan',
          phone: '',
          status: 1,
          isDeleted: 0,
          personId: 40,
        },
      ],
      persons: [{ id: 40, name: '张三', status: 1 }],
    });
    (env.login as any).staffIdentityService = {
      listByStaffUserId: async () => single,
    };
    const res: any = await env.login.qywxLogin({ code: 'qy-code-id1' });
    expect(res.staffId).toBe(20);
    expect(res.identities).toEqual(single);
    expect(res.identityId).toBe(7);
    expect(res.mustChangePassword).toBe(false);

    const multi = [
      { staffId: 20, adminId: 10, identityId: 7, identityType: 'GUIDE', label: '美导', isCurrent: false },
      { staffId: 20, adminId: 10, identityId: 8, identityType: 'EXPERT', label: '美容师', isCurrent: false },
    ];
    (env.login as any).staffIdentityService = {
      listByStaffUserId: async () => multi,
    };
    const res2: any = await env.login.qywxLogin({ code: 'qy-code-id2' });
    expect(res2.identities).toEqual(multi);
    expect(res2.identityId).toBeNull();
  });
});
