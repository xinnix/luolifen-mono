import 'reflect-metadata';
import { CoolCommException } from '@cool-midway/core';
import { StaffBXService } from '../src/modules/staff/service/b_x';
import { StaffGuardService } from '../src/modules/staff/service/guard';
import { CouponService } from '../src/modules/coupon/service/coupon';
import { StaffScope } from '../src/modules/staff/service/scope';
import { AppCouponController } from '../src/modules/coupon/controller/app/coupon';

/**
 * 接住清单(D4)单测:存量券核销三态、门店身份校验、范围过滤。
 * 不连数据库;仓库以内存实现替代,行锁以 lock 参数被显式传入来断言。
 */

function scopeOf(partial: Partial<StaffScope>): StaffScope {
  return {
    scopeType: 'STORE',
    adminId: 10,
    staffUserId: 20,
    dealerId: 100,
    dealerName: '门店A',
    isStore: true,
    dealerPath: [1, 50, 100],
    brandIds: [1],
    roles: [],
    name: '店员',
    phone: '13800000000',
    ...partial,
  } as StaffScope;
}

class FakeCouponManager {
  row: any;
  lockModes: string[] = [];
  saved: any[] = [];

  constructor(row: any) {
    this.row = row;
  }

  findOne = jest.fn(async (_entity: any, opts: any) => {
    if (opts?.lock?.mode) this.lockModes.push(opts.lock.mode);
    return this.row ? { ...this.row } : null;
  });

  save = jest.fn(async (_entity: any, row: any) => {
    this.saved.push({ ...row });
    this.row = { ...row };
    return row;
  });
}

function couponService(row: any) {
  const manager = new FakeCouponManager(row);
  const svc = Object.create(CouponService.prototype) as CouponService;
  (svc as any).userCouponEntity = { manager };
  return { svc, manager };
}

describe('存量券核销(三态 + 行锁)', () => {
  const activeRow = {
    id: 7,
    userId: 1,
    couponId: 3,
    status: 0,
    verifyCode: 'ABC123',
  };

  it('非门店身份(无柜台核销资格)时拒绝', async () => {
    const bx = Object.create(StaffBXService.prototype) as StaffBXService;
    const verify = jest.fn();
    (bx as any).couponService = { verifyCoupon: verify };
    // 总部身份不具备门店柜台核销资格
    await expect(
      bx.verifyCoupon(scopeOf({ scopeType: 'HQ', isStore: false }), {
        userCouponId: 7,
        verifyCode: 'ABC123',
      })
    ).rejects.toThrow('仅门店账号可核销券');
    expect(verify).not.toHaveBeenCalled();
  });

  it('越权门店:经销商身份(非门店)不可柜台核销', async () => {
    const bx = Object.create(StaffBXService.prototype) as StaffBXService;
    const verify = jest.fn();
    (bx as any).couponService = { verifyCoupon: verify };
    await expect(
      bx.verifyCoupon(scopeOf({ scopeType: 'DEALER', isStore: false }), {
        userCouponId: 7,
        verifyCode: 'ABC123',
      })
    ).rejects.toThrow('仅门店账号可核销券');
    expect(verify).not.toHaveBeenCalled();
  });

  it('门店员工核销时传入审计身份(员工、门店),且不信任请求体', async () => {
    const bx = Object.create(StaffBXService.prototype) as StaffBXService;
    const verify = jest.fn(async () => ({ id: 7 }));
    (bx as any).couponService = { verifyCoupon: verify };
    await bx.verifyCoupon(scopeOf({ staffUserId: 20, dealerId: 100 }), {
      userCouponId: 7,
      verifyCode: 'ABC123',
    });
    expect(verify).toHaveBeenCalledWith(7, 'ABC123', {
      staffId: 20,
      dealerId: 100,
    });
  });

  it('核销成功:状态置为已使用并写入审计列,走行锁读取', async () => {
    const { svc, manager } = couponService(activeRow);
    const result = await svc.verifyCoupon(7, 'ABC123', {
      staffId: 20,
      dealerId: 100,
    });
    expect(result.status).toBe(1);
    expect(result.verifyStaffId).toBe(20);
    expect(result.verifyDealerId).toBe(100);
    expect(manager.lockModes).toEqual(['pessimistic_write']);
  });

  it('并发:同一张券已被先到的请求核销,后到者拿到已使用而不是重复核销', async () => {
    // 行锁下第二个请求读到的已是 status=1
    const { svc, manager } = couponService({ ...activeRow, status: 1 });
    await expect(
      svc.verifyCoupon(7, 'ABC123', { staffId: 21, dealerId: 100 })
    ).rejects.toThrow('优惠券已使用或已过期');
    expect(manager.saved).toHaveLength(0);
    expect(manager.lockModes).toEqual(['pessimistic_write']);
  });

  it('核销码错误时不改变券状态', async () => {
    const { svc, manager } = couponService(activeRow);
    await expect(
      svc.verifyCoupon(7, 'WRONG', { staffId: 20, dealerId: 100 })
    ).rejects.toThrow('核销码错误');
    expect(manager.saved).toHaveLength(0);
  });

  it('装饰器把 queryRunner 追加到审计位时不误当审计身份写库(旧两参调用方)', async () => {
    const { svc, manager } = couponService(activeRow);
    // 模拟 CoolTransaction 追加 runner:两参调用时 runner 落在 audit 位
    const runner = { manager };
    const result = await svc.verifyCoupon(7, 'ABC123', runner as any);
    expect(result.status).toBe(1);
    expect(result.verifyStaffId).toBeUndefined();
    expect(result.verifyDealerId).toBeUndefined();
    expect(manager.lockModes).toEqual(['pessimistic_write']);
  });

  it('审计参数缺省时保持旧语义(仅改状态,不写审计列)', async () => {
    const { svc, manager } = couponService(activeRow);
    const result = await svc.verifyCoupon(7, 'ABC123');
    expect(result.status).toBe(1);
    expect(result.verifyStaffId).toBeUndefined();
    expect(manager.lockModes).toEqual(['pessimistic_write']);
  });
});

describe('员工登录态守卫(StaffGuardService.currentScope)', () => {
  it('无员工 token 时直接拒绝', async () => {
    const guard = Object.create(StaffGuardService.prototype) as StaffGuardService;
    (guard as any).ctx = { staff: undefined };
    await expect(guard.currentScope()).rejects.toThrow('登录失效');
  });

  it('员工账号已停用或无范围时拒绝', async () => {
    const guard = Object.create(StaffGuardService.prototype) as StaffGuardService;
    (guard as any).ctx = { staff: { id: 20 } };
    (guard as any).staffScopeService = {
      resolveByStaffUserId: async () => null,
    };
    await expect(guard.currentScope()).rejects.toThrow('账号不可用');
  });
});

describe('范围过滤(StaffGuardService.inDealerScope)', () => {
  const guard = Object.create(StaffGuardService.prototype) as StaffGuardService;

  it('HQ 可见全部经销商', () => {
    expect(
      guard.inDealerScope(scopeOf({ scopeType: 'HQ' }), 999, [1, 999])
    ).toBe(true);
  });

  it('DEALER 可见本级及下级,不可见同级其他分支', () => {
    const s = scopeOf({ scopeType: 'DEALER', dealerId: 50, isStore: false });
    expect(guard.inDealerScope(s, 100, [1, 50, 100])).toBe(true);
    expect(guard.inDealerScope(s, 200, [1, 60, 200])).toBe(false);
  });

  it('STORE 仅可见本店', () => {
    const s = scopeOf({ scopeType: 'STORE', dealerId: 100 });
    expect(guard.inDealerScope(s, 100, [1, 50, 100])).toBe(true);
    expect(guard.inDealerScope(s, 101, [1, 50, 101])).toBe(false);
  });

  it('requireStore 与 requireGuide 对非门店/非美导身份报错', () => {
    expect(() =>
      guard.requireStore(scopeOf({ isStore: false, scopeType: 'DEALER' }))
    ).toThrow(CoolCommException);
    expect(() => guard.requireGuide(scopeOf({ guideId: undefined }))).toThrow(
      '仅美导可登记业绩'
    );
  });
});

describe('旧 app 验券路由收口', () => {
  it('用户端不再暴露 verifyCoupon,核销统一走员工路由', () => {
    expect((AppCouponController.prototype as any).verifyCoupon).toBeUndefined();
    expect((AppCouponController.prototype as any).myCoupons).toBeDefined();
  });
});

describe('端到端:存量券核销切片(守卫 → 服务 → 行锁写入)', () => {
  it('门店员工扫码核销一张券,审计身份与状态一并落库', async () => {
    const guard = Object.create(StaffGuardService.prototype) as StaffGuardService;
    const scope = scopeOf({ staffUserId: 20, dealerId: 100 });
    // 守卫放行后,服务层以审计身份调用券核销
    (guard as any).currentScope = async () => scope;
    const { svc, manager } = couponService({
      id: 7,
      userId: 1,
      couponId: 3,
      status: 0,
      verifyCode: 'ABC123',
    });
    const bx = Object.create(StaffBXService.prototype) as StaffBXService;
    (bx as any).couponService = svc;

    const who = await guard.currentScope();
    const result = await bx.verifyCoupon(who, {
      userCouponId: 7,
      verifyCode: 'ABC123',
    });
    expect(result.status).toBe(1);
    expect(result.verifyStaffId).toBe(20);
    expect(result.verifyDealerId).toBe(100);
    expect(manager.lockModes).toEqual(['pessimistic_write']);
  });
});
