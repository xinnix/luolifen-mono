import 'reflect-metadata';
import axios from 'axios';
import {
  CARD_FALLBACK_ERROR_PREFIX,
  DEFAULT_STAFF_MINI_APPID,
  GroupWecomService,
  WECOM_TEXT_MAX_BYTES,
  WecomApiError,
  WecomNotConfiguredError,
  WecomOAuthConsentRequiredError,
  buildStaffCardPayload,
  isValidPublicHttpsUrl,
  truncateWecomText,
} from '../src/modules/staff/service/wecom_client';
import { MsgQywxService } from '../src/modules/msg/service/qywx';
import { isStaging } from '../src/comm/env';

jest.mock('axios', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}));
jest.mock('../src/comm/env', () => ({
  __esModule: true,
  isStaging: jest.fn(() => false),
}));

const mockedGet = axios.get as jest.Mock;
const mockedPost = axios.post as jest.Mock;
const mockedStaging = isStaging as jest.Mock;

const ENV_KEYS = [
  'WX_WORK_CORP_ID',
  'WX_WORK_SECRET',
  'WX_WORK_AGENT_ID',
  'WX_STAFF_MINI_APPID',
];

function clearWecomEnv() {
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
}

function buildClient(
  opts: {
    dbConf?: any;
    midwayCache?: any;
    staffWxConfig?: any;
  } = {}
) {
  const warns: string[] = [];
  const svc = new GroupWecomService();
  const findOne = jest.fn(async () => opts.dbConf ?? null);
  (svc as any).confConfEntity = { findOne };
  (svc as any).midwayCache = opts.midwayCache;
  (svc as any).staffWxConfig = opts.staffWxConfig;
  (svc as any).logger = {
    warn: (msg: string) => warns.push(String(msg)),
    info: () => undefined,
    error: () => undefined,
  };
  return { svc, findOne, warns };
}

beforeEach(() => {
  clearWecomEnv();
  mockedGet.mockReset();
  mockedPost.mockReset();
  mockedStaging.mockReturnValue(false);
});

afterAll(() => {
  clearWecomEnv();
});

describe('GroupWecomService.getConfig 配置读取与缓存', () => {
  it('env 逐字段优先于 conf_conf，缺省字段回落 conf_conf', async () => {
    process.env.WX_WORK_CORP_ID = 'ww_env_corp';
    const { svc, findOne } = buildClient({
      dbConf: {
        corpId: 'ww_db_corp',
        corpSecret: 'db_secret',
        agentId: '1000002',
      },
    });
    const cfg = await svc.getConfig();
    expect(cfg).toEqual({
      corpId: 'ww_env_corp',
      secret: 'db_secret',
      agentId: 1000002,
    });
    expect(findOne).toHaveBeenCalledTimes(1);

    // 60s 内命中内存缓存，不再查库
    const cfg2 = await svc.getConfig();
    expect(cfg2).toEqual(cfg);
    expect(findOne).toHaveBeenCalledTimes(1);

    // clearCache 后重新读取
    svc.clearCache();
    process.env.WX_WORK_SECRET = 'env_secret';
    process.env.WX_WORK_AGENT_ID = '1000009';
    const cfg3 = await svc.getConfig();
    expect(cfg3).toEqual({
      corpId: 'ww_env_corp',
      secret: 'env_secret',
      agentId: 1000009,
    });
    // 三项全在 env 时无需查库
    expect(findOne).toHaveBeenCalledTimes(1);
  });

  it('corpId 或 secret 为空时抛 WecomNotConfiguredError（code=WECOM_NOT_CONFIGURED）', async () => {
    const { svc } = buildClient({ dbConf: { corpId: 'ww_only', corpSecret: '' } });
    await expect(svc.getConfig()).rejects.toThrow(WecomNotConfiguredError);
    try {
      await svc.getConfig();
    } catch (err: any) {
      expect(err.code).toBe('WECOM_NOT_CONFIGURED');
    }
  });

  it('非正整数 agentId 解析为 null（不阻断 getConfig）', async () => {
    process.env.WX_WORK_CORP_ID = 'ww_corp';
    process.env.WX_WORK_SECRET = 'sec';
    process.env.WX_WORK_AGENT_ID = 'abc';
    const { svc } = buildClient();
    await expect(svc.getConfig()).resolves.toEqual({
      corpId: 'ww_corp',
      secret: 'sec',
      agentId: null,
    });
  });
});

describe('GroupWecomService.getAccessToken 缓存与指纹隔离', () => {
  it('按 corpId + secret 指纹缓存 token，换 secret 立即拉新 token 不串用', async () => {
    const store = new Map<string, { val: any; ttl: number }>();
    const midwayCache = {
      get: jest.fn(async (k: string) => store.get(k)?.val),
      set: jest.fn(async (k: string, val: any, ttl: number) => {
        store.set(k, { val, ttl });
      }),
    };
    const { svc } = buildClient({ midwayCache });
    mockedGet
      .mockResolvedValueOnce({
        data: { errcode: 0, access_token: 'tok-1', expires_in: 7200 },
      })
      .mockResolvedValueOnce({
        data: { errcode: 0, access_token: 'tok-2', expires_in: 3600 },
      });

    await expect(svc.getAccessToken('ww1', 'secret-a')).resolves.toBe('tok-1');
    await expect(svc.getAccessToken('ww1', 'secret-a')).resolves.toBe('tok-1');
    expect(mockedGet).toHaveBeenCalledTimes(1);
    expect(mockedGet.mock.calls[0][1]).toMatchObject({ timeout: 5000 });

    // TTL = Math.floor(7200 * 0.9) * 1000 = 6480000
    expect(midwayCache.set).toHaveBeenCalledWith(
      expect.stringMatching(/^wecom:group:token:ww1:[a-f0-9]{8}$/),
      'tok-1',
      6480 * 1000
    );

    // 更换 secret 立即请求新 token
    await expect(svc.getAccessToken('ww1', 'secret-b')).resolves.toBe('tok-2');
    expect(mockedGet).toHaveBeenCalledTimes(2);
    expect(midwayCache.set).toHaveBeenLastCalledWith(
      expect.stringMatching(/^wecom:group:token:ww1:[a-f0-9]{8}$/),
      'tok-2',
      3240 * 1000
    );
  });

  it('无 midwayCache 时纯内存 Map 正常工作；errcode !== 0 抛 WecomApiError', async () => {
    const { svc } = buildClient();
    mockedGet.mockResolvedValueOnce({
      data: { errcode: 40001, errmsg: 'invalid credential' },
    });
    await expect(svc.getAccessToken('ww1', 'bad')).rejects.toThrow(WecomApiError);
  });
});

describe('GroupWecomService.jscode2session 与 getMemberMobile', () => {
  beforeEach(() => {
    process.env.WX_WORK_CORP_ID = 'ww_corp';
    process.env.WX_WORK_SECRET = 'sec_1';
    process.env.WX_WORK_AGENT_ID = '1000002';
  });

  it('jscode2session 返回 userid，不泄 session_key 与 code 到日志', async () => {
    const { svc, warns } = buildClient();
    mockedGet
      .mockResolvedValueOnce({
        data: { errcode: 0, access_token: 'tok-1', expires_in: 7200 },
      })
      .mockResolvedValueOnce({
        data: { errcode: 0, userid: 'zhangsan', session_key: 'super-secret-sk' },
      });

    const res = await svc.jscode2session('secret-js-code-123');
    expect(res).toEqual({ userid: 'zhangsan' });
    expect('session_key' in res).toBe(false);
    expect(JSON.stringify(warns)).not.toContain('secret-js-code-123');
    expect(JSON.stringify(warns)).not.toContain('super-secret-sk');
  });

  it('jscode2session 遇 errcode !== 0 抛 WecomApiError 且日志不含 code', async () => {
    const { svc, warns } = buildClient();
    mockedGet
      .mockResolvedValueOnce({
        data: { errcode: 0, access_token: 'tok-1', expires_in: 7200 },
      })
      .mockResolvedValueOnce({
        data: { errcode: 40029, errmsg: 'invalid code' },
      });

    await expect(svc.jscode2session('raw-code-xyz')).rejects.toThrow(WecomApiError);
    expect(warns.join('\n')).not.toContain('raw-code-xyz');
  });

  it('getMemberMobile 规范化 11 位手机号；失败/无权限返回 null 并记 warn', async () => {
    const { svc, warns } = buildClient();
    mockedGet
      .mockResolvedValueOnce({
        data: { errcode: 0, access_token: 'tok-1', expires_in: 7200 },
      })
      .mockResolvedValueOnce({
        data: { errcode: 0, userid: 'zhangsan', mobile: '+86 138-0013-8000' },
      })
      .mockResolvedValueOnce({
        data: { errcode: 60011, errmsg: 'no privilege' },
      })
      .mockRejectedValueOnce(new Error('timeout'));

    await expect(svc.getMemberMobile('zhangsan')).resolves.toBe('13800138000');
    await expect(svc.getMemberMobile('lisi')).resolves.toBeNull();
    await expect(svc.getMemberMobile('wangwu')).resolves.toBeNull();
    expect(warns.length).toBeGreaterThanOrEqual(2);
  });
});

describe('GroupWecomService OAuth2（buildOAuthUrl / getOAuthUser）', () => {
  beforeEach(() => {
    process.env.WX_WORK_CORP_ID = 'ww_corp';
    process.env.WX_WORK_SECRET = 'sec_1';
    process.env.WX_WORK_AGENT_ID = '1000002';
  });

  it('buildOAuthUrl 校验 corpId/secret/正整数 agentId 并正确拼装 URL', async () => {
    const { svc } = buildClient();
    const url = await svc.buildOAuthUrl(
      'https://yima.classmaster.cn/api/app/staff/login/qywx-oauth/callback',
      'state.abc'
    );
    expect(url).toBe(
      'https://open.weixin.qq.com/connect/oauth2/authorize' +
        '?appid=ww_corp' +
        `&redirect_uri=${encodeURIComponent(
          'https://yima.classmaster.cn/api/app/staff/login/qywx-oauth/callback'
        )}` +
        '&response_type=code' +
        '&scope=snsapi_privateinfo' +
        '&state=state.abc' +
        '&agentid=1000002' +
        '#wechat_redirect'
    );

    // 缺 agentId 抛 WecomNotConfiguredError
    delete process.env.WX_WORK_AGENT_ID;
    svc.clearCache();
    await expect(
      svc.buildOAuthUrl('https://example.com/cb', 'st')
    ).rejects.toThrow(WecomNotConfiguredError);
  });

  it('getOAuthUser 成功拿 userid + 规范化 mobile + name', async () => {
    const { svc } = buildClient();
    mockedGet
      .mockResolvedValueOnce({
        data: { errcode: 0, access_token: 'tok-1', expires_in: 7200 },
      })
      .mockResolvedValueOnce({
        data: { errcode: 0, userid: 'zhangsan', user_ticket: 'ut-123' },
      });
    mockedPost.mockResolvedValueOnce({
      data: { errcode: 0, mobile: '0086 139-0013-9000', name: '张三' },
    });

    await expect(svc.getOAuthUser('oauth-code-1')).resolves.toEqual({
      userid: 'zhangsan',
      mobile: '13900139000',
      name: '张三',
    });
    expect(mockedPost).toHaveBeenCalledWith(
      'https://qyapi.weixin.qq.com/cgi-bin/auth/getuserdetail',
      { user_ticket: 'ut-123' },
      { params: { access_token: 'tok-1' }, timeout: 5000 }
    );
  });

  it('getOAuthUser 缺 user_ticket 抛 WecomOAuthConsentRequiredError；非法 mobile 省略', async () => {
    const { svc } = buildClient();
    mockedGet
      .mockResolvedValueOnce({
        data: { errcode: 0, access_token: 'tok-1', expires_in: 7200 },
      })
      .mockResolvedValueOnce({
        data: { errcode: 0, userid: 'zhangsan' },
      });
    await expect(svc.getOAuthUser('oauth-code-2')).rejects.toThrow(
      WecomOAuthConsentRequiredError
    );

    mockedGet.mockResolvedValueOnce({
      data: { errcode: 0, userid: 'lisi', user_ticket: 'ut-456' },
    });
    mockedPost.mockResolvedValueOnce({
      data: { errcode: 0, mobile: '12345', name: '李四' },
    });
    await expect(svc.getOAuthUser('oauth-code-3')).resolves.toEqual({
      userid: 'lisi',
      name: '李四',
    });
  });
});

describe('GroupWecomService.sendStaffMessage 发送、降级与错误分类', () => {
  beforeEach(() => {
    process.env.WX_WORK_CORP_ID = 'ww_corp';
    process.env.WX_WORK_SECRET = 'sec_1';
    process.env.WX_WORK_AGENT_ID = '1000002';
  });

  it('template_card 正确组装 source.desc(12字截断)/公网 https icon_url/card_action/enable_duplicate_check', async () => {
    const { svc } = buildClient({
      staffWxConfig: { mini: { appid: 'wx_from_config' } },
    });
    mockedGet.mockResolvedValueOnce({
      data: { errcode: 0, access_token: 'tok-1', expires_in: 7200 },
    });
    mockedPost.mockResolvedValueOnce({ data: { errcode: 0, errmsg: 'ok' } });

    const res = await svc.sendStaffMessage({
      wecomUserId: 'zhangsan',
      title: '任务提醒',
      body: '您有一条待办',
      page: 'pages/task/detail?id=1',
      brandName: '美丽俱乐部超级无敌长的品牌名称超过十二字',
      avatarUrl: 'https://cdn.example.com/a.png',
    });
    expect(res).toEqual({ status: 'SENT' });

    const [, payload] = mockedPost.mock.calls[0];
    expect(payload).toEqual({
      touser: 'zhangsan',
      msgtype: 'template_card',
      agentid: 1000002,
      template_card: {
        card_type: 'text_notice',
        source: {
          icon_url: 'https://cdn.example.com/a.png',
          desc: '美丽俱乐部超级无敌长的品',
        },
        main_title: { title: '任务提醒' },
        sub_title_text: '您有一条待办',
        card_action: {
          type: 2,
          appid: 'wx_from_config',
          pagepath: 'pages/task/detail?id=1',
        },
      },
      enable_duplicate_check: 1,
    });
  });

  it('非公网 https avatarUrl（http/localhost/127.0.0.1）被忽略；无 brandName 且无合法 avatarUrl 时不带 source', () => {
    expect(isValidPublicHttpsUrl('https://cdn.example.com/a.png')).toBe(true);
    expect(isValidPublicHttpsUrl('http://cdn.example.com/a.png')).toBe(false);
    expect(isValidPublicHttpsUrl('https://localhost/a.png')).toBe(false);
    expect(isValidPublicHttpsUrl('https://127.0.0.1:8080/a.png')).toBe(false);

    const payload: any = buildStaffCardPayload({
      wecomUserId: 'u1',
      agentId: 1000002,
      title: '标题',
      body: '内容',
      appid: DEFAULT_STAFF_MINI_APPID,
      avatarUrl: 'https://127.0.0.1/a.png',
    });
    expect('source' in payload.template_card).toBe(false);
    expect(payload.template_card.card_action).toEqual({
      type: 2,
      appid: DEFAULT_STAFF_MINI_APPID,
    });
  });

  it('msgType=text 直接发纯文本并按 UTF-8 2048 字节截断补省略号', async () => {
    const { svc } = buildClient();
    mockedGet.mockResolvedValueOnce({
      data: { errcode: 0, access_token: 'tok-1', expires_in: 7200 },
    });
    mockedPost.mockResolvedValueOnce({ data: { errcode: 0, errmsg: 'ok' } });

    const longBody = '测'.repeat(1000); // 3000 bytes
    const res = await svc.sendStaffMessage({
      wecomUserId: 'zhangsan',
      msgType: 'text',
      title: '长消息',
      body: longBody,
      brandName: '美丽俱乐部',
    });
    expect(res).toEqual({ status: 'SENT' });
    const [, payload] = mockedPost.mock.calls[0];
    expect(payload.msgtype).toBe('text');
    expect(payload.text.content.startsWith('[美丽俱乐部] 长消息\n')).toBe(true);
    expect(payload.text.content.endsWith('…')).toBe(true);
    expect(Buffer.byteLength(payload.text.content, 'utf8')).toBeLessThanOrEqual(
      WECOM_TEXT_MAX_BYTES
    );
    expect(truncateWecomText('abc', 10)).toBe('abc');
  });

  it.each([90207, 90206, 40058])(
    'template_card 遇 errcode=%i 自动降级纯文本重发并返回 FALLBACK_TEXT',
    async errcode => {
      const { svc } = buildClient();
      mockedGet.mockResolvedValueOnce({
        data: { errcode: 0, access_token: 'tok-1', expires_in: 7200 },
      });
      mockedPost
        .mockResolvedValueOnce({
          data: { errcode, errmsg: 'invalid miniprogram appid' },
        })
        .mockResolvedValueOnce({ data: { errcode: 0, errmsg: 'ok' } });

      const res = await svc.sendStaffMessage({
        wecomUserId: 'zhangsan',
        title: '新订单',
        body: '请及时处理',
        page: 'pages/order/detail?id=9',
        brandName: '美丽俱乐部',
      });
      expect(res.status).toBe('SENT');
      expect(res.error?.startsWith(`${CARD_FALLBACK_ERROR_PREFIX}: 卡片被拒(errcode=${errcode})`)).toBe(
        true
      );
      expect((res.error || '').length).toBeLessThanOrEqual(500);
      expect(mockedPost).toHaveBeenCalledTimes(2);
      const [, textPayload] = mockedPost.mock.calls[1];
      expect(textPayload.msgtype).toBe('text');
      expect(textPayload.text.content).toBe(
        '[美丽俱乐部] 新订单\n请及时处理\n查看详情：pages/order/detail?id=9'
      );
    }
  );

  it('81013 / invaliduser / unlicenseduser 返回 SKIPPED', async () => {
    const { svc } = buildClient();
    mockedGet.mockResolvedValueOnce({
      data: { errcode: 0, access_token: 'tok-1', expires_in: 7200 },
    });
    mockedPost
      .mockResolvedValueOnce({
        data: { errcode: 81013, errmsg: 'all list invalid' },
      })
      .mockResolvedValueOnce({
        data: { errcode: 0, errmsg: 'ok', invaliduser: 'bad_u' },
      })
      .mockResolvedValueOnce({
        data: { errcode: 0, errmsg: 'ok', unlicenseduser: 'unlic_u' },
      });

    await expect(
      svc.sendStaffMessage({ wecomUserId: 'u1', title: 't', body: 'b' })
    ).resolves.toMatchObject({ status: 'SKIPPED' });
    await expect(
      svc.sendStaffMessage({ wecomUserId: 'bad_u', title: 't', body: 'b' })
    ).resolves.toMatchObject({ status: 'SKIPPED' });
    await expect(
      svc.sendStaffMessage({ wecomUserId: 'unlic_u', title: 't', body: 'b' })
    ).resolves.toMatchObject({ status: 'SKIPPED' });
  });

  it('未配置或缺少 wecomUserId 返回 SKIPPED；一般异常返回 FAILED 且绝不抛错', async () => {
    const { svc } = buildClient();
    await expect(
      svc.sendStaffMessage({ wecomUserId: '', title: 't', body: 'b' })
    ).resolves.toEqual({
      status: 'SKIPPED',
      error: 'SKIPPED_NO_WECOM_USERID',
    });

    // 缺 agentId
    delete process.env.WX_WORK_AGENT_ID;
    svc.clearCache();
    await expect(
      svc.sendStaffMessage({ wecomUserId: 'u1', title: 't', body: 'b' })
    ).resolves.toEqual({
      status: 'SKIPPED',
      error: 'SKIPPED_WECOM_NOT_CONFIGURED',
    });

    // 一般网络异常 → FAILED
    process.env.WX_WORK_AGENT_ID = '1000002';
    svc.clearCache();
    mockedGet.mockRejectedValueOnce(new Error('ECONNRESET '.repeat(80)));
    const failed = await svc.sendStaffMessage({
      wecomUserId: 'u1',
      title: 't',
      body: 'b',
    });
    expect(failed.status).toBe('FAILED');
    expect((failed.error || '').length).toBeLessThanOrEqual(500);
  });
});

describe('MsgQywxService 复用 GroupWecomService 且保持 staging 拦截', () => {
  beforeEach(() => {
    process.env.WX_WORK_CORP_ID = 'ww_corp';
    process.env.WX_WORK_SECRET = 'sec_1';
    process.env.WX_WORK_AGENT_ID = '1000002';
  });

  it('staging 仍拦截库存预警消息不外呼', async () => {
    mockedStaging.mockReturnValue(true);
    const { svc: groupWecom } = buildClient();
    const msgSvc = new MsgQywxService();
    (msgSvc as any).groupWecomService = groupWecom;

    const res = await msgSvc.sendQywxMsg('u1|u2', '库存告警');
    expect(res).toEqual({ errcode: 0, errmsg: 'staging: skipped' });
    expect(mockedGet).not.toHaveBeenCalled();
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it('非 staging 复用 GroupWecomService 获取配置与无前导空格的 gettoken URL 发送消息', async () => {
    const { svc: groupWecom } = buildClient();
    const msgSvc = new MsgQywxService();
    (msgSvc as any).groupWecomService = groupWecom;

    mockedGet.mockResolvedValueOnce({
      data: { errcode: 0, access_token: 'tok-msg', expires_in: 7200 },
    });
    mockedPost.mockResolvedValueOnce({ data: { errcode: 0, errmsg: 'ok' } });

    const res = await msgSvc.sendQywxMsg('u1|u2', '库存告警');
    expect(res).toEqual({ errcode: 0, errmsg: 'ok' });
    expect(mockedGet.mock.calls[0][0]).toBe(
      'https://qyapi.weixin.qq.com/cgi-bin/gettoken'
    );
    expect(mockedPost).toHaveBeenCalledWith(
      'https://qyapi.weixin.qq.com/cgi-bin/message/send?access_token=tok-msg',
      {
        touser: 'u1|u2',
        msgtype: 'text',
        agentid: 1000002,
        text: { content: '库存告警' },
      },
      { timeout: 5000 }
    );
  });
});
