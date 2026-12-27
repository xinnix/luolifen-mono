import 'reflect-metadata';
import axios from 'axios';
import * as jwt from 'jsonwebtoken';
import { getClassMetadata, WEB_ROUTER_KEY } from '@midwayjs/core';
import {
  QYWX_BIND_TOKEN_PURPOSE,
  StaffQywxService,
  StaffQywxUnavailableError,
} from '../src/modules/staff/service/qywx';
import {
  QYWX_OAUTH_CALLBACK_PATH,
  QYWX_OAUTH_FAILURE_MESSAGES,
  QYWX_OAUTH_STATE_PURPOSE,
  QYWX_OAUTH_STATE_TTL_SECONDS,
  StaffQywxOAuthService,
  escapeHtml,
} from '../src/modules/staff/service/qywx_oauth';
import { QYWX_NOT_BOUND } from '../src/modules/staff/service/qywx';
import { AppStaffLoginController } from '../src/modules/staff/controller/app/login';
import { computeOpenSign } from '../src/modules/mall/service/sign';

jest.mock('axios', () => ({
  __esModule: true,
  default: { post: jest.fn(), get: jest.fn() },
}));

const mockedPost = axios.post as jest.Mock;
const SECRET = 'test-staff-secret';
const BASE_URL = 'https://yima.luolifen.cn';

/**
 * 员工端企微 OAuth2 授权页守护（批 B）：
 * 1. start：bindToken 有效/无效/过期、对外基址缺失、meiliclub 失败；
 * 2. callback：成功自动返回页、userid 不一致、state 篡改/过期/重放/用途不符、
 *    缺 code、上游失败、claim 各失败 reason 文案、不自动返回、不泄露内部细节；
 * 3. StaffQywxService wecomOAuthUrl/wecomOAuthUser 签名外呼与解析；
 * 4. oauthEnabled 开关读取与 /app/staff/login/qywx 失败体透出；
 * 5. controller HTML/302 落 ctx 与路由元数据。
 * 直连实例化 + mock 注入（同 staff_qywx.spec 惯例），不连库不连企微。
 */

const buildQywx = (opts: { credentials?: any[]; brandConfs?: any[] } = {}) => {
  const warns: string[] = [];
  const qywx = new StaffQywxService();
  (qywx as any).credentialEntity = {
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
  (qywx as any).brandConfEntity = {
    find: async () =>
      opts.brandConfs ?? [
        { brandId: 1, mallBaseUrl: 'https://mall.example.com/' },
      ],
  };
  (qywx as any).logger = {
    warn: (msg: string) => warns.push(String(msg)),
    info: () => undefined,
    error: () => undefined,
  };
  (qywx as any).staffStaffEntity = { findOneBy: async () => null, update: async () => undefined };
  (qywx as any).jwtConfig = { secret: SECRET };
  return { qywx, warns };
};

const buildOAuth = (
  opts: {
    oauthUrl?: (...args: any[]) => any;
    baseUrl?: string;
    oauthUser?: (...args: any[]) => any;
    claim?: (...args: any[]) => any;
  } = {}
) => {
  const warns: string[] = [];
  const errors: string[] = [];
  const qywx = new StaffQywxService();
  (qywx as any).jwtConfig = { secret: SECRET };
  (qywx as any).logger = { warn: () => undefined, info: () => undefined, error: () => undefined };
  (qywx as any).getWecomOAuthBaseUrl = () =>
    opts.baseUrl !== undefined ? opts.baseUrl : BASE_URL;
  const wecomOAuthUrl = jest.fn(
    opts.oauthUrl ??
      (async () => ({ url: 'https://open.weixin.qq.com/oauth?state=x' }))
  );
  (qywx as any).wecomOAuthUrl = wecomOAuthUrl;
  const wecomOAuthUser = jest.fn(
    opts.oauthUser ??
      (async () => ({
        userId: 'zhangsan',
        mobile: '13800138000',
        name: '张三',
      }))
  );
  (qywx as any).wecomOAuthUser = wecomOAuthUser;
  const claimWecomIdentity = jest.fn(
    opts.claim ?? (async () => ({ ok: true, staff: { id: 9 } }))
  );
  const oauth = new StaffQywxOAuthService();
  (oauth as any).staffQywxService = qywx;
  (oauth as any).staffLoginService = { claimWecomIdentity };
  (oauth as any).jwtConfig = { secret: SECRET };
  (oauth as any).logger = {
    warn: (msg: string) => warns.push(String(msg)),
    error: (msg: string) => errors.push(String(msg)),
    info: () => undefined,
  };
  return { oauth, qywx, wecomOAuthUrl, wecomOAuthUser, claimWecomIdentity, warns, errors };
};

beforeEach(() => {
  mockedPost.mockReset();
  delete process.env.STAFF_QYWX_OAUTH_ENABLED;
  delete process.env.APP_BASE_URL;
  delete process.env.SERVER_URL;
});

describe('start：bindToken 校验与授权跳转', () => {
  it('有效 bindToken → 生成一次性 state 并 302 到 meiliclub 返回的授权地址', async () => {
    const { oauth, qywx, wecomOAuthUrl } = buildOAuth();
    const bindToken = qywx.createBindToken('zhangsan', '13800138000');

    const res = await oauth.start(bindToken);
    expect(res.status).toBe(302);
    expect(res.location).toBe('https://open.weixin.qq.com/oauth?state=x');
    expect(res.html).toBeUndefined();

    expect(wecomOAuthUrl).toHaveBeenCalledTimes(1);
    const arg = wecomOAuthUrl.mock.calls[0][0];
    expect(arg.redirectUri).toBe(`${BASE_URL}${QYWX_OAUTH_CALLBACK_PATH}`);
    expect(QYWX_OAUTH_CALLBACK_PATH).toBe('/app/staff/login/qywx-oauth/callback');
    const decoded: any = jwt.verify(arg.state, SECRET);
    expect(decoded.purpose).toBe(QYWX_OAUTH_STATE_PURPOSE);
    expect(decoded.userid).toBe('zhangsan');
    expect(typeof decoded.nonce).toBe('string');
    expect(decoded.nonce.length).toBeGreaterThanOrEqual(16);
    expect(decoded.exp - decoded.iat).toBe(QYWX_OAUTH_STATE_TTL_SECONDS);
    expect(QYWX_OAUTH_STATE_TTL_SECONDS).toBe(600);
  });

  it('无效 / 篡改 / 过期 / 缺失 bindToken → 400 可读错误页，不外呼', async () => {
    const { oauth, qywx, wecomOAuthUrl } = buildOAuth();
    const valid = qywx.createBindToken('zhangsan', '13800138000');
    const expired = jwt.sign(
      { purpose: QYWX_BIND_TOKEN_PURPOSE, userid: 'zhangsan' },
      SECRET,
      { expiresIn: -10 }
    );
    const cases = [undefined, '', 'bad-token', `${valid.slice(0, -3)}abc`, expired];
    for (const token of cases) {
      const res = await oauth.start(token as any);
      expect(res.status).toBe(400);
      expect(res.location).toBeUndefined();
      expect(res.html).toContain(QYWX_OAUTH_FAILURE_MESSAGES.BIND_TOKEN_INVALID);
      expect(res.html).toContain('返回员工端');
    }
    expect(wecomOAuthUrl).not.toHaveBeenCalled();
  });

  it('未配置对外基址 → 500 配置错误页，不外呼', async () => {
    const { oauth, qywx, wecomOAuthUrl, errors } = buildOAuth({ baseUrl: '' });
    const token = qywx.createBindToken('zhangsan');
    const res = await oauth.start(token);
    expect(res.status).toBe(500);
    expect(res.html).toContain(QYWX_OAUTH_FAILURE_MESSAGES.CONFIG_MISSING);
    expect(wecomOAuthUrl).not.toHaveBeenCalled();
    expect(errors.some(e => e.includes('APP_BASE_URL'))).toBe(true);
  });

  it('meiliclub 取授权地址失败 → 502 可读错误页且不泄露上游内部细节', async () => {
    const { oauth, qywx, warns } = buildOAuth({
      oauthUrl: async () => {
        throw new Error('upstream-secret-detail-123');
      },
    });
    const token = qywx.createBindToken('zhangsan');
    const res = await oauth.start(token);
    expect(res.status).toBe(502);
    expect(res.html).toContain(QYWX_OAUTH_FAILURE_MESSAGES.UPSTREAM_UNAVAILABLE);
    expect(res.html).not.toContain('upstream-secret-detail-123');
    expect(warns.length).toBeGreaterThanOrEqual(1);
  });
});

describe('callback：state 校验、身份一致性、认领与结果页', () => {
  it('成功：调 claimWecomIdentity（规范化 mobile）并渲染自动返回成功页', async () => {
    const { oauth, wecomOAuthUser, claimWecomIdentity } = buildOAuth({
      oauthUser: async () => ({
        userId: 'zhangsan',
        mobile: '+86 138-0013-8000',
        name: '张三',
      }),
    });
    const state = oauth.createState('zhangsan');
    const res = await oauth.callback('code-1', state);
    expect(res.status).toBe(200);
    expect(wecomOAuthUser).toHaveBeenCalledWith({ code: 'code-1' });
    expect(claimWecomIdentity).toHaveBeenCalledWith('zhangsan', '13800138000');
    const html = res.html;
    expect(html).toContain('授权成功，正在返回员工端登录…');
    expect(html).toContain('https://res.wx.qq.com/open/js/jweixin-1.6.0.js');
    expect(html).toContain('wx.miniProgram.navigateBack');
    expect(html).toContain('返回员工端');
    // 不把 state 或其他 token 暴露进页面
    expect(html).not.toContain(state);
  });

  it('userid 与 state 不一致 → 拒绝且不认领，展示中文原因与返回按钮（不自动返回）', async () => {
    const { oauth, claimWecomIdentity } = buildOAuth({
      oauthUser: async () => ({
        userId: 'lisi',
        mobile: '13800138000',
        name: '李四',
      }),
    });
    const state = oauth.createState('zhangsan');
    const res = await oauth.callback('code-1', state);
    expect(claimWecomIdentity).not.toHaveBeenCalled();
    expect(res.html).toContain(QYWX_OAUTH_FAILURE_MESSAGES.USER_MISMATCH);
    expect(res.html).toContain('返回员工端');
    expect(res.html).not.toContain('tryAutoBack');
  });

  it('state 缺失/篡改/用途不符 → STATE_INVALID，不外呼', async () => {
    const { oauth, wecomOAuthUser } = buildOAuth();
    const valid = oauth.createState('zhangsan');
    const wrongPurpose = jwt.sign(
      { purpose: 'other-branch', userid: 'zhangsan', nonce: 'n1' },
      SECRET,
      { expiresIn: 600 }
    );
    for (const state of [undefined, '', 'bad', `${valid.slice(0, -3)}abc`, wrongPurpose]) {
      const res = await oauth.callback('code-1', state as any);
      expect(res.html).toContain(QYWX_OAUTH_FAILURE_MESSAGES.STATE_INVALID);
      expect(res.html).toContain('返回员工端');
    }
    expect(wecomOAuthUser).not.toHaveBeenCalled();
  });

  it('state 过期 → STATE_EXPIRED，不外呼', async () => {
    const { oauth, wecomOAuthUser } = buildOAuth();
    const expired = jwt.sign(
      { purpose: QYWX_OAUTH_STATE_PURPOSE, userid: 'zhangsan', nonce: 'n-exp' },
      SECRET,
      { expiresIn: -10 }
    );
    const res = await oauth.callback('code-1', expired);
    expect(res.html).toContain(QYWX_OAUTH_FAILURE_MESSAGES.STATE_EXPIRED);
    expect(wecomOAuthUser).not.toHaveBeenCalled();
  });

  it('state 重放（一次性 nonce）→ 第二次 STATE_REPLAYED，不重复外呼/认领', async () => {
    const { oauth, wecomOAuthUser, claimWecomIdentity } = buildOAuth();
    const state = oauth.createState('zhangsan');
    const first = await oauth.callback('code-1', state);
    expect(first.html).toContain('授权成功，正在返回员工端登录…');
    const second = await oauth.callback('code-1', state);
    expect(second.html).toContain(QYWX_OAUTH_FAILURE_MESSAGES.STATE_REPLAYED);
    expect(second.html).not.toContain('授权成功');
    expect(wecomOAuthUser).toHaveBeenCalledTimes(1);
    expect(claimWecomIdentity).toHaveBeenCalledTimes(1);
  });

  it('缺少 code → CODE_MISSING，不外呼', async () => {
    const { oauth, wecomOAuthUser } = buildOAuth();
    const state = oauth.createState('zhangsan');
    const res = await oauth.callback('', state);
    expect(res.html).toContain(QYWX_OAUTH_FAILURE_MESSAGES.CODE_MISSING);
    expect(wecomOAuthUser).not.toHaveBeenCalled();
  });

  it('meiliclub 换身份失败 → 通用中文原因且不泄露内部细节，不认领', async () => {
    const { oauth, claimWecomIdentity } = buildOAuth({
      oauthUser: async () => {
        throw new Error('qyapi-internal-secret-xyz');
      },
    });
    const state = oauth.createState('zhangsan');
    const res = await oauth.callback('code-1', state);
    expect(res.html).toContain(QYWX_OAUTH_FAILURE_MESSAGES.UPSTREAM_UNAVAILABLE);
    expect(res.html).not.toContain('qyapi-internal-secret-xyz');
    expect(claimWecomIdentity).not.toHaveBeenCalled();
  });

  it('claimWecomIdentity 各失败 reason 渲染对应中文文案 + 返回按钮（不自动返回）', async () => {
    const reasons = [
      'NO_MOBILE',
      'NO_PERSON_MATCH',
      'MULTIPLE_PERSON',
      'SHARED_PHONE',
      'WECOM_BOUND_OTHER',
      'STAFF_DISABLED',
      'UPSTREAM_ERROR',
    ] as const;
    const seen = new Set<string>();
    for (const reason of reasons) {
      const { oauth } = buildOAuth({
        claim: async () => ({ ok: false, reason }),
      });
      const state = oauth.createState('zhangsan');
      const res = await oauth.callback('code-1', state);
      const expected = QYWX_OAUTH_FAILURE_MESSAGES[reason];
      expect(expected).toBeTruthy();
      expect(seen.has(expected)).toBe(false);
      seen.add(expected);
      expect(res.html).toContain(expected);
      expect(res.html).toContain('返回员工端');
      expect(res.html).not.toContain('授权成功');
      expect(res.html).not.toContain('tryAutoBack');
    }
    expect(seen.size).toBe(reasons.length);
  });

  it('claimWecomIdentity 抛异常 → UPSTREAM_ERROR 文案，不 500', async () => {
    const { oauth } = buildOAuth({
      claim: async () => {
        throw new Error('db down');
      },
    });
    const state = oauth.createState('zhangsan');
    const res = await oauth.callback('code-1', state);
    expect(res.status).toBe(200);
    expect(res.html).toContain(QYWX_OAUTH_FAILURE_MESSAGES.UPSTREAM_ERROR);
  });

  it('escapeHtml 转义 HTML 特殊字符', () => {
    expect(escapeHtml(`<img src=x onerror="alert('x')">&`)).toBe(
      '&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;&amp;'
    );
  });
});

describe('StaffQywxService wecomOAuthUrl / wecomOAuthUser 签名外呼', () => {
  it('wecomOAuthUrl 签名 POST /api/open/staff/wecom-oauth-url 并解析包裹/裸响应', async () => {
    const { qywx } = buildQywx();
    mockedPost.mockResolvedValue({
      data: {
        success: true,
        statusCode: 200,
        data: { url: 'https://open.weixin.qq.com/connect/oauth2/authorize?x=1' },
      },
    });
    const body = {
      redirectUri: `${BASE_URL}${QYWX_OAUTH_CALLBACK_PATH}`,
      state: 'signed-state',
    };
    await expect(qywx.wecomOAuthUrl(body)).resolves.toEqual({
      url: 'https://open.weixin.qq.com/connect/oauth2/authorize?x=1',
    });
    expect(mockedPost).toHaveBeenCalledTimes(1);
    const [url, rawBody, cfg] = mockedPost.mock.calls[0] as any[];
    expect(url).toBe('https://mall.example.com/api/open/staff/wecom-oauth-url');
    expect(rawBody).toBe(JSON.stringify(body));
    expect(cfg.headers['X-App-Id']).toBe('app-1');
    const { 'X-Timestamp': ts, 'X-Nonce': nonce } = cfg.headers;
    expect(cfg.headers['X-Sign']).toBe(
      computeOpenSign('sec-1', 'app-1', ts, nonce, rawBody)
    );
    expect(cfg.headers['X-Request-Id']).toBeTruthy();
    expect(cfg.transformRequest[0](rawBody)).toBe(rawBody);

    mockedPost.mockResolvedValue({
      data: { url: 'https://open.weixin.qq.com/naked' },
    });
    await expect(qywx.wecomOAuthUrl(body)).resolves.toEqual({
      url: 'https://open.weixin.qq.com/naked',
    });
  });

  it('wecomOAuthUrl 参数不合法/未配置/上游失败', async () => {
    const { qywx } = buildQywx();
    await expect(
      qywx.wecomOAuthUrl({ redirectUri: '', state: 's' })
    ).rejects.toThrow('企业微信授权参数不合法');
    expect(mockedPost).not.toHaveBeenCalled();

    const noTarget = buildQywx({ credentials: [] });
    await expect(
      noTarget.qywx.wecomOAuthUrl({ redirectUri: 'https://a.com/cb', state: 's' })
    ).rejects.toThrow(StaffQywxUnavailableError);
    expect(mockedPost).not.toHaveBeenCalled();

    mockedPost.mockRejectedValue({
      response: { status: 403, data: { message: '凭据无此接口权限' } },
    });
    await expect(
      qywx.wecomOAuthUrl({ redirectUri: 'https://a.com/cb', state: 's' })
    ).rejects.toThrow('企业微信授权不可用：凭据无此接口权限');

    mockedPost.mockResolvedValue({ data: { success: true, data: {} } });
    await expect(
      qywx.wecomOAuthUrl({ redirectUri: 'https://a.com/cb', state: 's' })
    ).rejects.toThrow(StaffQywxUnavailableError);
  });

  it('wecomOAuthUser 签名 POST /api/open/staff/wecom-oauth-user 并解析 userid/mobile/name', async () => {
    const { qywx } = buildQywx();
    mockedPost.mockResolvedValue({
      data: {
        success: true,
        statusCode: 200,
        data: { userid: 'zhangsan', mobile: '+86 138-0013-8000', name: ' 张三 ' },
      },
    });
    await expect(qywx.wecomOAuthUser({ code: 'oauth-code' })).resolves.toEqual({
      userId: 'zhangsan',
      mobile: '13800138000',
      name: '张三',
    });
    const [url, rawBody, cfg] = mockedPost.mock.calls[0] as any[];
    expect(url).toBe('https://mall.example.com/api/open/staff/wecom-oauth-user');
    expect(rawBody).toBe(JSON.stringify({ code: 'oauth-code' }));
    expect(cfg.headers['X-App-Id']).toBe('app-1');
    const { 'X-Timestamp': ts, 'X-Nonce': nonce } = cfg.headers;
    expect(cfg.headers['X-Sign']).toBe(
      computeOpenSign('sec-1', 'app-1', ts, nonce, rawBody)
    );

    // 裸响应 + 无可选字段
    mockedPost.mockResolvedValue({ data: { userid: 'lisi' } });
    await expect(qywx.wecomOAuthUser({ code: 'c2' })).resolves.toEqual({
      userId: 'lisi',
      mobile: null,
      name: null,
    });
  });

  it('wecomOAuthUser 缺 code / 缺 userid / 上游异常', async () => {
    const { qywx } = buildQywx();
    await expect(qywx.wecomOAuthUser({ code: '' })).rejects.toThrow(
      '缺少企业微信授权码'
    );
    expect(mockedPost).not.toHaveBeenCalled();

    mockedPost.mockResolvedValue({ data: { success: true, data: {} } });
    await expect(qywx.wecomOAuthUser({ code: 'c1' })).rejects.toThrow(
      StaffQywxUnavailableError
    );

    mockedPost.mockRejectedValue(new Error('network down'));
    await expect(qywx.wecomOAuthUser({ code: 'c1' })).rejects.toThrow(
      StaffQywxUnavailableError
    );
  });

  it('oauthEnabled 开关读取：默认 false，env / 配置均可开启', () => {
    const { qywx } = buildQywx();
    expect(qywx.isWecomOAuthEnabled()).toBe(false);
    for (const value of ['true', 'TRUE', '1', 'yes', 'on']) {
      process.env.STAFF_QYWX_OAUTH_ENABLED = value;
      expect(qywx.isWecomOAuthEnabled()).toBe(true);
    }
    for (const value of ['false', '0', 'no', '']) {
      process.env.STAFF_QYWX_OAUTH_ENABLED = value;
      expect(qywx.isWecomOAuthEnabled()).toBe(false);
    }
    process.env.STAFF_QYWX_OAUTH_ENABLED = 'false';
    (qywx as any).qywxConfig = { oauthEnabled: true, oauthBaseUrl: '' };
    expect(qywx.isWecomOAuthEnabled()).toBe(true);
    process.env.STAFF_QYWX_OAUTH_ENABLED = 'true';
    (qywx as any).qywxConfig = { oauthEnabled: false, oauthBaseUrl: '' };
    expect(qywx.isWecomOAuthEnabled()).toBe(false);
  });

  it('对外基址读取：APP_BASE_URL 优先，兼容 SERVER_URL，去尾斜杠', () => {
    const { qywx } = buildQywx();
    expect(qywx.getWecomOAuthBaseUrl()).toBe('');
    process.env.SERVER_URL = 'https://server.example.com/';
    expect(qywx.getWecomOAuthBaseUrl()).toBe('https://server.example.com');
    process.env.APP_BASE_URL = 'https://yima.luolifen.cn///';
    expect(qywx.getWecomOAuthBaseUrl()).toBe('https://yima.luolifen.cn');
    (qywx as any).qywxConfig = { oauthEnabled: false, oauthBaseUrl: 'https://cfg.example.com/' };
    expect(qywx.getWecomOAuthBaseUrl()).toBe('https://cfg.example.com');
  });
});

describe('/app/staff/login/qywx 失败体 oauthEnabled 透出', () => {
  it('QYWX_NOT_BOUND 失败体 data 同时带 bindToken 与 oauthEnabled（默认 false）', async () => {
    const ctrl: any = new AppStaffLoginController();
    ctrl.staffLoginService = {
      qywxLogin: async () => ({
        code: QYWX_NOT_BOUND,
        message: '企业微信账号未绑定员工账号，请使用微信或账号密码登录',
        bindToken: 'bind-token-1',
      }),
    };
    ctrl.staffQywxService = { isWecomOAuthEnabled: () => false };
    const res: any = await ctrl.qywx({ code: 'c1' });
    expect(res.code).toBe(QYWX_NOT_BOUND);
    expect(res.data).toEqual({ bindToken: 'bind-token-1', oauthEnabled: false });
  });

  it('开关开启时 oauthEnabled=true；成功登录响应不含该字段', async () => {
    const ctrl: any = new AppStaffLoginController();
    ctrl.staffLoginService = {
      qywxLogin: async () => ({
        code: QYWX_NOT_BOUND,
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

describe('控制器路由与 HTML/302 输出', () => {
  const routesOf = () => {
    const meta = (getClassMetadata(WEB_ROUTER_KEY, AppStaffLoginController) ||
      []) as any[];
    return meta.map(r => ({
      method: r.method,
      path: r.path,
      requestMethod: r.requestMethod,
    }));
  };

  it('注册公开 GET 路由 /qywx-oauth/start 与 /qywx-oauth/callback', () => {
    const routes = routesOf();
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
  });

  it('start：302 时写 Location/状态并禁用缓存；HTML 时写 text/html', async () => {
    const ctrl: any = new AppStaffLoginController();
    const ctx: any = {
      status: 200,
      body: undefined,
      type: undefined,
      set: jest.fn(),
      redirect: jest.fn(),
    };
    ctrl.ctx = ctx;
    ctrl.staffQywxOAuthService = {
      start: jest.fn(async () => ({ status: 302, location: 'https://open.weixin.qq.com/x' })),
      callback: jest.fn(async () => ({ status: 200, html: '<html>ok</html>' })),
    };
    await ctrl.qywxOAuthStart('bind-token');
    expect(ctrl.staffQywxOAuthService.start).toHaveBeenCalledWith('bind-token');
    expect(ctx.set).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(ctx.set).toHaveBeenCalledWith('Referrer-Policy', 'no-referrer');
    expect(ctx.status).toBe(302);
    expect(ctx.redirect).toHaveBeenCalledWith('https://open.weixin.qq.com/x');

    await ctrl.qywxOAuthCallback('code-1', 'state-1');
    expect(ctrl.staffQywxOAuthService.callback).toHaveBeenCalledWith('code-1', 'state-1');
    expect(ctx.status).toBe(200);
    expect(ctx.type).toBe('text/html; charset=utf-8');
    expect(ctx.body).toBe('<html>ok</html>');
  });

  it('query 参数缺失/非字符串时传 undefined', async () => {
    const ctrl: any = new AppStaffLoginController();
    ctrl.ctx = { set: jest.fn(), redirect: jest.fn(), status: 200 };
    ctrl.staffQywxOAuthService = {
      start: jest.fn(async () => ({ status: 400, html: 'x' })),
      callback: jest.fn(async () => ({ status: 200, html: 'x' })),
    };
    await ctrl.qywxOAuthStart(undefined as any);
    await ctrl.qywxOAuthCallback(undefined as any, ['a', 'b'] as any);
    expect(ctrl.staffQywxOAuthService.start).toHaveBeenCalledWith(undefined);
    expect(ctrl.staffQywxOAuthService.callback).toHaveBeenCalledWith(undefined, undefined);
  });
});
