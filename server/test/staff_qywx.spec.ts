import 'reflect-metadata';
import axios from 'axios';
import * as jwt from 'jsonwebtoken';
import { CoolCommException } from '@cool-midway/core';
import {
  StaffQywxService,
  QYWX_NOT_BOUND,
  QYWX_BIND_TOKEN_PURPOSE,
  QYWX_BIND_TOKEN_TTL_SECONDS,
  StaffQywxUnavailableError,
} from '../src/modules/staff/service/qywx';
import { StaffLoginService } from '../src/modules/staff/service/login';
import { StaffTicketService } from '../src/modules/staff/service/ticket';
import {
  MALL_NOTIFY_ENDPOINTS,
  StaffTicketPayloadSchema,
  StaffWecomSessionQuerySchema,
  StaffWecomSessionResponseSchema,
} from '../src/modules/mall/open_mall_contract';
import { AppStaffLoginController } from '../src/modules/staff/controller/app/login';
import { QYWX_NOT_BOUND as QYWX_NOT_BOUND_CODE } from '../src/modules/staff/service/qywx';
import { computeOpenSign } from '../src/modules/mall/service/sign';
import { isStaging } from '../src/comm/env';
import { createFakeRepo } from './person_test_helpers';

jest.mock('axios', () => ({
  __esModule: true,
  default: { post: jest.fn(), get: jest.fn() },
}));
jest.mock('../src/comm/env', () => ({
  __esModule: true,
  isStaging: jest.fn(() => false),
}));

const mockedPost = axios.post as jest.Mock;
const mockedGet = axios.get as jest.Mock;
const mockedStaging = isStaging as jest.Mock;

/**
 * 员工端企业微信登录守护（2026-12-22 改用 meiliclub 入站签名端点）：
 * 1. mono → meiliclub POST /api/open/staff/wecom-session 签名外呼（X-App-Id 等头、
 *    rawBody 逐字节一致、超时、响应包裹兼容）；
 * 2. 失败分支（未配置 / 网络 / 上游错误 / 响应缺 userid）抛可识别错误，
 *    由上层回落原登录，不缓存失败 code；staging 环境同样正常外呼；
 * 3. code2UserId 5 分钟缓存、bindStaff 失败不影响正常登录；
 * 4. userid 映射优先级（staff.qywxUserId -> admin.qywxUserId -> 其 staff 行 -> QYWX_NOT_BOUND）；
 * 5. 员工票 payload 可选带 qywxUserId，并通过两仓契约 schema。
 * 直连实例化 + mock 注入（同 staff_ticket_log.spec 惯例），不连库不连企微。
 */

const buildQywxService = (
  opts: {
    credentials?: any[];
    brandConfs?: any[];
    staffRow?: any;
    personService?: any;
  } = {}
) => {
  const warns: string[] = [];
  const infos: string[] = [];
  const staffStaffEntity = createFakeRepo(
    opts.staffRow
      ? [opts.staffRow]
      : [
          {
            id: 8,
            personId: null,
            adminId: null,
            phone: '',
            unionid: '',
            isDeleted: 0,
            status: 1,
          },
        ]
  );
  const updates = staffStaffEntity._calls.update;
  const svc = new StaffQywxService();
  (svc as any).credentialEntity = {
    find: async () =>
      opts.credentials ?? [
        {
          appId: 'app-1',
          appSecret: 'sec-1',
          brandIds: ['1'],
          remark: '美丽俱乐部',
          status: 1,
        },
      ],
  };
  (svc as any).brandConfEntity = {
    find: async () =>
      opts.brandConfs ?? [
        { brandId: 1, mallBaseUrl: 'https://mall.example.com/' },
      ],
  };
  (svc as any).logger = {
    warn: (msg: string) => warns.push(String(msg)),
    info: (msg: string) => infos.push(String(msg)),
    error: () => undefined,
  };
  (svc as any).staffStaffEntity = staffStaffEntity;
  (svc as any).jwtConfig = { secret: 'test-staff-secret' };
  (svc as any).basePersonService = opts.personService ?? {
    ensureStaffPerson: async () => 1,
    bindIdentity: async () => ({ ok: true }),
  };
  return { svc, warns, infos, updates, staffStaffEntity };
};

beforeEach(() => {
  mockedPost.mockReset();
  mockedGet.mockReset();
  mockedStaging.mockReturnValue(false);
});

describe('契约常量与 schema', () => {
  it('mono → meiliclub 端点路径与出入参 schema（字段名与 meiliclub shared 一致）', () => {
    expect(MALL_NOTIFY_ENDPOINTS.staffWecomSession).toBe(
      '/api/open/staff/wecom-session'
    );
    expect(StaffWecomSessionQuerySchema.parse({ code: 'abc' })).toEqual({
      code: 'abc',
    });
    expect(() => StaffWecomSessionQuerySchema.parse({ code: '' })).toThrow();
    expect(() =>
      StaffWecomSessionQuerySchema.parse({ code: 'x'.repeat(513) })
    ).toThrow();
    expect(
      StaffWecomSessionResponseSchema.parse({ userid: 'zhangsan' })
    ).toEqual({ userid: 'zhangsan' });
    expect(() => StaffWecomSessionResponseSchema.parse({})).toThrow();
  });

  it('StaffWecomSessionResponseSchema 可选 mobile：旧响应不带仍可解析，带 mobile 透传', () => {
    expect(
      StaffWecomSessionResponseSchema.parse({
        userid: 'zhangsan',
        mobile: '13800138000',
      })
    ).toEqual({ userid: 'zhangsan', mobile: '13800138000' });
    // 旧端只回 userid 时保持向后兼容
    expect(StaffWecomSessionResponseSchema.parse({ userid: 'zhangsan' })).toEqual({
      userid: 'zhangsan',
    });
  });

});

describe('resolveTarget 目标解析', () => {
  it('取备注含「美丽俱乐部」的凭据与 brand_conf.mallBaseUrl（去尾斜杠）', async () => {
    const { svc } = buildQywxService({
      credentials: [
        { appId: 'other', appSecret: 'x', brandIds: ['1'], remark: '其他系统' },
        {
          appId: 'app-1',
          appSecret: 'sec-1',
          brandIds: ['2', '1'],
          remark: '美丽俱乐部开放通道',
        },
      ],
      brandConfs: [
        { brandId: 1, mallBaseUrl: 'https://mall.example.com/' },
        { brandId: 2, mallBaseUrl: '' },
      ],
    });
    await expect(svc.resolveTarget()).resolves.toEqual({
      appId: 'app-1',
      appSecret: 'sec-1',
      mallBaseUrl: 'https://mall.example.com',
    });
  });

  it('凭据缺失或 mallBaseUrl 未配返回 null（fail-closed）', async () => {
    const noCred = buildQywxService({ credentials: [] });
    await expect(noCred.svc.resolveTarget()).resolves.toBeNull();
    const noUrl = buildQywxService({ brandConfs: [{ brandId: 1 }] });
    await expect(noUrl.svc.resolveTarget()).resolves.toBeNull();
  });
});

describe('parseWecomSession 响应解析', () => {
  it('接受 meiliclub 全局响应包装 {success,statusCode,data}', () => {
    const { svc } = buildQywxService();
    expect(
      svc.parseWecomSession({
        success: true,
        statusCode: 200,
        data: { userid: 'zhangsan' },
      })
    ).toBe('zhangsan');
  });

  it('兼容裸 {userid} 形状', () => {
    const { svc } = buildQywxService();
    expect(svc.parseWecomSession({ userid: 'lisi' })).toBe('lisi');
  });

  it('缺少 userid 抛明确错误', () => {
    const { svc } = buildQywxService();
    expect(() => svc.parseWecomSession({ data: {} })).toThrow(
      '获取企业微信身份失败'
    );
    expect(() => svc.parseWecomSession({ message: '凭据无效' })).toThrow(
      '凭据无效'
    );
  });
});

describe('code2UserId 签名外呼与短期缓存', () => {
  it('签名 POST /api/open/staff/wecom-session，同一 code 第二次命中缓存不再请求', async () => {
    const { svc } = buildQywxService();
    mockedPost.mockResolvedValue({
      data: { success: true, statusCode: 200, data: { userid: 'zhangsan' } },
    });

    await expect(svc.code2UserId('code-1')).resolves.toBe('zhangsan');
    await expect(svc.code2UserId('code-1')).resolves.toBe('zhangsan');

    expect(mockedPost).toHaveBeenCalledTimes(1);
    expect(mockedGet).not.toHaveBeenCalled();
    const [url, body, cfg] = mockedPost.mock.calls[0] as any[];
    expect(url).toBe('https://mall.example.com/api/open/staff/wecom-session');
    expect(body).toBe(JSON.stringify({ code: 'code-1' }));
    expect(cfg.headers['X-App-Id']).toBe('app-1');
    const { 'X-Timestamp': ts, 'X-Nonce': nonce } = cfg.headers;
    expect(cfg.headers['X-Sign']).toBe(
      computeOpenSign('sec-1', 'app-1', ts, nonce, body)
    );
    expect(cfg.headers['X-Request-Id']).toBeTruthy();
    expect(cfg.timeout).toBeGreaterThanOrEqual(5000);
    expect(cfg.timeout).toBeLessThanOrEqual(10000);
    // rawBody 与签名原文逐字节一致
    expect(cfg.transformRequest[0](body)).toBe(body);
  });

  it('未配置美丽俱乐部凭据或 mallBaseUrl：抛可识别不可用错误且不外呼', async () => {
    const { svc } = buildQywxService({ credentials: [] });
    await expect(svc.code2UserId('code-1')).rejects.toThrow(
      StaffQywxUnavailableError
    );
    await expect(svc.code2UserId('code-1')).rejects.toThrow(
      '企业微信登录不可用'
    );
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it('staging 也正常外呼：发起请求并返回 userid', async () => {
    mockedStaging.mockReturnValue(true);
    const { svc } = buildQywxService();
    mockedPost.mockResolvedValue({
      data: { success: true, statusCode: 200, data: { userid: 'zhangsan' } },
    });
    await expect(svc.code2UserId('code-1')).resolves.toBe('zhangsan');
    expect(mockedPost).toHaveBeenCalledTimes(1);
  });

  it('网络失败：抛不可用错误且不缓存失败 code（下次重试仍外呼）', async () => {
    const { svc, warns } = buildQywxService();
    mockedPost.mockRejectedValue(new Error('network down'));
    await expect(svc.code2UserId('bad-code')).rejects.toThrow(
      StaffQywxUnavailableError
    );
    await expect(svc.code2UserId('bad-code')).rejects.toThrow(
      StaffQywxUnavailableError
    );
    expect(mockedPost).toHaveBeenCalledTimes(2);
    expect(warns.length).toBeGreaterThanOrEqual(1);
  });

  it('上游 403/错误体：透传可读 message 且不 500（转业务异常）', async () => {
    const { svc } = buildQywxService();
    mockedPost.mockRejectedValue({
      response: { status: 403, data: { message: '凭据无此接口权限' } },
    });
    await expect(svc.code2UserId('code-1')).rejects.toThrow(
      CoolCommException
    );
    await expect(svc.code2UserId('code-1')).rejects.toThrow(
      '企业微信登录不可用：凭据无此接口权限'
    );
  });

  it('上游响应缺 userid：抛不可用错误且不缓存', async () => {
    const { svc } = buildQywxService();
    mockedPost.mockResolvedValue({ data: { success: true, data: {} } });
    await expect(svc.code2UserId('code-1')).rejects.toThrow(
      StaffQywxUnavailableError
    );
    expect(svc['codeCache'].has('code-1')).toBe(false);
  });

  it('缺少 code / code 超长：明确错误且不外呼', async () => {
    const { svc } = buildQywxService();
    await expect(svc.code2UserId('')).rejects.toThrow('缺少企业微信登录凭证');
    await expect(svc.code2UserId('x'.repeat(513))).rejects.toThrow(
      '企业微信登录凭证不合法'
    );
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it('bindStaff 换 userid 失败只记 warn，不向外抛（不影响正常登录）', async () => {
    const { svc, warns } = buildQywxService();
    mockedPost.mockRejectedValue(new Error('network down'));
    await expect(svc.bindStaff(8, 'bad-code')).resolves.toBeUndefined();
    expect(warns.some(w => w.includes('员工 8 绑定企业微信失败'))).toBe(true);
  });

  it('bindStaff 成功后写入员工行 qywxUserId', async () => {
    const { svc, updates } = buildQywxService();
    mockedPost.mockResolvedValue({ data: { userid: 'lisi' } });
    await svc.bindStaff(8, 'code-2');
    expect(updates).toEqual([{ cond: { id: 8 }, data: { qywxUserId: 'lisi' } }]);
  });
});

describe('code2Session 解析 mobile 与缓存', () => {
  it('返回并缓存规范化 mobile，code2UserId 保持兼容', async () => {
    const { svc } = buildQywxService();
    mockedPost.mockResolvedValue({
      data: {
        success: true,
        statusCode: 200,
        data: { userid: 'zhangsan', mobile: '+86 138-0013-8000' },
      },
    });
    await expect(svc.code2Session('code-m')).resolves.toEqual({
      userId: 'zhangsan',
      mobile: '13800138000',
    });
    await expect(svc.code2UserId('code-m')).resolves.toBe('zhangsan');
    await expect(svc.code2Session('code-m')).resolves.toEqual({
      userId: 'zhangsan',
      mobile: '13800138000',
    });
    expect(mockedPost).toHaveBeenCalledTimes(1);
    expect(svc['codeCache'].get('code-m')).toMatchObject({
      userId: 'zhangsan',
      mobile: '13800138000',
    });
  });

  it('mobile 非法/缺失视为 null（不阻断解析），0086/特殊符号规范化', async () => {
    const { svc } = buildQywxService();
    mockedPost.mockResolvedValue({
      data: { data: { userid: 'zhangsan', mobile: '12345' } },
    });
    await expect(svc.code2Session('c1')).resolves.toEqual({
      userId: 'zhangsan',
      mobile: null,
    });
    mockedPost.mockResolvedValue({ data: { data: { userid: 'lisi' } } });
    await expect(svc.code2Session('c2')).resolves.toEqual({
      userId: 'lisi',
      mobile: null,
    });
    mockedPost.mockResolvedValue({
      data: { data: { userid: 'wangwu', mobile: '0086 138－0013－8000' } },
    });
    await expect(svc.code2Session('c3')).resolves.toEqual({
      userId: 'wangwu',
      mobile: '13800138000',
    });
    expect(svc.parseWecomSessionDetail({ data: { userid: 'x', mobile: 123 } })).toEqual({
      userId: 'x',
      mobile: null,
    });
  });
});

describe('bindToken 签发与校验', () => {
  it('签发含 userid/mobile/exp(10分钟)/purpose 的短时令牌，验签通过', () => {
    const { svc } = buildQywxService();
    const token = svc.createBindToken('zhangsan', '+86 13800138000');
    const decoded: any = jwt.verify(token, 'test-staff-secret');
    expect(decoded.purpose).toBe(QYWX_BIND_TOKEN_PURPOSE);
    expect(decoded.userid).toBe('zhangsan');
    expect(decoded.mobile).toBe('13800138000');
    expect(decoded.exp - decoded.iat).toBe(QYWX_BIND_TOKEN_TTL_SECONDS);
    expect(QYWX_BIND_TOKEN_TTL_SECONDS).toBe(600);
    expect(svc.verifyBindToken(token)).toEqual({
      userid: 'zhangsan',
      mobile: '13800138000',
    });
  });

  it('无 mobile 时不带 mobile 字段，verify 返回 mobile null', () => {
    const { svc } = buildQywxService();
    const token = svc.createBindToken('lisi', null);
    const decoded: any = jwt.verify(token, 'test-staff-secret');
    expect('mobile' in decoded).toBe(false);
    expect(svc.verifyBindToken(token)).toEqual({ userid: 'lisi', mobile: null });
  });

  it('篡改/错误密钥/错误用途/空令牌均校验失败', () => {
    const { svc } = buildQywxService();
    const token = svc.createBindToken('zhangsan', '13800138000');
    const tampered = `${token.slice(0, -3)}abc`;
    expect(svc.verifyBindToken(tampered)).toBeNull();
    expect(svc.verifyBindToken('')).toBeNull();
    expect(svc.verifyBindToken(undefined)).toBeNull();
    const otherSecret = jwt.sign(
      { purpose: QYWX_BIND_TOKEN_PURPOSE, userid: 'zhangsan' },
      'other-secret',
      { expiresIn: 600 }
    );
    expect(svc.verifyBindToken(otherSecret)).toBeNull();
    // 员工登录 token（无 purpose）不能当作 bindToken
    const staffToken = jwt.sign(
      { isRefresh: false, id: 7 },
      'test-staff-secret',
      { expiresIn: 600 }
    );
    expect(svc.verifyBindToken(staffToken)).toBeNull();
    const wrongPurpose = jwt.sign(
      { purpose: 'other-branch', userid: 'zhangsan' },
      'test-staff-secret',
      { expiresIn: 600 }
    );
    expect(svc.verifyBindToken(wrongPurpose)).toBeNull();
  });

  it('过期令牌校验失败', () => {
    const { svc } = buildQywxService();
    const expired = jwt.sign(
      { purpose: QYWX_BIND_TOKEN_PURPOSE, userid: 'zhangsan' },
      'test-staff-secret',
      { expiresIn: -10 }
    );
    expect(svc.verifyBindToken(expired)).toBeNull();
  });
});

describe('bindStaff bindToken 优先与旧 code 兼容', () => {
  it('有 bindToken 时直接验签绑定，不再消费 qywxCode（不调 code2UserId）', async () => {
    const { svc } = buildQywxService();
    const token = svc.createBindToken('lisi', '13800138000');
    const code2UserId = jest.spyOn(svc, 'code2UserId');
    await svc.bindStaff(8, 'legacy-code', token);
    expect(code2UserId).not.toHaveBeenCalled();
    expect(mockedPost).not.toHaveBeenCalled();
    expect((svc as any).staffStaffEntity._rows.find((r: any) => r.id === 8).qywxUserId).toBe('lisi');
  });

  it('bindToken 无效/过期只记 warn，不写 qywxUserId', async () => {
    const { svc, warns, updates } = buildQywxService();
    await svc.bindStaff(8, undefined, 'bad-token');
    expect(updates.length).toBe(0);
    expect(warns.some(w => w.includes('员工 8 绑定企业微信失败'))).toBe(true);
  });

  it('无 bindToken 时保留旧 qywxCode 路径兼容', async () => {
    const { svc } = buildQywxService();
    mockedPost.mockResolvedValue({ data: { userid: 'lisi' } });
    await svc.bindStaff(8, 'code-legacy');
    expect(mockedPost).toHaveBeenCalledTimes(1);
    expect((svc as any).staffStaffEntity._rows.find((r: any) => r.id === 8).qywxUserId).toBe('lisi');
  });

  it('saveStaffQywxUserId 写 WECOM_USERID 身份键并带唯一性校验（冲突不覆盖）', async () => {
    const bindCalls: any[] = [];
    const { svc, warns, updates } = buildQywxService({
      staffRow: { id: 8, personId: 30, adminId: null, phone: '', status: 1 },
      personService: {
        ensureStaffPerson: async () => 30,
        bindIdentity: async (input: any) => {
          bindCalls.push(input);
          return { ok: false, reason: 'CONFLICT', conflictPersonIds: [99] };
        },
      },
    });
    await svc.saveStaffQywxUserId(8, 'zhangsan');
    expect(bindCalls).toEqual([
      {
        personId: 30,
        identityType: 'wecom_userid',
        identityValue: 'zhangsan',
        sourceTable: 'staff_staff',
        sourceId: 8,
        verified: 1,
      },
    ]);
    expect(updates.length).toBe(0);
    expect(warns.some(w => w.includes('已绑定其他人员主档 99'))).toBe(true);
  });
});

describe('企业微信登录 userid 映射优先级与无感认领', () => {
  const buildLoginService = (
    opts: {
      staffRows?: any[];
      adminRows?: any[];
      mobile?: string | null;
      sessionError?: Error;
      resolvePersonByPhone?: (phone: string) => any;
      wecomPersonIds?: number[];
      provisionResult?: any;
      bindIdentity?: (input: any) => any;
      basePersonService?: any;
    } = {}
  ) => {
    const saved: any[] = [];
    const tokens: any[] = [];
    const warns: string[] = [];
    const binds: any[] = [];
    const provisionCalls: string[] = [];
    const staffRepo = createFakeRepo(opts.staffRows ?? []);
    const adminRepo = createFakeRepo(opts.adminRows ?? []);
    const svc = new StaffLoginService();
    (svc as any).logger = {
      warn: (msg: string) => warns.push(String(msg)),
      info: () => undefined,
      error: () => undefined,
    };
    (svc as any).staffQywxService = {
      code2Session: async () => {
        if (opts.sessionError) {
          throw opts.sessionError;
        }
        return { userId: 'zhangsan', mobile: opts.mobile ?? null };
      },
      code2UserId: async () => 'zhangsan',
      saveStaffQywxUserId: async (staffUserId: number, userId: string) => {
        saved.push({ staffUserId, userId });
        await staffRepo.update({ id: staffUserId }, { qywxUserId: userId });
      },
      bindStaff: async () => undefined,
      createBindToken: (userid: string, mobile?: string | null) =>
        `bind-token-${userid}-${mobile || ''}`,
    };
    (svc as any).basePersonService = opts.basePersonService ?? {
      resolvePersonByPhone: async (phone: string) =>
        opts.resolvePersonByPhone
          ? opts.resolvePersonByPhone(phone)
          : { person: null, reason: 'not_found' },
      getIdentityPersonIds: async () => opts.wecomPersonIds ?? [],
      ensureStaffPerson: async (staff: any) => {
        if (!staff.personId) {
          await staffRepo.update({ id: staff.id }, { personId: 77 });
          return 77;
        }
        return Number(staff.personId);
      },
      bindIdentity: async (input: any) => {
        binds.push(input);
        return opts.bindIdentity ? opts.bindIdentity(input) : { ok: true };
      },
    };
    (svc as any).staffProvisionService = {
      provisionByPhone: async (phone: string) => {
        provisionCalls.push(phone);
        return opts.provisionResult ?? null;
      },
    };
    (svc as any).staffStaffEntity = staffRepo;
    (svc as any).baseSysUserEntity = adminRepo;
    (svc as any).token = async (info: any) => {
      tokens.push(info);
      return {
        token: 'staff-token',
        refreshToken: 'refresh-token',
        expire: 100,
        refreshExpire: 200,
      };
    };
    return {
      svc,
      saved,
      tokens,
      warns,
      binds,
      provisionCalls,
      staffRepo,
      adminRepo,
    };
  };

  it('先按 staff.qywxUserId 命中：直接签发，不查管理员绑定', async () => {
    const staff = {
      id: 7,
      adminId: 3,
      status: 1,
      qywxUserId: 'zhangsan',
      nickname: '张三',
      avatar: 'a.png',
      phone: '13800000000',
    };
    let adminQueried = false;
    const { svc, saved, tokens } = buildLoginService({
      staffRows: [staff],
      adminRows: [
        {
          id: 3,
          name: '张三',
          headImg: 'a.png',
          dealerName: '一号店',
          phone: '13800000000',
        },
      ],
    });
    const originFind = (svc as any).baseSysUserEntity.findOneBy;
    (svc as any).baseSysUserEntity.findOneBy = async (where: any) => {
      if (where.qywxUserId) adminQueried = true;
      return originFind(where);
    };

    const result: any = await svc.qywxLogin({ code: 'code-1' });
    expect(adminQueried).toBe(false);
    expect(saved).toEqual([]);
    expect(tokens).toEqual([{ id: 7 }]);
    expect(result).toMatchObject({
      token: 'staff-token',
      staffId: 7,
      adminId: 3,
      nickname: '张三',
      dealerName: '一号店',
    });
  });

  it('staff 未命中时按 admin.qywxUserId 找管理员及其 staff 行，并把 userid 落员工行', async () => {
    const staff = {
      id: 8,
      adminId: 4,
      status: 1,
      nickname: '员工',
      avatar: '',
      phone: '',
    };
    let adminIdQueried: any = null;
    const { svc, saved, tokens } = buildLoginService({
      staffRows: [staff],
      adminRows: [
        { id: 4, status: 1, isDeleted: 0, qywxUserId: 'zhangsan', name: '管理员四', dealerName: '二号店' },
      ],
    });
    const originFind = (svc as any).staffStaffEntity.findOneBy;
    const adminRow = { ...staff };
    delete (adminRow as any).qywxUserId;
    (svc as any).staffStaffEntity.findOneBy = async (where: any) => {
      if (where.adminId !== undefined && where.isDeleted !== undefined) {
        adminIdQueried = where;
        return adminRow;
      }
      return originFind(where);
    };

    const result: any = await svc.qywxLogin({ code: 'code-2' });
    expect(adminIdQueried).toEqual({ adminId: 4, isDeleted: 0 });
    expect(saved).toEqual([{ staffUserId: 8, userId: 'zhangsan' }]);
    expect(tokens).toEqual([{ id: 8 }]);
    expect(result.token).toBe('staff-token');
  });

  it('均未命中且无 mobile：返回 QYWX_NOT_BOUND 业务码 + bindToken，不签发 token', async () => {
    const { svc, tokens } = buildLoginService({
      staffRows: [],
      adminRows: [],
      mobile: null,
    });
    const result: any = await svc.qywxLogin({ code: 'code-3' });
    expect(result.code).toBe(QYWX_NOT_BOUND);
    expect(result.message).toContain('未绑定员工账号');
    expect(result.bindToken).toBe('bind-token-zhangsan-');
    expect(result.token).toBeUndefined();
    expect(tokens).toEqual([]);
  });

  it('命中禁用员工：抛禁用错误', async () => {
    const { svc } = buildLoginService({
      staffRows: [{ id: 9, adminId: 4, status: 0, qywxUserId: 'zhangsan' }],
    });
    await expect(svc.qywxLogin({ code: 'code-4' })).rejects.toThrow(
      '该账号已被禁用，请联系管理员'
    );
  });

  it('换取 userid 不可用：抛给调用方，由前端回落原登录（不签发 token）', async () => {
    const { svc, tokens } = buildLoginService({
      sessionError: new StaffQywxUnavailableError(),
    });
    await expect(svc.qywxLogin({ code: 'code-5' })).rejects.toThrow(
      StaffQywxUnavailableError
    );
    expect(tokens).toEqual([]);
  });

  it('未绑定 + 唯一手机号命中人员主档 → 经 provision 找到 admin 对应 staff 自动认领并签发', async () => {
    const person = { id: 20, name: '张三', phone: '13800138000' };
    const { svc, saved, tokens, binds, provisionCalls, staffRepo, adminRepo } =
      buildLoginService({
        staffRows: [{ id: 9, adminId: 5, status: 1, isDeleted: 0, phone: '' }],
        adminRows: [
          { id: 5, name: '张三', status: 1, isDeleted: 0, personId: null },
        ],
        mobile: '+86 138-0013-8000',
        resolvePersonByPhone: async () => ({
          person,
          reason: 'ok',
          personIds: [20],
        }),
        provisionResult: { adminId: 5, created: true, source: 'expert' },
      });

    const result: any = await svc.qywxLogin({ code: 'code-new' });
    expect(result.token).toBe('staff-token');
    expect(result.staffId).toBe(9);
    expect(tokens).toEqual([{ id: 9 }]);
    expect(provisionCalls).toEqual(['13800138000']);
    // 写回 staff_staff.qywxUserId + personId
    const row = staffRepo._rows.find((r: any) => r.id === 9);
    expect(row.qywxUserId).toBe('zhangsan');
    expect(row.personId).toBe(20);
    // 确保 base_sys_user.personId 已挂
    expect(adminRepo._rows.find((r: any) => r.id === 5).personId).toBe(20);
    // 写 phone 身份键（sourceTable=staff_staff, sourceId=9, verified）
    expect(binds).toEqual([
      {
        personId: 20,
        identityType: 'phone',
        identityValue: '13800138000',
        sourceTable: 'staff_staff',
        sourceId: 9,
        isPrimary: 1,
        verified: 1,
      },
    ]);
    expect(saved).toEqual([{ staffUserId: 9, userId: 'zhangsan' }]);
  });

  it('无 staff 行且 provision 无账号 → 新建占位 staff 行后签发', async () => {
    const person = { id: 21, name: '李四', phone: '13900139000' };
    const { svc, saved, provisionCalls, staffRepo } = buildLoginService({
      staffRows: [],
      adminRows: [],
      mobile: '13900139000',
      resolvePersonByPhone: async () => ({
        person,
        reason: 'ok',
        personIds: [21],
      }),
      provisionResult: null,
    });
    const result: any = await svc.qywxLogin({ code: 'code-placeholder' });
    expect(result.token).toBe('staff-token');
    expect(provisionCalls).toEqual(['13900139000']);
    const created = staffRepo._rows.find((r: any) => r.unionid === 'qywx-zhangsan');
    expect(created).toMatchObject({
      openid: '',
      unionid: 'qywx-zhangsan',
      phone: '13900139000',
      adminId: null,
      personId: 21,
      qywxUserId: 'zhangsan',
      status: 1,
      isDeleted: 0,
    });
    expect(saved).toEqual([{ staffUserId: created.id, userId: 'zhangsan' }]);
  });

  it('手机号命中 shared / 多 person → 不猜，保持 QYWX_NOT_BOUND + bindToken', async () => {
    for (const reason of ['shared', 'multi'] as const) {
      const { svc, binds, provisionCalls, saved } = buildLoginService({
        mobile: '13800138000',
        resolvePersonByPhone: async () => ({
          person: null,
          reason,
          personIds: reason === 'multi' ? [1, 2] : [1],
        }),
      });
      const result: any = await svc.qywxLogin({ code: 'code-x' });
      expect(result.code).toBe(QYWX_NOT_BOUND);
      expect(result.bindToken).toBe('bind-token-zhangsan-13800138000');
      expect(result.token).toBeUndefined();
      expect(binds).toEqual([]);
      expect(provisionCalls).toEqual([]);
      expect(saved).toEqual([]);
    }
  });

  it('wecom_userid 已绑定到其他 person → 冲突不覆盖，保持 QYWX_NOT_BOUND', async () => {
    const person = { id: 20, name: '张三' };
    const { svc, warns, binds, saved } = buildLoginService({
      mobile: '13800138000',
      resolvePersonByPhone: async () => ({
        person,
        reason: 'ok',
        personIds: [20],
      }),
      wecomPersonIds: [99],
    });
    const result: any = await svc.qywxLogin({ code: 'code-conflict' });
    expect(result.code).toBe(QYWX_NOT_BOUND);
    expect(result.bindToken).toBeTruthy();
    expect(binds).toEqual([]);
    expect(saved).toEqual([]);
    expect(warns.some(w => w.includes('已绑定其他人员主档 99'))).toBe(true);
  });

  it('person 下多条 staff_staff：取启用且最新并 warn', async () => {
    const person = { id: 20, name: '张三' };
    const { svc, warns, staffRepo } = buildLoginService({
      staffRows: [
        { id: 25, personId: 20, adminId: null, status: 1, isDeleted: 0 },
        { id: 30, personId: 20, adminId: null, status: 0, isDeleted: 0 },
        { id: 28, personId: 20, adminId: null, status: 1, isDeleted: 1 },
      ],
      mobile: '13800138000',
      resolvePersonByPhone: async () => ({
        person,
        reason: 'ok',
        personIds: [20],
      }),
    });
    const result: any = await svc.qywxLogin({ code: 'code-multi-staff' });
    expect(result.staffId).toBe(25);
    expect(warns.some(w => w.includes('命中多条 staff_staff'))).toBe(true);
    expect(staffRepo._rows.find((r: any) => r.id === 25).qywxUserId).toBe('zhangsan');
  });

  it('认领到的 staff 已禁用：抛禁用错误', async () => {
    const person = { id: 20, name: '张三' };
    const { svc } = buildLoginService({
      staffRows: [
        { id: 25, personId: 20, adminId: null, status: 0, isDeleted: 0 },
      ],
      mobile: '13800138000',
      resolvePersonByPhone: async () => ({
        person,
        reason: 'ok',
        personIds: [20],
      }),
    });
    await expect(svc.qywxLogin({ code: 'code-disabled' })).rejects.toThrow(
      '该账号已被禁用，请联系管理员'
    );
  });

  it('wxLoginWithBind 携带 qywxBindToken 时优先透传给 bindStaff；旧 qywxCode 兼容', async () => {
    const calls: any[] = [];
    const { svc } = buildLoginService({
      staffRows: [{ id: 7, unionid: 'o_real', status: 1, personId: 20 }],
    });
    (svc as any).staffQywxService.bindStaff = async (
      staffId: number,
      code?: string,
      bindToken?: string
    ) => {
      calls.push({ staffId, code, bindToken });
    };
    (svc as any).wxLoginToken = async () => ({ token: 'wx-token' });

    await svc.wxLoginWithBind(
      { unionid: 'o_real', openid: 'o_open' },
      'legacy-code',
      'bind-token'
    );
    expect(calls).toEqual([
      { staffId: 7, code: 'legacy-code', bindToken: 'bind-token' },
    ]);

    await svc.wxLoginWithBind({ unionid: 'o_real', openid: 'o_open' }, 'legacy-code');
    expect(calls[1]).toEqual({
      staffId: 7,
      code: 'legacy-code',
      bindToken: undefined,
    });
  });

  it('wxLoginToken 新建 staff 行时挂接 personId（ensureStaffPerson）', async () => {
    let ensuredStaff: any = null;
    const { svc, staffRepo } = buildLoginService({
      staffRows: [],
    });
    (svc as any).basePersonService.ensureStaffPerson = async (staff: any) => {
      ensuredStaff = staff;
      await staffRepo.update({ id: staff.id }, { personId: 88 });
      return 88;
    };
    await svc.wxLoginToken({
      unionid: 'o_brand_new',
      openid: 'o_open_new',
      nickName: '新人',
      avatarUrl: '',
      gender: 0,
    });
    const created = staffRepo._rows.find((r: any) => r.unionid === 'o_brand_new');
    expect(created).toBeTruthy();
    expect(ensuredStaff).toMatchObject({ id: created.id, unionid: 'o_brand_new' });
    expect(created.personId).toBe(88);
  });

  it('claimWecomIdentity：无手机号/无 person 命中/多 person/公用号分别返回对应 reason', async () => {
    // NO_MOBILE
    {
      const { svc } = buildLoginService({});
      await expect(svc.claimWecomIdentity('zhangsan', null)).resolves.toEqual({
        ok: false,
        reason: 'NO_MOBILE',
      });
      await expect(svc.claimWecomIdentity('zhangsan', '123')).resolves.toEqual({
        ok: false,
        reason: 'NO_MOBILE',
      });
    }
    // NO_PERSON_MATCH：not_found / inactive / invalid
    for (const reason of ['not_found', 'inactive', 'invalid'] as const) {
      const { svc } = buildLoginService({
        mobile: '13800138000',
        resolvePersonByPhone: async () => ({ person: null, reason }),
      });
      await expect(
        svc.claimWecomIdentity('zhangsan', '+86 138-0013-8000')
      ).resolves.toEqual({ ok: false, reason: 'NO_PERSON_MATCH' });
    }
    // MULTIPLE_PERSON
    {
      const { svc, binds, saved } = buildLoginService({
        mobile: '13800138000',
        resolvePersonByPhone: async () => ({
          person: null,
          reason: 'multi',
          personIds: [1, 2],
        }),
      });
      await expect(
        svc.claimWecomIdentity('zhangsan', '13800138000')
      ).resolves.toEqual({ ok: false, reason: 'MULTIPLE_PERSON' });
      expect(binds).toEqual([]);
      expect(saved).toEqual([]);
    }
    // SHARED_PHONE
    {
      const { svc, binds, saved, warns } = buildLoginService({
        mobile: '13800138000',
        resolvePersonByPhone: async () => ({
          person: null,
          reason: 'shared',
          personIds: [1],
        }),
      });
      await expect(
        svc.claimWecomIdentity('zhangsan', '13800138000')
      ).resolves.toEqual({ ok: false, reason: 'SHARED_PHONE' });
      expect(binds).toEqual([]);
      expect(saved).toEqual([]);
      expect(warns.some(w => w.includes('手机号命中 shared'))).toBe(true);
    }
  });

  it('claimWecomIdentity：wecom_userid 已绑他人 / 员工禁用 / 上游异常 / 成功', async () => {
    const person = { id: 20, name: '张三' };
    // WECOM_BOUND_OTHER
    {
      const { svc, binds, saved } = buildLoginService({
        mobile: '13800138000',
        resolvePersonByPhone: async () => ({
          person,
          reason: 'ok',
          personIds: [20],
        }),
        wecomPersonIds: [99],
      });
      await expect(
        svc.claimWecomIdentity('zhangsan', '13800138000')
      ).resolves.toEqual({ ok: false, reason: 'WECOM_BOUND_OTHER' });
      expect(binds).toEqual([]);
      expect(saved).toEqual([]);
    }
    // STAFF_DISABLED
    {
      const { svc, saved } = buildLoginService({
        staffRows: [{ id: 25, personId: 20, adminId: null, status: 0, isDeleted: 0 }],
        mobile: '13800138000',
        resolvePersonByPhone: async () => ({
          person,
          reason: 'ok',
          personIds: [20],
        }),
      });
      await expect(
        svc.claimWecomIdentity('zhangsan', '13800138000')
      ).resolves.toEqual({ ok: false, reason: 'STAFF_DISABLED' });
      expect(saved).toEqual([]);
    }
    // UPSTREAM_ERROR：人员主档查询抛错只记 warn 不向外抛
    {
      const { svc, warns } = buildLoginService({
        mobile: '13800138000',
        resolvePersonByPhone: async () => {
          throw new Error('db down');
        },
      });
      await expect(
        svc.claimWecomIdentity('zhangsan', '13800138000')
      ).resolves.toEqual({ ok: false, reason: 'UPSTREAM_ERROR' });
      expect(warns.some(w => w.includes('企业微信登录自动认领异常'))).toBe(true);
    }
    // 成功：返回 ok + staff，并写回 qywxUserId/personId、身份键与绑定
    {
      const { svc, saved, binds, staffRepo } = buildLoginService({
        staffRows: [{ id: 9, adminId: 5, status: 1, isDeleted: 0, phone: '' }],
        adminRows: [{ id: 5, name: '张三', status: 1, isDeleted: 0, personId: null }],
        mobile: '13800138000',
        resolvePersonByPhone: async () => ({
          person,
          reason: 'ok',
          personIds: [20],
        }),
        provisionResult: { adminId: 5, created: true },
      });
      const res: any = await svc.claimWecomIdentity(
        'zhangsan',
        '+86 138-0013-8000'
      );
      expect(res.ok).toBe(true);
      expect(res.staff.id).toBe(9);
      expect(staffRepo._rows.find((r: any) => r.id === 9)).toMatchObject({
        qywxUserId: 'zhangsan',
        personId: 20,
      });
      expect(saved).toEqual([{ staffUserId: 9, userId: 'zhangsan' }]);
      expect(binds.some((b: any) => b.identityType === 'phone')).toBe(true);
    }
  });
});

describe('企微授权入口开关与 /app/staff/login/qywx 失败体 oauthEnabled 透出', () => {
  beforeEach(() => {
    delete process.env.STAFF_QYWX_OAUTH_ENABLED;
  });

  it('oauthEnabled 开关读取：默认 false，env / 配置均可开启', () => {
    const { svc } = buildQywxService();
    expect(svc.isWecomOAuthEnabled()).toBe(false);
    for (const value of ['true', 'TRUE', '1', 'yes', 'on']) {
      process.env.STAFF_QYWX_OAUTH_ENABLED = value;
      expect(svc.isWecomOAuthEnabled()).toBe(true);
    }
    for (const value of ['false', '0', 'no', '']) {
      process.env.STAFF_QYWX_OAUTH_ENABLED = value;
      expect(svc.isWecomOAuthEnabled()).toBe(false);
    }
    process.env.STAFF_QYWX_OAUTH_ENABLED = 'false';
    (svc as any).qywxConfig = { oauthEnabled: true };
    expect(svc.isWecomOAuthEnabled()).toBe(true);
    process.env.STAFF_QYWX_OAUTH_ENABLED = 'true';
    (svc as any).qywxConfig = { oauthEnabled: false };
    expect(svc.isWecomOAuthEnabled()).toBe(false);
  });

  it('QYWX_NOT_BOUND 失败体 data 同时带 bindToken 与 oauthEnabled（默认 false）', async () => {
    const ctrl: any = new AppStaffLoginController();
    ctrl.staffLoginService = {
      qywxLogin: async () => ({
        code: QYWX_NOT_BOUND_CODE,
        message: '企业微信账号未绑定员工账号，请使用微信或账号密码登录',
        bindToken: 'bind-token',
      }),
    };
    ctrl.staffQywxService = { isWecomOAuthEnabled: () => false };
    const res: any = await ctrl.qywx({ code: 'c1' });
    expect(res.code).toBe(QYWX_NOT_BOUND_CODE);
    expect(res.data).toEqual({ bindToken: 'bind-token', oauthEnabled: false });
  });

  it('开关开启时 oauthEnabled=true；成功登录响应不含该字段', async () => {
    const ctrl: any = new AppStaffLoginController();
    ctrl.staffLoginService = {
      qywxLogin: async () => ({
        code: QYWX_NOT_BOUND_CODE,
        message: '未绑定',
        bindToken: 'bt',
      }),
    };
    ctrl.staffQywxService = { isWecomOAuthEnabled: () => true };
    const failRes: any = await ctrl.qywx({ code: 'c1' });
    expect(failRes.data).toEqual({ bindToken: 'bt', oauthEnabled: true });

    ctrl.staffLoginService = {
      qywxLogin: async () => ({ token: 'staff-token', staffId: 9 }),
    };
    const okRes: any = await ctrl.qywx({ code: 'c2' });
    expect(okRes.code).toBe(1000);
    expect(okRes.data).toEqual({ token: 'staff-token', staffId: 9 });
    expect(okRes.data.oauthEnabled).toBeUndefined();
  });
});

describe('员工票 payload 可选 qywxUserId', () => {
  const buildTicketService = (staffRow: any) => {
    const svc = new StaffTicketService();
    (svc as any).brandEntity = {
      findOneBy: async () => ({ id: 1, name: '罗丽芬' }),
    };
    (svc as any).staffStaffEntity = {
      findOneBy: async () => staffRow,
    };
    return svc;
  };
  const scope = {
    staffUserId: 7,
    adminId: 3,
    name: '张三',
    phone: '13800000000',
    dealerId: 2,
    dealerName: '一号店',
    isStore: true,
    dealerPath: [1, 2],
    roles: ['店长'],
    guideId: 0,
    expertId: 0,
    scopeType: 'STORE' as const,
    brandIds: [1],
  };

  it('员工行有 qywxUserId 时带入票并符合契约 schema', async () => {
    const svc = buildTicketService({ id: 7, qywxUserId: 'zhangsan' });
    const payload: any = await (svc as any).buildPayload(
      scope,
      { id: 1, name: '' },
      'app-mall',
      1700000000
    );
    expect(payload.staff.qywxUserId).toBe('zhangsan');
    expect(StaffTicketPayloadSchema.parse(payload)).toEqual(payload);
  });

  it('未绑定 qywxUserId 时不带该字段，旧票形状仍可解析', async () => {
    const svc = buildTicketService({ id: 7, qywxUserId: null });
    const payload: any = await (svc as any).buildPayload(
      { ...scope, guideId: undefined, expertId: undefined },
      { id: 1, name: '' },
      'app-mall',
      1700000000
    );
    expect('qywxUserId' in payload.staff).toBe(false);
    expect(StaffTicketPayloadSchema.parse(payload)).toEqual(payload);
  });

  it('员工行有 personId 时带入可选 staff.personExtId 并符合契约 schema', async () => {
    const svc = buildTicketService({
      id: 7,
      qywxUserId: 'zhangsan',
      personId: 42,
    });
    const payload: any = await (svc as any).buildPayload(
      scope,
      { id: 1, name: '' },
      'app-mall',
      1700000000
    );
    expect(payload.staff.personExtId).toBe(42);
    expect(StaffTicketPayloadSchema.parse(payload)).toEqual(payload);
  });

  it('未回填 personId 时不带 staff.personExtId，旧票形状仍可解析', async () => {
    const svc = buildTicketService({ id: 7, qywxUserId: null, personId: null });
    const payload: any = await (svc as any).buildPayload(
      scope,
      { id: 1, name: '' },
      'app-mall',
      1700000000
    );
    expect('personExtId' in payload.staff).toBe(false);
    expect(StaffTicketPayloadSchema.parse(payload)).toEqual(payload);
    // 旧端发出的无 personExtId 票体（不含 qywxUserId）仍应通过校验
    const legacy = {
      ...payload,
      staff: {
        extId: payload.staff.extId,
        adminExtId: payload.staff.adminExtId,
        name: payload.staff.name,
        phone: payload.staff.phone,
      },
    };
    expect(StaffTicketPayloadSchema.parse(legacy)).toEqual(legacy);
  });
});
