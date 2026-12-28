import 'reflect-metadata';
import { getClassMetadata, WEB_ROUTER_KEY } from '@midwayjs/core';
import {
  CLAIM_FAILURE_MESSAGES,
  QYWX_OAUTH_CALLBACK_PATH,
  STATE_FAILURE_MESSAGES,
  StaffQywxOAuthService,
  escapeHtml,
  renderOAuthFailurePage,
  renderOAuthSuccessPage,
} from '../src/modules/staff/service/qywx_oauth';
import {
  WecomApiError,
  WecomNotConfiguredError,
  WecomOAuthConsentRequiredError,
} from '../src/modules/staff/service/wecom_client';
import { AppStaffLoginController } from '../src/modules/staff/controller/app/login';

const ENV_KEYS = [
  'STAFF_OAUTH_PUBLIC_URL',
  'APP_BASE_URL',
  'STAFF_OAUTH_STATE_SECRET',
];

function clearEnv() {
  for (const k of ENV_KEYS) {
    delete process.env[k];
  }
}

function makeCtx(headers: Record<string, string> = {}) {
  const resHeaders: Record<string, string> = {};
  const ctx: any = {
    headers,
    protocol: 'http',
    host: headers.host || '',
    status: 200,
    type: '',
    body: undefined,
    redirectedTo: null as string | null,
    resHeaders,
    get: (name: string) => headers[name.toLowerCase()] || '',
    set: (name: string, val: string) => {
      resHeaders[name.toLowerCase()] = val;
    },
    redirect: (url: string) => {
      ctx.redirectedTo = url;
    },
  };
  return ctx;
}

function buildService(
  opts: {
    groupWecomService?: any;
    staffLoginService?: any;
    midwayCache?: any;
    jwtSecret?: string;
  } = {}
) {
  const warns: string[] = [];
  const infos: string[] = [];
  const errors: string[] = [];
  const svc = new StaffQywxOAuthService();
  (svc as any).groupWecomService = opts.groupWecomService ?? {
    buildOAuthUrl: jest.fn(
      async (redirectUri: string, state: string) =>
        `https://open.weixin.qq.com/connect/oauth2/authorize?redirect_uri=${encodeURIComponent(
          redirectUri
        )}&state=${encodeURIComponent(state)}`
    ),
    getOAuthUser: jest.fn(async () => ({
      userid: 'zhangsan',
      mobile: '13800138000',
      name: '张三',
    })),
  };
  (svc as any).staffLoginService = opts.staffLoginService ?? {
    claimWecomIdentity: jest.fn(async () => ({
      ok: true,
      personId: 20,
      staff: { id: 9 },
      matchedBy: 'phone',
    })),
  };
  (svc as any).midwayCache = opts.midwayCache;
  (svc as any).jwtConfig = { secret: opts.jwtSecret ?? 'test-jwt-secret' };
  (svc as any).logger = {
    warn: (m: string) => warns.push(String(m)),
    info: (m: string) => infos.push(String(m)),
    error: (m: string) => errors.push(String(m)),
  };
  return { svc, warns, infos, errors };
}

beforeEach(() => {
  clearEnv();
});

afterAll(() => {
  clearEnv();
});

describe('StaffQywxOAuthService start 与对外基址解析', () => {
  it('优先使用 STAFF_OAUTH_PUBLIC_URL（含 /api 反代前缀）并 302 跳转企微授权页', async () => {
    process.env.STAFF_OAUTH_PUBLIC_URL = 'https://yima.classmaster.cn/api/';
    const { svc } = buildService();
    const ctx = makeCtx({ host: 'internal:8001' });

    await svc.handleStart(ctx);

    expect(ctx.status).toBe(302);
    expect(ctx.resHeaders['cache-control']).toBe('no-store');
    expect(ctx.resHeaders['referrer-policy']).toBe('no-referrer');
    expect(ctx.redirectedTo).toContain(
      encodeURIComponent(
        `https://yima.classmaster.cn/api${QYWX_OAUTH_CALLBACK_PATH}`
      )
    );
  });

  it('无 STAFF_OAUTH_PUBLIC_URL 时依次回落 APP_BASE_URL → 反代请求头', async () => {
    const { svc } = buildService();
    process.env.APP_BASE_URL = 'https://yima.luolifen.cn/';
    expect(svc.resolvePublicBaseUrl(makeCtx())).toBe('https://yima.luolifen.cn');

    delete process.env.APP_BASE_URL;
    expect(
      svc.resolvePublicBaseUrl(
        makeCtx({
          'x-forwarded-proto': 'https',
          'x-forwarded-host': 'proxy.luolifen.cn',
        })
      )
    ).toBe('https://proxy.luolifen.cn');
  });

  it('企微未配置返回 503 中文失败页；其他异常返回 500 中文失败页', async () => {
    process.env.STAFF_OAUTH_PUBLIC_URL = 'https://yima.classmaster.cn/api';
    const { svc } = buildService({
      groupWecomService: {
        buildOAuthUrl: jest.fn(async () => {
          throw new WecomNotConfiguredError();
        }),
      },
    });
    const ctx503 = makeCtx();
    await svc.handleStart(ctx503);
    expect(ctx503.status).toBe(503);
    expect(ctx503.type).toBe('text/html; charset=utf-8');
    expect(ctx503.body).toContain('企业微信授权未配置');
    expect(ctx503.body).not.toContain('setTimeout(goBack');

    const { svc: svc500 } = buildService({
      groupWecomService: {
        buildOAuthUrl: jest.fn(async () => {
          throw new Error('boom');
        }),
      },
    });
    const ctx500 = makeCtx();
    await svc500.handleStart(ctx500);
    expect(ctx500.status).toBe(500);
    expect(ctx500.body).toContain('授权页暂时无法访问');
  });
});

describe('StaffQywxOAuthService state 签发、验签、过期与防重放', () => {
  it('优先使用 midwayCache 防重放，同一 state 第二次返回 STATE_REPLAYED', async () => {
    const store = new Map<string, any>();
    const midwayCache = {
      get: jest.fn(async (k: string) => store.get(k)),
      set: jest.fn(async (k: string, v: any) => {
        store.set(k, v);
      }),
    };
    const { svc, warns } = buildService({ midwayCache });
    const state = svc.createState();

    const first = await svc.verifyAndConsumeState(state);
    expect(first.ok).toBe(true);
    expect(midwayCache.set).toHaveBeenCalledTimes(1);
    expect(warns).toHaveLength(0);

    const second = await svc.verifyAndConsumeState(state);
    expect(second).toMatchObject({ ok: false, reason: 'STATE_REPLAYED' });
  });

  it('无 midwayCache 时回落进程内 Map 并记 warn，同样防重放', async () => {
    const { svc, warns } = buildService();
    const state = svc.createState();

    const first = await svc.verifyAndConsumeState(state);
    expect(first.ok).toBe(true);
    expect(warns.some(w => w.includes('回落进程内 Map'))).toBe(true);

    const second = await svc.verifyAndConsumeState(state);
    expect(second).toMatchObject({ ok: false, reason: 'STATE_REPLAYED' });
  });

  it('篡改、换密钥、过期 state 分别返回 STATE_INVALID / STATE_EXPIRED', async () => {
    process.env.STAFF_OAUTH_STATE_SECRET = 'secret-one';
    const { svc } = buildService();
    const now = 1_700_000_000_000;
    const state = svc.createState(now);

    expect(svc.verifyState(`${state}x`, now)).toMatchObject({
      ok: false,
      reason: 'STATE_INVALID',
    });
    expect(svc.verifyState('not-a-state', now)).toMatchObject({
      ok: false,
      reason: 'STATE_INVALID',
    });
    expect(svc.verifyState(state, now + 601 * 1000)).toMatchObject({
      ok: false,
      reason: 'STATE_EXPIRED',
    });

    process.env.STAFF_OAUTH_STATE_SECRET = 'secret-two';
    expect(svc.verifyState(state, now)).toMatchObject({
      ok: false,
      reason: 'STATE_INVALID',
    });
  });
});

describe('StaffQywxOAuthService callback 完整流程与失败分支', () => {
  it('成功：调 getOAuthUser → claimWecomIdentity → 渲染成功页（含 jweixin 与 800ms 自动返回）', async () => {
    const store = new Map<string, any>();
    const midwayCache = {
      get: async (k: string) => store.get(k),
      set: async (k: string, v: any) => store.set(k, v),
    };
    const { svc, infos, warns } = buildService({ midwayCache });
    const state = svc.createState();
    const ctx = makeCtx();

    await svc.handleCallback(ctx, 'secret-oauth-code-999', state);

    expect(ctx.status).toBe(200);
    expect(ctx.type).toBe('text/html; charset=utf-8');
    expect(ctx.resHeaders['cache-control']).toBe('no-store');
    expect(ctx.body).toContain('授权成功');
    expect(ctx.body).toContain('https://res.wx.qq.com/open/js/jweixin-1.6.0.js');
    expect(ctx.body).toContain('wx.miniProgram.navigateBack');
    expect(ctx.body).toContain('setTimeout(goBack, 800)');
    expect(ctx.body).toContain('返回员工端');
    expect((svc as any).staffLoginService.claimWecomIdentity).toHaveBeenCalledWith(
      'zhangsan',
      '13800138000'
    );
    // 严禁把 code 写日志
    expect([...infos, ...warns].join('\n')).not.toContain('secret-oauth-code-999');

    // 重放同一 state 被拒绝
    const ctxReplay = makeCtx();
    await svc.handleCallback(ctxReplay, 'another-code', state);
    expect(ctxReplay.status).toBe(400);
    expect(ctxReplay.body).toContain(STATE_FAILURE_MESSAGES.STATE_REPLAYED);
  });

  it('缺少 code / state 无效 → 400 中文失败页', async () => {
    const { svc } = buildService();
    const ctxBadState = makeCtx();
    await svc.handleCallback(ctxBadState, 'c1', 'bad.state');
    expect(ctxBadState.status).toBe(400);
    expect(ctxBadState.body).toContain(STATE_FAILURE_MESSAGES.STATE_INVALID);

    const ctxNoCode = makeCtx();
    await svc.handleCallback(ctxNoCode, '   ', svc.createState());
    expect(ctxNoCode.status).toBe(400);
    expect(ctxNoCode.body).toContain('缺少授权参数');
  });

  it('getOAuthUser 缺 user_ticket / API 报错 / 无手机号 → 200 中文失败页且不泄露 code', async () => {
    // 缺 user_ticket
    {
      const { svc, warns } = buildService({
        groupWecomService: {
          getOAuthUser: jest.fn(async () => {
            throw new WecomOAuthConsentRequiredError();
          }),
        },
      });
      const ctx = makeCtx();
      await svc.handleCallback(ctx, 'secret-code-1', svc.createState());
      expect(ctx.status).toBe(200);
      expect(ctx.body).toContain('未获得手机号授权');
      expect(ctx.body).not.toContain('setTimeout(goBack');
      expect(warns.join('\n')).not.toContain('secret-code-1');
    }
    // WecomApiError
    {
      const { svc, warns } = buildService({
        groupWecomService: {
          getOAuthUser: jest.fn(async () => {
            throw new WecomApiError(40029, 'invalid code');
          }),
        },
      });
      const ctx = makeCtx();
      await svc.handleCallback(ctx, 'secret-code-2', svc.createState());
      expect(ctx.status).toBe(200);
      expect(ctx.body).toContain('授权 code 无效或已使用');
      expect(warns.join('\n')).not.toContain('secret-code-2');
    }
    // 无有效手机号
    {
      const { svc } = buildService({
        groupWecomService: {
          getOAuthUser: jest.fn(async () => ({ userid: 'zhangsan' })),
        },
      });
      const ctx = makeCtx();
      await svc.handleCallback(ctx, 'secret-code-3', svc.createState());
      expect(ctx.status).toBe(200);
      expect(ctx.body).toContain(CLAIM_FAILURE_MESSAGES.NO_MOBILE);
    }
  });

  it.each([
    'NO_PERSON_MATCH',
    'MULTIPLE_PERSON',
    'SHARED_PHONE',
    'WECOM_BOUND_OTHER',
    'STAFF_DISABLED',
    'CONFLICT',
    'UPSTREAM_ERROR',
  ] as const)('claimWecomIdentity 失败 reason=%s 渲染对应中文失败页且不自动返回', async reason => {
    const { svc } = buildService({
      staffLoginService: {
        claimWecomIdentity: jest.fn(async () => ({ ok: false, reason })),
      },
    });
    const ctx = makeCtx();
    await svc.handleCallback(ctx, 'code-ok', svc.createState());
    expect(ctx.status).toBe(200);
    expect(ctx.body).toContain(CLAIM_FAILURE_MESSAGES[reason]);
    expect(ctx.body).not.toContain('setTimeout(goBack');
  });

  it('XSS 转义：escapeHtml 与 renderOAuthFailurePage 转义所有特殊字符', () => {
    const payload = `<script>alert("xss"&'1')</script>`;
    expect(escapeHtml(payload)).toBe(
      '&lt;script&gt;alert(&quot;xss&quot;&amp;&#39;1&#39;)&lt;/script&gt;'
    );
    const html = renderOAuthFailurePage(payload);
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('&lt;script&gt;alert');
    expect(renderOAuthSuccessPage()).toContain('setTimeout(goBack, 800)');
  });
});

describe('AppStaffLoginController OAuth 路由注册', () => {
  it('注册 GET /qywx-oauth/start 与 GET /qywx-oauth/callback 并委托 StaffQywxOAuthService', async () => {
    const meta = (getClassMetadata(WEB_ROUTER_KEY, AppStaffLoginController) ||
      []) as any[];
    const routes = meta.map(r => ({
      method: r.method,
      path: r.path,
      requestMethod: r.requestMethod,
    }));
    expect(routes).toEqual(
      expect.arrayContaining([
        {
          method: 'qywxOAuthStart',
          path: '/qywx-oauth/start',
          requestMethod: 'get',
        },
        {
          method: 'qywxOAuthCallback',
          path: '/qywx-oauth/callback',
          requestMethod: 'get',
        },
      ])
    );

    const ctrl: any = new AppStaffLoginController();
    const ctx = makeCtx();
    ctrl.ctx = ctx;
    ctrl.staffQywxOAuthService = {
      handleStart: jest.fn(async () => undefined),
      handleCallback: jest.fn(async () => undefined),
    };

    const startRet = await ctrl.qywxOAuthStart();
    expect(startRet).toBeUndefined();
    expect(ctrl.staffQywxOAuthService.handleStart).toHaveBeenCalledWith(ctx);

    const cbRet = await ctrl.qywxOAuthCallback('c1', 's1');
    expect(cbRet).toBeUndefined();
    expect(ctrl.staffQywxOAuthService.handleCallback).toHaveBeenCalledWith(
      ctx,
      'c1',
      's1'
    );
  });
});
