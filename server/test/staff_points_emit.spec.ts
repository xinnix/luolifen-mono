import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import {
  OUTBOX_EVENT_TYPES,
  OUTBOX_PAYLOAD_CONTRACT,
} from '../src/modules/mall/open_mall_contract';
import { UserAccountService } from '../src/modules/user/service/account';

/**
 * D5-A 员工积分埋点单测（staff.points_changed）：
 * - 契约登记：OUTBOX_EVENT_TYPES/OUTBOX_PAYLOAD_CONTRACT 有 staff.points_changed，
 *   声明键 9 个与任务键表一字不差；
 * - 挂起激活（activatePendingSalePoints）：激活提交后同事务 emit（queryRunner 同一实例），
 *   credentialId=挂起记录 id 字符串化、amount=激活数额、identityExtId=expert 档案 id
 *   （user_info.identityId，非 user_info.id）、dedupeKey=staff-points-activate-<id>；
 * - 退货扣回（emitStaffPointsChanged RETURN）：amount 负数透传，dedupeKey/凭证由调用方带；
 * - 身份解析失败（非 expert 档案）：跳过不 emit、不抛错（不阻断激活主流程）；
 * - 夹具导出：fixtures/staff-points-payloads.json 两份真实形状，键集 ⊆ 契约。
 * emit 落行行为（同事务写 outbox 行）由 queryRunner 参数传递保证；MallOutboxService.emit mock 断言。
 */

const contractDeclared = (type: string, payload: Record<string, unknown>) => {
  const declared = OUTBOX_PAYLOAD_CONTRACT[type as keyof typeof OUTBOX_PAYLOAD_CONTRACT] ?? [];
  return Object.keys(payload).filter(k => !declared.includes(k));
};

const SOURCE_ROOT = path.join(__dirname, '..');
const sourceOf = (rel: string) =>
  fs.readFileSync(path.join(SOURCE_ROOT, rel), 'utf8');

/** mock queryRunner（CoolTransaction 运行时注入的同一形态） */
function fakeQueryRunner() {
  const manager: any = {
    findOne: jest.fn(),
    count: jest.fn(async () => 0),
    save: jest.fn(async (_e: any, v: any) => v),
    insert: jest.fn(async () => undefined),
    getRepository: jest.fn(),
  };
  return { manager };
}

describe('staff.points_changed 契约登记', () => {
  it('OUTBOX_EVENT_TYPES 注册事件键', () => {
    expect(OUTBOX_EVENT_TYPES.STAFF_POINTS_CHANGED).toBe('staff.points_changed');
  });

  it('OUTBOX_PAYLOAD_CONTRACT 声明键与任务键表一字不差（9 键）', () => {
    expect(OUTBOX_PAYLOAD_CONTRACT[OUTBOX_EVENT_TYPES.STAFF_POINTS_CHANGED]).toEqual([
      'brandId', 'identityType', 'identityExtId', 'credentialId', 'amount',
      'sourceType', 'sourceId', 'dealerExternalId', 'dealerPath',
    ]);
  });
});

describe('挂起激活埋点（activatePendingSalePoints）', () => {
  const buildAccountService = () => {
    const emits: any[] = [];
    const svc: any = new UserAccountService();
    (svc as any).mallOutboxService = {
      emit: jest.fn(async (p: any) => {
        emits.push(p);
      }),
    };
    return { svc, emits };
  };

  it('激活提交后同事务 emit：凭证=挂起记录 id、amount=数额、identityExtId=expert 档案 id', async () => {
    const { svc, emits } = buildAccountService();
    const qr = fakeQueryRunner();
    const pendingRecord = {
      id: 555,
      source: 'SALE_RECOMMEND',
      status: 0,
      userId: 9,
      brandId: 1,
      points: 20,
      phone: '13800000001',
    };
    // 顺序取行：挂起记录（锁）→ user_info → user_expert
    qr.manager.findOne
      .mockResolvedValueOnce(pendingRecord)
      .mockResolvedValueOnce({ id: 9, identity: 'expert', identityId: 301 })
      .mockResolvedValueOnce({ id: 301, dealerId: 88, name: '王小丽' });
    (svc as any).addPointsToAccountWithLock = jest.fn(async () => undefined);

    await svc.activatePendingSalePoints(555, qr as any);

    expect(emits).toHaveLength(1);
    const emitParams = emits[0];
    expect(emitParams.type).toBe(OUTBOX_EVENT_TYPES.STAFF_POINTS_CHANGED);
    expect(emitParams.dedupeKey).toBe('staff-points-activate-555');
    expect(emitParams.queryRunner).toBe(qr); // 同事务：激活回滚事件行同回滚
    expect(emitParams.relatedId).toBe(555);
    expect(emitParams.payload).toMatchObject({
      brandId: 1,
      identityType: 'expert',
      identityExtId: 301, // user_expert.id（user_info.identityId），非 user_info.id=9
      credentialId: '555', // 挂起记录 id 字符串化
      amount: 20,
      sourceType: 'ACTIVATE',
      sourceId: '555',
      dealerExternalId: 88,
      dealerPath: [88],
    });
    expect(contractDeclared(emitParams.type, emitParams.payload)).toEqual([]);
  });

  it('领取人非美容师档案：跳过 emit 且不抛错（激活主流程不受影响）', async () => {
    const { svc, emits } = buildAccountService();
    const qr = fakeQueryRunner();
    qr.manager.findOne
      .mockResolvedValueOnce({
        id: 556,
        source: 'SALE_RECOMMEND',
        status: 0,
        userId: 10,
        brandId: 1,
        points: 20,
      })
      .mockResolvedValueOnce({ id: 10, identity: null, identityId: null }); // 数据异常行
    (svc as any).addPointsToAccountWithLock = jest.fn(async () => undefined);

    await expect(
      svc.activatePendingSalePoints(556, qr as any)
    ).resolves.toBeUndefined();
    expect(emits).toHaveLength(0);
  });

  it('身份解析抛错：事件发送失败被吞掉，激活主流程不阻断', async () => {
    const { svc, emits } = buildAccountService();
    const qr = fakeQueryRunner();
    qr.manager.findOne
      .mockResolvedValueOnce({
        id: 557,
        source: 'SALE_RECOMMEND',
        status: 0,
        userId: 11,
        brandId: 1,
        points: 20,
      })
      .mockRejectedValueOnce(new Error('db jitter')); // user_info 查询失败
    (svc as any).addPointsToAccountWithLock = jest.fn(async () => undefined);

    await expect(
      svc.activatePendingSalePoints(557, qr as any)
    ).resolves.toBeUndefined();
    expect(emits).toHaveLength(0);
  });
});

describe('退货扣回埋点（emitStaffPointsChanged RETURN）', () => {
  it('amount 负数透传：凭证=RETURN 负流水 id、sourceId=退货单 id、同事务', async () => {
    const emits: any[] = [];
    const svc: any = new UserAccountService();
    (svc as any).mallOutboxService = {
      emit: jest.fn(async (p: any) => {
        emits.push(p);
      }),
    };
    const qr = fakeQueryRunner();
    qr.manager.findOne
      .mockResolvedValueOnce({ id: 9, identity: 'expert', identityId: 301 })
      .mockResolvedValueOnce({ id: 301, dealerId: 88, name: '王小丽' });

    await svc.emitStaffPointsChanged(qr as any, {
      brandId: 1,
      userId: 9,
      credentialId: '8823',
      amount: -20,
      sourceType: 'RETURN',
      sourceId: '55',
      dedupeKey: 'staff-points-return-8823',
      relatedId: 8823,
    });

    expect(emits).toHaveLength(1);
    const emitParams = emits[0];
    expect(emitParams.type).toBe(OUTBOX_EVENT_TYPES.STAFF_POINTS_CHANGED);
    expect(emitParams.dedupeKey).toBe('staff-points-return-8823');
    expect(emitParams.queryRunner).toBe(qr);
    expect(emitParams.payload).toMatchObject({
      identityType: 'expert',
      identityExtId: 301,
      credentialId: '8823',
      amount: -20,
      sourceType: 'RETURN',
      sourceId: '55',
      dealerExternalId: 88,
      dealerPath: [88],
    });
    expect(contractDeclared(emitParams.type, emitParams.payload)).toEqual([]);
  });
});

describe('埋点与业务事务耦合（源码守护，照 open_notify_outbox 同款思路）', () => {
  it('account.ts 挂起激活的 emitStaffPointsChanged 调用块携带 queryRunner', () => {
    const source = sourceOf('src/modules/user/service/account.ts');
    const activateStart = source.indexOf('async activatePendingSalePoints');
    const activateSection = source.slice(activateStart, activateStart + 2500);
    expect(activateSection).toContain('emitStaffPointsChanged(queryRunner, {');
  });

  it('return.ts 销售池回收的 emitStaffPointsChanged 调用块携带 queryRunner 且 amount 为负', () => {
    const source = sourceOf('src/modules/inventory/service/return.ts');
    const emitStart = source.indexOf('emitStaffPointsChanged(queryRunner, {');
    expect(emitStart).toBeGreaterThan(0);
    const section = source.slice(emitStart, emitStart + 700);
    expect(section).toContain('amount: -reclaim.points');
    expect(section).toContain("sourceType: 'RETURN'");
    expect(section).toContain('staff-points-return-');
  });

  it('deductUserPointsInTransaction 返回 recordId（负流水凭证），源码含落行回传', () => {
    const source = sourceOf('src/modules/user/service/account.ts');
    expect(source).toContain('recordId: savedRecord.id');
  });
});

describe('夹具导出（商城 ITEMCODE_EVENT_PAYLOAD_EXAMPLES 镜像源）', () => {
  const fixturesPath = path.join(
    SOURCE_ROOT,
    'test/fixtures/staff-points-payloads.json'
  );

  it('fixtures 存在 ACTIVATE/RETURN 两份真实形状，键集 ⊆ 契约、类型与契约值域一致', () => {
    const fixtures = JSON.parse(fs.readFileSync(fixturesPath, 'utf8'));
    const examples = fixtures.examples;
    expect(Object.keys(examples).sort()).toEqual(['ACTIVATE', 'RETURN']);
    for (const [name, payload] of Object.entries<any>(examples)) {
      expect(contractDeclared(OUTBOX_EVENT_TYPES.STAFF_POINTS_CHANGED, payload)).toEqual([]);
      expect(typeof payload.credentialId).toBe('string');
      expect(typeof payload.identityExtId).toBe('number');
      expect(['guide', 'expert']).toContain(payload.identityType);
      expect(['VERIFY', 'ACTIVATE', 'RETURN']).toContain(payload.sourceType);
      expect(Number.isInteger(payload.amount)).toBe(true);
      if (name === 'RETURN') {
        expect(payload.amount).toBeLessThan(0);
      } else {
        expect(payload.amount).toBeGreaterThan(0);
      }
      expect(Array.isArray(payload.dealerPath)).toBe(true);
    }
  });
});
