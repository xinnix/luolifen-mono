import 'reflect-metadata';
import axios from 'axios';
import { CoolCommException } from '@cool-midway/core';
import {
  StaffQywxService,
  QYWX_NOT_BOUND,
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
import { computeOpenSign } from '../src/modules/mall/service/sign';
import { isStaging } from '../src/comm/env';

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
  } = {}
) => {
  const warns: string[] = [];
  const infos: string[] = [];
  const updates: any[] = [];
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
  (svc as any).staffStaffEntity = {
    update: async (cond: any, data: any) => {
      updates.push({ cond, data });
    },
  };
  return { svc, warns, infos, updates };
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

describe('企业微信登录 userid 映射优先级', () => {
  const buildLoginService = (opts: {
    staffByQywx?: any;
    staffByAdmin?: any;
    adminByQywx?: any;
    adminById?: any;
    staffById?: any;
  }) => {
    const saved: any[] = [];
    const tokens: any[] = [];
    const svc = new StaffLoginService();
    (svc as any).staffQywxService = {
      code2UserId: async () => 'zhangsan',
      saveStaffQywxUserId: async (staffUserId: number, userId: string) => {
        saved.push({ staffUserId, userId });
      },
      bindStaff: async () => undefined,
    };
    (svc as any).staffStaffEntity = {
      findOneBy: async (where: any) => {
        if (where.qywxUserId) return opts.staffByQywx ?? null;
        if (where.adminId !== undefined) return opts.staffByAdmin ?? null;
        if (where.id === 7) return opts.staffById ?? null;
        return null;
      },
    };
    (svc as any).baseSysUserEntity = {
      findOneBy: async (where: any) => {
        if (where.qywxUserId) return opts.adminByQywx ?? null;
        if (where.id === 3) return opts.adminById ?? null;
        return null;
      },
    };
    (svc as any).token = async (info: any) => {
      tokens.push(info);
      return {
        token: 'staff-token',
        refreshToken: 'refresh-token',
        expire: 100,
        refreshExpire: 200,
      };
    };
    return { svc, saved, tokens };
  };

  it('先按 staff.qywxUserId 命中：直接签发，不查管理员绑定', async () => {
    const staff = {
      id: 7,
      adminId: 3,
      status: 1,
      nickname: '张三',
      avatar: 'a.png',
      phone: '13800000000',
    };
    let adminQueried = false;
    const { svc, saved, tokens } = buildLoginService({
      staffByQywx: staff,
      adminById: {
        id: 3,
        name: '张三',
        headImg: 'a.png',
        dealerName: '一号店',
        phone: '13800000000',
      },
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
      staffByQywx: null,
      adminByQywx: { id: 4, status: 1 },
      staffByAdmin: staff,
      adminById: { id: 4, name: '管理员四', dealerName: '二号店' },
    });
    const originFind = (svc as any).staffStaffEntity.findOneBy;
    (svc as any).staffStaffEntity.findOneBy = async (where: any) => {
      if (where.adminId !== undefined) adminIdQueried = where;
      return originFind(where);
    };

    const result: any = await svc.qywxLogin({ code: 'code-2' });
    expect(adminIdQueried).toEqual({ adminId: 4, isDeleted: 0 });
    expect(saved).toEqual([{ staffUserId: 8, userId: 'zhangsan' }]);
    expect(tokens).toEqual([{ id: 8 }]);
    expect(result.token).toBe('staff-token');
  });

  it('均未命中：返回 QYWX_NOT_BOUND 业务码，不签发 token', async () => {
    const { svc, tokens } = buildLoginService({
      staffByQywx: null,
      adminByQywx: null,
    });
    const result: any = await svc.qywxLogin({ code: 'code-3' });
    expect(result.code).toBe(QYWX_NOT_BOUND);
    expect(result.message).toContain('未绑定员工账号');
    expect(result.token).toBeUndefined();
    expect(tokens).toEqual([]);
  });

  it('命中禁用员工：抛禁用错误', async () => {
    const { svc } = buildLoginService({
      staffByQywx: { id: 9, adminId: 4, status: 0 },
    });
    await expect(svc.qywxLogin({ code: 'code-4' })).rejects.toThrow(
      '该账号已被禁用，请联系管理员'
    );
  });

  it('换取 userid 不可用：抛给调用方，由前端回落原登录（不签发 token）', async () => {
    const { svc, tokens } = buildLoginService({});
    (svc as any).staffQywxService.code2UserId = async () => {
      throw new StaffQywxUnavailableError();
    };
    await expect(svc.qywxLogin({ code: 'code-5' })).rejects.toThrow(
      StaffQywxUnavailableError
    );
    expect(tokens).toEqual([]);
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
