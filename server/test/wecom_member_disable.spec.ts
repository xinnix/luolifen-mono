import 'reflect-metadata';
import { WecomMemberDisableService } from '../src/modules/wecomorg/service/member_disable';
import { WecomOrgApiError } from '../src/modules/wecomorg/service/client';
import { createFakeRepo } from './person_test_helpers';

/**
 * 离职联动停用企微成员服务单测（不连库不触网）：
 * - 使用通讯录同步写凭据，逐个调用 user/update 传 { userid, enable: 0 }；
 * - userid 去重、去空；
 * - 凭据未配置 / 企微报错（如 60111 成员不存在）/ 查询配置异常 → 不抛错，
 *   按 userid 汇总 failures 并记 warn 日志。
 */

function buildService(opts: { configs?: any[]; client?: any } = {}) {
  const svc = new WecomMemberDisableService();
  (svc as any).configEntity = createFakeRepo(opts.configs ?? []);
  const warns: string[] = [];
  (svc as any).logger = {
    warn: (...args: any[]) => warns.push(args.map(String).join(' ')),
    info: () => undefined,
    error: () => undefined,
  };
  const calls: any[] = [];
  const client =
    opts.client ??
    {
      updateUser: async (payload: any) => {
        calls.push(payload);
        return { errcode: 0 };
      },
    };
  const createWriteClient = jest.fn(() => client);
  (svc as any).createWriteClient = createWriteClient;
  return { svc, calls, warns, createWriteClient };
}

describe('WecomMemberDisableService.disableMembers', () => {
  it('逐个调用 user/update 传 { userid, enable: 0 }，去重去空并汇总成功', async () => {
    const { svc, calls, createWriteClient } = buildService({
      configs: [{ id: 1, corpId: 'ww_corp', secret: 'sync_secret_123' }],
    });
    const res = await svc.disableMembers([
      'wx_a',
      ' wx_b ',
      'wx_a',
      '',
      null as any,
    ]);
    expect(createWriteClient).toHaveBeenCalledWith({
      corpId: 'ww_corp',
      secret: 'sync_secret_123',
    });
    expect(calls).toEqual([
      { userid: 'wx_a', enable: 0 },
      { userid: 'wx_b', enable: 0 },
    ]);
    expect(res).toEqual({ disabled: ['wx_a', 'wx_b'], failures: [] });
  });

  it('单个 userid 失败（errcode 60111）不抛错、不影响其余成员，失败明细含 errcode 并记 warn', async () => {
    const calls: any[] = [];
    const client = {
      updateUser: async (payload: any) => {
        calls.push(payload);
        if (payload.userid === 'wx_missing') {
          throw new WecomOrgApiError(
            '企微 API 失败：/cgi-bin/user/update errcode=60111 errmsg=userid not found',
            { errcode: 60111, errmsg: 'userid not found', api: '/cgi-bin/user/update' }
          );
        }
        return { errcode: 0 };
      },
    };
    const { svc, warns } = buildService({
      configs: [{ id: 1, corpId: 'ww_corp', secret: 'sync_secret_123' }],
      client,
    });
    const res = await svc.disableMembers(['wx_ok', 'wx_missing']);
    expect(calls).toHaveLength(2);
    expect(res.disabled).toEqual(['wx_ok']);
    expect(res.failures).toEqual([
      {
        userid: 'wx_missing',
        reason: 'errcode=60111 errmsg=userid not found',
        errcode: 60111,
      },
    ]);
    expect(warns.some(w => w.includes('wx_missing') && w.includes('60111'))).toBe(true);
  });

  it('通讯录同步凭据未配置：不建客户端不抛错，逐 userid 记入 failures 并 warn', async () => {
    const { svc, warns, createWriteClient } = buildService({ configs: [] });
    const res = await svc.disableMembers(['wx_a', 'wx_b']);
    expect(createWriteClient).not.toHaveBeenCalled();
    expect(res.disabled).toEqual([]);
    expect(res.failures).toHaveLength(2);
    expect(res.failures.map(f => f.userid)).toEqual(['wx_a', 'wx_b']);
    for (const f of res.failures) {
      expect(f.reason).toContain('未配置企微通讯录同步凭据');
      expect(f.errcode).toBeUndefined();
    }
    expect(warns.length).toBe(2);
  });

  it('空 userid 列表直接返回，不查配置不建客户端', async () => {
    const { svc, createWriteClient } = buildService({ configs: [] });
    const res = await svc.disableMembers([]);
    expect(res).toEqual({ disabled: [], failures: [] });
    expect(createWriteClient).not.toHaveBeenCalled();
  });

  it('读取配置仓库异常：不抛错，逐 userid 记入 failures 并 warn', async () => {
    const { svc, warns } = buildService();
    (svc as any).configEntity = {
      find: async () => {
        throw new Error('db down');
      },
    };
    const res = await svc.disableMembers(['wx_a']);
    expect(res.disabled).toEqual([]);
    expect(res.failures).toHaveLength(1);
    expect(res.failures[0].userid).toBe('wx_a');
    expect(res.failures[0].reason).toContain('db down');
    expect(warns.some(w => w.includes('wx_a'))).toBe(true);
  });
});
