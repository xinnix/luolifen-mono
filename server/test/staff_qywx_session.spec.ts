import 'reflect-metadata';
import { getClassMetadata } from '@midwayjs/core';
import { WEB_ROUTER_KEY } from '@midwayjs/core';
import { CoolCommException } from '@cool-midway/core';
import {
  StaffQywxService,
  StaffQywxUnavailableError,
} from '../src/modules/staff/service/qywx';
import {
  WecomApiError,
  WecomNotConfiguredError,
} from '../src/modules/staff/service/wecom_client';
import { AppStaffQywxController } from '../src/modules/staff/controller/app/qywx';

/**
 * 员工端企微会话刷新接口（POST /app/staff/qywx/session）守护：
 * 1. code 经 StaffQywxService.refreshSession → code2Session → GroupWecomService.jscode2session；
 * 2. 缺 code / 超长 / 企微 API 失败映射为可读错误，日志不泄露 code；
 * 3. 仅员工 token（ctx.staff）可调，用户 token 或未登录 401。
 */

const buildQywxService = (
  opts: { jscode2session?: jest.Mock; getMemberMobile?: jest.Mock } = {}
) => {
  const warns: string[] = [];
  const jscode2session =
    opts.jscode2session ?? jest.fn(async () => ({ userid: 'zhangsan' }));
  const getMemberMobile =
    opts.getMemberMobile ?? jest.fn(async () => null);
  const svc = new StaffQywxService();
  (svc as any).groupWecomService = { jscode2session, getMemberMobile };
  (svc as any).logger = {
    warn: (msg: string) => warns.push(String(msg)),
    info: (msg: string) => warns.push(String(msg)),
    error: (msg: string) => warns.push(String(msg)),
  };
  (svc as any).staffStaffEntity = {
    findOneBy: async () => null,
    update: async () => undefined,
  };
  return { svc, jscode2session, warns };
};

describe('StaffQywxService.refreshSession 刷新企微会话', () => {
  it('成功：code 经 jscode2session 建会话，返回 ok + userid，不写 code 日志', async () => {
    const { svc, jscode2session, warns } = buildQywxService({
      jscode2session: jest.fn(async () => ({ userid: 'zhangsan' })),
    });

    await expect(svc.refreshSession('  code-session-1  ')).resolves.toEqual({
      ok: true,
      userid: 'zhangsan',
    });
    expect(jscode2session).toHaveBeenCalledTimes(1);
    expect(jscode2session).toHaveBeenCalledWith('code-session-1');
    expect(warns.join('\n')).not.toContain('code-session-1');
  });

  it('缺少 code / 空白：明确业务错误且不调用企微接口', async () => {
    const { svc, jscode2session } = buildQywxService();
    for (const code of ['', '   ', undefined as any, null as any]) {
      await expect(svc.refreshSession(code)).rejects.toThrow(
        '缺少企业微信登录凭证'
      );
    }
    expect(jscode2session).not.toHaveBeenCalled();
  });

  it('code 超过 512 字符：明确业务错误且不调用企微接口', async () => {
    const { svc, jscode2session } = buildQywxService();
    await expect(svc.refreshSession('x'.repeat(513))).rejects.toThrow(
      '企业微信登录凭证不合法'
    );
    expect(jscode2session).not.toHaveBeenCalled();
  });

  it('jscode2session 业务错误映射为可读提示且日志不含 code 原文', async () => {
    const secretCode = 'very-secret-code-40029';
    const { svc, warns } = buildQywxService({
      jscode2session: jest.fn(async () => {
        throw new WecomApiError(40029, 'invalid code');
      }),
    });
    await expect(svc.refreshSession(secretCode)).rejects.toThrow(
      StaffQywxUnavailableError
    );
    await expect(svc.refreshSession(secretCode)).rejects.toThrow(
      '企业微信登录凭证无效或已过期'
    );
    expect(warns.join('\n')).not.toContain(secretCode);
  });

  it('集团企微未配置 / 未返回 userid 映射为 StaffQywxUnavailableError', async () => {
    const notConfigured = buildQywxService({
      jscode2session: jest.fn(async () => {
        throw new WecomNotConfiguredError();
      }),
    });
    await expect(
      notConfigured.svc.refreshSession('code-a')
    ).rejects.toThrow(StaffQywxUnavailableError);

    const noUserid = buildQywxService({
      jscode2session: jest.fn(async () => ({ userid: '' })),
    });
    await expect(
      noUserid.svc.refreshSession('code-b')
    ).rejects.toThrow(StaffQywxUnavailableError);
  });
});

describe('AppStaffQywxController /session 接口', () => {
  it('路由注册为 POST /session（不挂 IGNORE_TOKEN）', () => {
    const meta = (getClassMetadata(WEB_ROUTER_KEY, AppStaffQywxController) ||
      []) as any[];
    const routes = meta.map(r => ({
      method: r.method,
      path: r.path,
      requestMethod: r.requestMethod,
    }));
    expect(routes).toEqual(
      expect.arrayContaining([
        { method: 'session', path: '/session', requestMethod: 'post' },
      ])
    );
  });

  it('员工 token 有效：委托 refreshSession 并返回 ok 与 userid', async () => {
    const ctrl: any = new AppStaffQywxController();
    ctrl.ctx = { staff: { id: 9 } };
    const refreshSession = jest.fn(async (code: string) => ({
      ok: true,
      userid: 'zhangsan',
    }));
    ctrl.staffQywxService = { refreshSession };

    const res: any = await ctrl.session({ code: 'code-1' });

    expect(refreshSession).toHaveBeenCalledWith('code-1');
    expect(res.code).toBe(1000);
    expect(res.data).toEqual({ ok: true, userid: 'zhangsan' });
  });

  it('非员工 token（ctx.staff 为空）：401 且不调用企微服务', async () => {
    const ctrl: any = new AppStaffQywxController();
    ctrl.ctx = {};
    const refreshSession = jest.fn();
    ctrl.staffQywxService = { refreshSession };

    await expect(ctrl.session({ code: 'code-1' })).rejects.toThrow(
      CoolCommException
    );
    await expect(ctrl.session({ code: 'code-1' })).rejects.toThrow('登录失效~');
    expect(refreshSession).not.toHaveBeenCalled();

    ctrl.ctx = { user: { id: 1 } };
    await expect(ctrl.session({ code: 'code-1' })).rejects.toThrow('登录失效~');
  });

  it('body 缺 code：传空串给服务端校验，返回可读业务错误', async () => {
    const ctrl: any = new AppStaffQywxController();
    ctrl.ctx = { staff: { id: 9 } };
    const { svc } = buildQywxService();
    ctrl.staffQywxService = svc;

    await expect(ctrl.session({})).rejects.toThrow('缺少企业微信登录凭证');
    await expect(ctrl.session(undefined)).rejects.toThrow('缺少企业微信登录凭证');
  });
});
