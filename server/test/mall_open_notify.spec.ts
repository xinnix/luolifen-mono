import 'reflect-metadata';
import { getClassMetadata, WEB_ROUTER_KEY } from '@midwayjs/core';
import {
  EXAMPLE_NOTIFY_STAFF_WECOM_REQUEST,
  EXAMPLE_NOTIFY_STAFF_WECOM_RESPONSE,
  NOTIFY_STAFF_WECOM_ENDPOINT,
  NOTIFY_STAFF_WECOM_SCOPE,
  NotifyStaffWecomRequestSchema,
  NotifyStaffWecomResponseSchema,
} from '../src/modules/mall/open_mall_contract';
import {
  OPEN_SCOPES,
  OPEN_SCOPE_OPTIONS,
} from '../src/modules/mall/open_error';
import { OpenMallNotifyController } from '../src/modules/mall/controller/open/notify';
import { MallOpenNotifyService } from '../src/modules/mall/service/open/notify';
import { OpenSignMiddleware } from '../src/modules/mall/middleware/open';

const CRED_ALL = {
  appId: 'mall_notify_test',
  brandIds: ['*'],
  scopes: [NOTIFY_STAFF_WECOM_SCOPE],
  credentialId: 12,
};

const CRED_BRAND_1 = {
  appId: 'mall_notify_b1',
  brandIds: ['1'],
  scopes: [NOTIFY_STAFF_WECOM_SCOPE],
  credentialId: 13,
};

function buildHarness(sendImpl?: jest.Mock) {
  const audits: any[] = [];
  const infos: string[] = [];
  const warns: string[] = [];
  const sendStaffMessage =
    sendImpl ?? jest.fn(async () => ({ status: 'SENT' as const }));

  const svc = new MallOpenNotifyService();
  (svc as any).groupWecomService = { sendStaffMessage };
  (svc as any).openMallQueryLogEntity = {
    insert: async (row: any) => audits.push(row),
  };
  (svc as any).logger = {
    info: (m: string) => infos.push(String(m)),
    warn: (m: string) => warns.push(String(m)),
    error: () => undefined,
  };
  return { svc, sendStaffMessage, audits, infos, warns };
}

function makeController(credential: any, svc: any) {
  const ctx: any = { credential, status: 200, body: undefined };
  const ctrl: any = new OpenMallNotifyController();
  ctrl.baseCtx = ctx;
  ctrl.mallOpenNotifyService = svc;
  ctrl.logger = { error: jest.fn() };
  return { ctrl, ctx };
}

beforeEach(() => {
  delete process.env.STAFF_WECOM_NOTIFY_DRY_RUN;
});

afterAll(() => {
  delete process.env.STAFF_WECOM_NOTIFY_DRY_RUN;
});

describe('契约与作用域注册（write:staff_notify）', () => {
  it('端点/作用域常量与示例恒过 schema', () => {
    expect(NOTIFY_STAFF_WECOM_ENDPOINT).toBe('/open/mall/notify/staff-wecom');
    expect(NOTIFY_STAFF_WECOM_SCOPE).toBe('write:staff_notify');
    expect([...OPEN_SCOPES]).toContain('write:staff_notify');
    expect(
      OPEN_SCOPE_OPTIONS.find(o => o.value === 'write:staff_notify')
    ).toMatchObject({
      value: 'write:staff_notify',
      label: '员工企微通知推送',
      group: 'write',
      groupLabel: '写入',
    });

    expect(
      NotifyStaffWecomRequestSchema.parse(EXAMPLE_NOTIFY_STAFF_WECOM_REQUEST)
    ).toEqual(EXAMPLE_NOTIFY_STAFF_WECOM_REQUEST);
    expect(
      NotifyStaffWecomResponseSchema.parse(EXAMPLE_NOTIFY_STAFF_WECOM_RESPONSE)
    ).toEqual(EXAMPLE_NOTIFY_STAFF_WECOM_RESPONSE);

    // 默认 msgType = template_card
    expect(
      NotifyStaffWecomRequestSchema.parse({
        wecomUserId: ' zhangsan ',
        title: ' 标题 ',
        body: ' 内容 ',
      })
    ).toEqual({
      wecomUserId: 'zhangsan',
      msgType: 'template_card',
      title: '标题',
      body: '内容',
    });
  });
});

describe('OpenMallNotifyController 与权限/品牌/参数校验', () => {
  it('注册 POST /staff-wecom 路由', () => {
    const meta = (getClassMetadata(WEB_ROUTER_KEY, OpenMallNotifyController) ||
      []) as any[];
    expect(
      meta.map(r => ({
        method: r.method,
        path: r.path,
        requestMethod: r.requestMethod,
      }))
    ).toEqual(
      expect.arrayContaining([
        {
          method: 'staffWecom',
          path: '/staff-wecom',
          requestMethod: 'post',
        },
      ])
    );
  });

  it('缺少 write:staff_notify scope → 403 SCOPE_DENIED，不调用 service', async () => {
    const { svc, sendStaffMessage } = buildHarness();
    const { ctrl, ctx } = makeController(
      { ...CRED_ALL, scopes: ['write:person_bind'] },
      svc
    );
    await ctrl.staffWecom(EXAMPLE_NOTIFY_STAFF_WECOM_REQUEST);
    expect(ctx.status).toBe(403);
    expect(ctx.body).toEqual({
      error: { code: 'SCOPE_DENIED', message: '凭据无此接口权限' },
    });
    expect(sendStaffMessage).not.toHaveBeenCalled();
  });

  it('传 brandId 但凭据无权访问该品牌 → 403 BRAND_MISMATCH', async () => {
    const { svc, sendStaffMessage, audits } = buildHarness();
    const { ctrl, ctx } = makeController(CRED_BRAND_1, svc);
    await ctrl.staffWecom({
      ...EXAMPLE_NOTIFY_STAFF_WECOM_REQUEST,
      brandId: 2,
    });
    expect(ctx.status).toBe(403);
    expect(ctx.body).toEqual({
      error: { code: 'BRAND_MISMATCH', message: '凭据无此品牌权限' },
    });
    expect(sendStaffMessage).not.toHaveBeenCalled();
    expect(audits[0]).toMatchObject({
      queryType: 'notify_staff_wecom',
      result: 'BRAND_MISMATCH',
      rowCount: 0,
    });
  });

  it('参数非法 → 422 INVALID_PARAM', async () => {
    const { svc, sendStaffMessage } = buildHarness();
    const { ctrl, ctx } = makeController(CRED_ALL, svc);
    await ctrl.staffWecom({ wecomUserId: '', title: 't', body: 'b' });
    expect(ctx.status).toBe(422);
    expect(ctx.body.error.code).toBe('INVALID_PARAM');
    expect(sendStaffMessage).not.toHaveBeenCalled();
  });

  it('签名中间件：/open/mall/notify/staff-wecom 缺签名头返回 401', async () => {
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
      url: '/open/mall/notify/staff-wecom',
      status: 200,
      body: undefined,
      get: () => '',
    };
    await mw.resolve()(ctx, next);
    expect(next).not.toHaveBeenCalled();
    expect(ctx.status).toBe(401);
  });
});

describe('MallOpenNotifyService 投递、DRY_RUN 与审计脱敏', () => {
  it('STAFF_WECOM_NOTIFY_DRY_RUN=true 拦截外呼并返回 SENT', async () => {
    process.env.STAFF_WECOM_NOTIFY_DRY_RUN = 'true';
    const { svc, sendStaffMessage, audits, infos } = buildHarness();
    const res = await svc.sendStaffWecom(
      EXAMPLE_NOTIFY_STAFF_WECOM_REQUEST,
      CRED_BRAND_1
    );
    expect(res).toEqual({ status: 'SENT' });
    expect(sendStaffMessage).not.toHaveBeenCalled();
    expect(infos.some(l => l.includes('[dry-run]'))).toBe(true);
    expect(audits[0]).toMatchObject({
      queryType: 'notify_staff_wecom',
      result: 'SENT',
      rowCount: 1,
    });
  });

  it('透传 SENT / 降级 FALLBACK_TEXT / SKIPPED / FAILED 并写脱敏审计（不含完整 body 与 avatarUrl）', async () => {
    const responses = [
      { status: 'SENT' as const },
      { status: 'SENT' as const, error: 'FALLBACK_TEXT: 卡片被拒(errcode=90207)' },
      { status: 'SKIPPED' as const, error: 'SKIPPED_WECOM_NOT_CONFIGURED' },
      { status: 'FAILED' as const, error: 'network timeout' },
    ];
    for (const expected of responses) {
      const sendMock = jest.fn(async () => expected);
      const { svc, audits, infos } = buildHarness(sendMock);
      const res = await svc.sendStaffWecom(
        {
          wecomUserId: 'wx_secret_user_88',
          msgType: 'template_card',
          title: '待办提醒',
          body: '敏感正文内容不应该落入审计日志',
          page: 'pages/task/detail?id=99',
          brandId: 1,
          brandName: '美丽俱乐部',
          avatarUrl: 'https://cdn.example.com/private-avatar-secret.png',
          dedupeKey: 'dk-99',
        },
        CRED_ALL
      );
      expect(res).toEqual(expected);
      expect(NotifyStaffWecomResponseSchema.safeParse(res).success).toBe(true);
      expect(audits).toHaveLength(1);
      const audit = audits[0];
      expect(audit).toMatchObject({
        credentialId: 12,
        appId: 'mall_notify_test',
        queryType: 'notify_staff_wecom',
        result: expected.status,
        rowCount: expected.status === 'SENT' ? 1 : 0,
      });
      expect(audit.query).toEqual({
        wecomUserId: 'wx***88',
        brandId: 1,
        brandName: '美丽俱乐部',
        msgType: 'template_card',
        title: '待办提醒',
        status: expected.status,
        dedupeKey: 'dk-99',
      });
      const serialized = JSON.stringify(audit) + infos.join('\n');
      expect(serialized).not.toContain('wx_secret_user_88');
      expect(serialized).not.toContain('敏感正文内容不应该落入审计日志');
      expect(serialized).not.toContain('private-avatar-secret.png');
    }
  });
});
