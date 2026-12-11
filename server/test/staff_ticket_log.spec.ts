import { StaffTicketService } from '../src/modules/staff/service/ticket';

/**
 * 员工票签发失败日志守护（2026-12-11 生产加固）：
 * 五个失败分支（限流/账号不可用/未配置凭据/品牌未授权/未配置地址）必须
 * 落结构化 logger.warn（含 staffUserId 与 reason 键），throw 行为与文案不变。
 * 直连实例化 + mock 注入（同 open_mall_contract.spec 惯例），不连库。
 */

const buildService = (opts: {
  scope?: any | null;
  credentialRows?: any[];
  rateLimitHits?: number[];
}) => {
  const warns: string[] = [];
  const svc = new StaffTicketService();
  (svc as any).ctx = { staff: { id: 5 } };
  (svc as any).logger = {
    warn: (msg: string) => warns.push(String(msg)),
    info: () => undefined,
    error: () => undefined,
  };
  (svc as any).staffScopeService = {
    resolveByStaffUserId: async () => (opts.scope === undefined ? null : opts.scope),
  };
  (svc as any).credentialEntity = { find: async () => opts.credentialRows || [] };
  (svc as any).brandConfEntity = { findOneBy: async () => null };
  (svc as any).issuerCache = null;
  if (opts.rateLimitHits) {
    (svc as any).rateLimit = new Map([[5, opts.rateLimitHits]]);
  }
  return { svc, warns };
};

describe('员工票签发失败分支日志守护', () => {
  it('限流分支:warn 含 staffUserId 与 RATE_LIMITED,文案不变', async () => {
    const { svc, warns } = buildService({
      rateLimitHits: Array.from({ length: 10 }, () => Date.now()),
    });
    await expect(svc.issue()).rejects.toThrow('签发过于频繁,请稍后再试');
    expect(warns).toHaveLength(1);
    expect(warns[0]).toContain('staffUserId=5');
    expect(warns[0]).toContain('RATE_LIMITED');
  });

  it('账号不可用分支:warn 含 ACCOUNT_UNAVAILABLE,文案不变', async () => {
    const { svc, warns } = buildService({ scope: null });
    await expect(svc.issue()).rejects.toThrow('账号不可用,请联系管理员');
    expect(warns).toHaveLength(1);
    expect(warns[0]).toContain('staffUserId=5');
    expect(warns[0]).toContain('ACCOUNT_UNAVAILABLE');
  });

  it('未配置凭据分支:warn 含 CREDENTIAL_NOT_CONFIGURED,文案不变', async () => {
    const { svc, warns } = buildService({ scope: { brandIds: [1] } });
    await expect(svc.issue()).rejects.toThrow('未配置美丽俱乐部凭据,无法签发');
    expect(warns).toHaveLength(1);
    expect(warns[0]).toContain('staffUserId=5');
    expect(warns[0]).toContain('CREDENTIAL_NOT_CONFIGURED');
  });

  it('品牌未授权分支:warn 含 BRAND_NOT_AUTHORIZED 与员工品牌,文案不变', async () => {
    const { svc, warns } = buildService({
      scope: { brandIds: [99] },
      credentialRows: [
        { appId: 'app', appSecret: 's', brandIds: ['1'], scopes: ['staff:ticket'] },
      ],
    });
    await expect(svc.issue()).rejects.toThrow('品牌未授权,无法签发');
    expect(warns).toHaveLength(1);
    expect(warns[0]).toContain('BRAND_NOT_AUTHORIZED');
    expect(warns[0]).toContain('99');
  });

  it('未配置地址分支:warn 含 MALL_BASE_URL_MISSING 与品牌号,文案不变', async () => {
    const { svc, warns } = buildService({
      scope: { brandIds: [1] },
      credentialRows: [
        { appId: 'app', appSecret: 's', brandIds: ['*'], scopes: ['staff:ticket'] },
      ],
    });
    await expect(svc.issue()).rejects.toThrow('品牌 1 未配置美丽俱乐部地址');
    expect(warns).toHaveLength(1);
    expect(warns[0]).toContain('MALL_BASE_URL_MISSING');
    expect(warns[0]).toContain('品牌1');
  });
});
