import axios from 'axios';
import { StaffQywxService, QYWX_NOT_BOUND } from '../src/modules/staff/service/qywx';
import { StaffLoginService } from '../src/modules/staff/service/login';
import { StaffTicketService } from '../src/modules/staff/service/ticket';
import { StaffTicketPayloadSchema } from '../src/modules/mall/open_mall_contract';

/**
 * 员工端企业微信登录守护（2026-12-21）：
 * 1. jscode2session 响应解析与错误分支；
 * 2. userid 映射优先级（staff.qywxUserId -> admin.qywxUserId -> 其 staff 行 -> QYWX_NOT_BOUND）；
 * 3. qywxCode 顺手绑定失败不影响正常登录；
 * 4. 员工票 payload 可选带 qywxUserId，并通过两仓契约 schema。
 * 直连实例化 + mock 注入（同 staff_ticket_log.spec 惯例），不连库不连企微。
 */

const buildQywxService = (opts: { corpConfig?: any; token?: string } = {}) => {
  const warns: string[] = [];
  const updates: any[] = [];
  const svc = new StaffQywxService();
  (svc as any).config = {
    wx: { work: { corpId: 'corp-id', secret: 'corp-secret' } },
  };
  if (opts.corpConfig === undefined) {
    (svc as any).getCorpConfig = async () => ({
      corpId: 'corp-id',
      secret: 'corp-secret',
    });
  } else {
    (svc as any).getCorpConfig = async () => opts.corpConfig;
  }
  if (opts.token !== undefined) {
    (svc as any).getAccessToken = async () => opts.token;
  }
  (svc as any).logger = {
    warn: (msg: string) => warns.push(String(msg)),
    info: () => undefined,
    error: () => undefined,
  };
  (svc as any).staffStaffEntity = {
    update: async (cond: any, data: any) => {
      updates.push({ cond, data });
    },
  };
  return { svc, warns, updates };
};

describe('jscode2session 响应解析', () => {
  it('成功返回 userid（不是 openid）', () => {
    const { svc } = buildQywxService();
    expect(
      svc.parseJscode2Session({
        corpid: 'corp-id',
        userid: 'zhangsan',
        session_key: 'sk',
      })
    ).toBe('zhangsan');
  });

  it('errcode 非 0 抛含 errmsg 的错误', () => {
    const { svc } = buildQywxService();
    expect(() =>
      svc.parseJscode2Session({ errcode: 40029, errmsg: 'invalid code' })
    ).toThrow('invalid code');
  });

  it('缺少 userid 抛明确错误', () => {
    const { svc } = buildQywxService();
    expect(() => svc.parseJscode2Session({ corpid: 'corp-id' })).toThrow(
      '获取企业微信身份失败'
    );
  });

  it('gettoken 失败解析', () => {
    const { svc } = buildQywxService();
    expect(() =>
      svc.parseAccessToken({ errcode: 40013, errmsg: 'invalid corpid' })
    ).toThrow('invalid corpid');
    expect(svc.parseAccessToken({ access_token: 'tk' })).toBe('tk');
  });
});

describe('code2UserId 与短期缓存', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('首次调 jscode2session，同一 code 第二次命中缓存不再请求', async () => {
    const { svc } = buildQywxService({ token: 'tk' });
    const getSpy = jest.spyOn(axios, 'get').mockResolvedValue({
      data: { corpid: 'corp-id', userid: 'zhangsan', session_key: 'sk' },
    } as any);

    await expect(svc.code2UserId('code-1')).resolves.toBe('zhangsan');
    await expect(svc.code2UserId('code-1')).resolves.toBe('zhangsan');

    expect(getSpy).toHaveBeenCalledTimes(1);
    const [url, cfg] = getSpy.mock.calls[0] as any[];
    expect(url).toContain('/cgi-bin/miniprogram/jscode2session');
    expect(cfg.params).toMatchObject({
      access_token: 'tk',
      js_code: 'code-1',
      grant_type: 'authorization_code',
    });
  });

  it('未配置企微 corpId/secret 时抛明确错误', async () => {
    const { svc } = buildQywxService({ corpConfig: null });
    await expect(svc.code2UserId('code-1')).rejects.toThrow(
      '企业微信登录未配置'
    );
  });

  it('bindStaff 换 userid 失败只记 warn，不向外抛（不影响正常登录）', async () => {
    const { svc, warns } = buildQywxService({ token: 'tk' });
    jest.spyOn(axios, 'get').mockRejectedValue(new Error('network down'));
    await expect(svc.bindStaff(8, 'bad-code')).resolves.toBeUndefined();
    expect(warns).toHaveLength(1);
    expect(warns[0]).toContain('员工 8 绑定企业微信失败');
  });

  it('bindStaff 成功后写入员工行 qywxUserId', async () => {
    const { svc, updates } = buildQywxService({ token: 'tk' });
    jest.spyOn(axios, 'get').mockResolvedValue({
      data: { corpid: 'corp-id', userid: 'lisi', session_key: 'sk' },
    } as any);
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
});
