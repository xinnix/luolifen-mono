import * as fs from 'fs';
import * as path from 'path';
import {
  BackfillInput,
  BackfillPlan,
  buildPersonExport,
  detectSystemAccount,
  isRealUnionid,
  maskPhone,
  normalizePhone,
  planPersonBackfill,
} from '../src/modules/base/person_backfill';

/**
 * 人员主档（批 1）回填逻辑单测：不连真实数据库。
 * 覆盖手机号规范化、公用号判定、同号同名/异名分支、占位 unionid 排除、
 * 匹配优先级、人工清单输出、幂等重跑不重复建 person，以及 DDL/实体一致性守护。
 */

/** 按 apply 语义把计划回灌进快照，用于模拟重复执行 */
function applyPlanToSnapshot(input: BackfillInput, plan: BackfillPlan): BackfillInput {
  const next: BackfillInput = {
    baseUsers: (input.baseUsers ?? []).map(r => ({ ...r })),
    guides: (input.guides ?? []).map(r => ({ ...r })),
    experts: (input.experts ?? []).map(r => ({ ...r })),
    staffs: (input.staffs ?? []).map(r => ({ ...r })),
    userInfos: (input.userInfos ?? []).map(r => ({ ...r })),
    dealerPhones: input.dealerPhones ?? [],
    persons: [...(input.persons ?? []), ...plan.newPersons.map((p, i) => ({
      id: 1000 + i,
      name: p.name,
      phone: p.phone,
      phoneKind: p.phoneKind,
      status: p.status,
      mergedIntoId: p.mergedIntoId,
    }))],
    identities: [...(input.identities ?? [])],
  };
  const refToId = new Map<string, number>();
  plan.newPersons.forEach((p, i) => refToId.set(p.key, 1000 + i));
  const tables: Array<[string, any[]]> = [
    ['base_sys_user', next.baseUsers!],
    ['user_guide', next.guides!],
    ['user_expert', next.experts!],
    ['staff_staff', next.staffs!],
    ['user_info', next.userInfos!],
  ];
  const tableMap = new Map(tables);
  for (const b of plan.bindings) {
    const ref = b.personRef.startsWith('new:')
      ? refToId.get(b.personRef)!
      : Number(b.personRef.slice(2));
    refToId.set(b.personRef, ref);
    const row = tableMap.get(b.sourceTable)!.find(r => r.id === b.sourceId);
    row.personId = ref;
  }
  for (const it of plan.identities) {
    const ref = it.personRef.startsWith('new:')
      ? refToId.get(it.personRef)!
      : Number(it.personRef.slice(2));
    next.identities!.push({
      personId: ref,
      identityType: it.identityType,
      identityValue: it.identityValue,
      sourceTable: it.sourceTable,
      sourceId: it.sourceId,
      isShared: it.isShared,
    });
  }
  // 同步模拟存量标记刷新
  for (const u of plan.refresh?.personPhoneKind ?? []) {
    const p = next.persons!.find(x => Number(x.id) === u.personId);
    if (p) p.phoneKind = u.to;
  }
  for (const u of plan.refresh?.identityShared ?? []) {
    const it = next.identities!.find(
      x =>
        (u.identityId != null && x.id === u.identityId) ||
        (x.personId === u.personId &&
          x.sourceTable === u.sourceTable &&
          x.sourceId === u.sourceId &&
          x.identityType === u.identityType &&
          x.identityValue === u.identityValue)
    );
    if (it) it.isShared = u.to;
  }
  return next;
}

describe('手机号规范化', () => {
  it('trim、去空格连字符、去 +86 / 0086 前缀', () => {
    expect(normalizePhone(' 13800138000 ')).toBe('13800138000');
    expect(normalizePhone('138-0013-8000')).toBe('13800138000');
    expect(normalizePhone('138 0013 8000')).toBe('13800138000');
    expect(normalizePhone('+86 13800138000')).toBe('13800138000');
    expect(normalizePhone('+8613800138000')).toBe('13800138000');
    expect(normalizePhone('008613800138000')).toBe('13800138000');
    expect(normalizePhone('0086 138-0013-8000')).toBe('13800138000');
  });

  it('校验 ^1[3-9]\\d{9}$，空/非法返回 null', () => {
    expect(normalizePhone(null)).toBeNull();
    expect(normalizePhone('')).toBeNull();
    expect(normalizePhone('   ')).toBeNull();
    expect(normalizePhone('12800128000')).toBeNull(); // 第二位 2 不合法
    expect(normalizePhone('1380013800')).toBeNull(); // 10 位
    expect(normalizePhone('138001380001')).toBeNull(); // 12 位
    expect(normalizePhone('abc')).toBeNull();
  });

  it('脱敏展示', () => {
    expect(maskPhone('13800138000')).toBe('138****8000');
    expect(maskPhone('+86 138-0013-8000')).toBe('138****8000');
    expect(maskPhone('')).toBe('');
  });
});

describe('占位 unionid 排除', () => {
  it('admin-* / demo-* / qywx-* / 空 不参与 unionid 匹配', () => {
    expect(isRealUnionid('admin-12')).toBe(false);
    expect(isRealUnionid('demo-staff-1')).toBe(false);
    expect(isRealUnionid('qywx-abc')).toBe(false);
    expect(isRealUnionid('')).toBe(false);
    expect(isRealUnionid(null)).toBe(false);
    expect(isRealUnionid('oXyZ123456')).toBe(true);
  });

  it('staff 占位 unionid 不会被 unionid 匹配命中，回落手机号', () => {
    const plan = planPersonBackfill({
      baseUsers: [
        { id: 1, username: 'zhangsan', name: '张三', phone: '13800138000' },
      ],
      staffs: [
        {
          id: 10,
          phone: '13800138000',
          adminId: null,
          unionid: 'admin-1',
          openid: '',
          nickname: '张三',
        },
      ],
    });
    expect(plan.bindings).toHaveLength(2);
    const staffBinding = plan.bindings.find(b => b.sourceTable === 'staff_staff')!;
    expect(staffBinding.rule).toBe('phone_unique');
    const staffIdentity = plan.identities.find(i => i.sourceTable === 'staff_staff')!;
    expect(staffIdentity.identityType).toBe('phone');
    expect(plan.newPersons).toHaveLength(1);
  });

  it('两条 staff 仅 admin- 占位 unionid 相同不会被误并为同一人', () => {
    const plan = planPersonBackfill({
      staffs: [
        { id: 1, phone: '13800138000', adminId: null, unionid: 'admin-9', nickname: '甲' },
        { id: 2, phone: '', adminId: null, unionid: 'admin-9', nickname: '乙' },
      ],
    });
    expect(
      plan.manual.find(m => m.sourceTable === 'staff_staff' && m.sourceId === 2)!
        .reasonCode
    ).toBe('NO_PHONE_NO_ADMIN');
  });
});

describe('系统内置/机器人账号打标排除', () => {
  it('username=admin、robot 前缀、超管角色、名称含机器人均排除；guide_/expert_ 不排除', () => {
    expect(detectSystemAccount({ id: 1, username: 'admin' })).toBeTruthy();
    expect(detectSystemAccount({ id: 2, username: 'robot_1' })).toBeTruthy();
    expect(detectSystemAccount({ id: 3, username: 'bot' })).toBeTruthy();
    expect(
      detectSystemAccount({ id: 4, username: 'someone', roleNames: ['超管'] })
    ).toBeTruthy();
    expect(
      detectSystemAccount({ id: 5, username: 'someone', name: '客服机器人' })
    ).toBeTruthy();
    expect(detectSystemAccount({ id: 6, username: 'guide_G001' })).toBeNull();
    expect(detectSystemAccount({ id: 7, username: 'expert_E001' })).toBeNull();
  });

  it('排除账号不进主档，但在人工清单标记 SYSTEM_ACCOUNT', () => {
    const plan = planPersonBackfill({
      baseUsers: [
        { id: 1, username: 'admin', name: '超级管理员', phone: '18000000000' },
        { id: 2, username: 'zhangsan', name: '张三', phone: '13800138000' },
      ],
    });
    expect(plan.newPersons).toHaveLength(1);
    expect(plan.newPersons[0].phone).toBe('13800138000');
    expect(plan.stats.excludedSystem).toBe(1);
    const sys = plan.manual.find(m => m.sourceId === 1)!;
    expect(sys.reasonCode).toBe('SYSTEM_ACCOUNT');
    expect(sys.phone).toBe('180****0000');
  });
});

describe('公用号判定', () => {
  it('单 person 手机号命中 dealer_dealer.phone → 仍为 personal，不标 shared、不进人工清单', () => {
    const plan = planPersonBackfill({
      dealerPhones: ['0571-88888888', '13900139000'],
      baseUsers: [
        { id: 1, username: 'u1', name: '张三', phone: '13900139000' },
      ],
    });
    expect(plan.newPersons).toHaveLength(1);
    expect(plan.newPersons[0].phoneKind).toBe('personal');
    expect(plan.bindings).toHaveLength(1);
    expect(plan.bindings[0].rule).toBe('new_person_phone');
    const phoneIdentity = plan.identities.find(
      i => i.sourceTable === 'base_sys_user' && i.identityType === 'phone'
    )!;
    expect(phoneIdentity.isShared).toBe(0);
    expect(plan.manual.filter(m => m.reasonCode === 'SHARED_PHONE')).toHaveLength(0);
    // dealer 命中仅作为提示统计，不影响标记
    expect(plan.refresh.stats.dealerHintPersons).toBe(0);
    expect(plan.refresh.stats.sharedPhoneCount).toBe(0);
  });

  it('同号同名且命中 dealer_dealer.phone → 归并为一个 personal person，不算 shared', () => {
    const plan = planPersonBackfill({
      dealerPhones: ['13900139000'],
      baseUsers: [
        { id: 1, username: 'u1', name: '张三', phone: '13900139000' },
        { id: 2, username: 'u2', name: '张三', phone: '139-0013-9000' },
      ],
    });
    expect(plan.newPersons).toHaveLength(1);
    expect(plan.newPersons[0].phoneKind).toBe('personal');
    expect(plan.bindings).toHaveLength(2);
    expect(new Set(plan.bindings.map(b => b.personRef)).size).toBe(1);
    expect(plan.bindings[0].rule).toBe('new_person_phone');
    expect(plan.bindings[1].rule).toBe('phone_unique');
    expect(plan.identities.every(i => i.isShared === 0)).toBe(true);
    expect(plan.manual).toHaveLength(0);
  });

  it('同号异名（非 dealer 电话）也判定 shared，不合并，双方进人工清单', () => {
    const plan = planPersonBackfill({
      baseUsers: [
        { id: 1, username: 'u1', name: '张三', phone: '13800138000' },
        { id: 2, username: 'u2', name: '李四', phone: '13800138000' },
      ],
    });
    expect(plan.newPersons).toHaveLength(2);
    expect(plan.newPersons.every(p => p.phoneKind === 'shared')).toBe(true);
    expect(plan.manual.filter(m => m.reasonCode === 'SHARED_PHONE')).toHaveLength(2);
    expect(plan.manual.find(m => m.sourceId === 1)!.phone).toBe('138****8000');
  });

  it('同号异名时母公司号不自动吞并 guide/expert/staff，走人工 SHARED_PHONE', () => {
    const plan = planPersonBackfill({
      baseUsers: [
        { id: 1, username: 'u1', name: '张三', phone: '13800138000' },
        { id: 2, username: 'u2', name: '李四', phone: '13800138000' },
      ],
      experts: [{ id: 11, name: '张三', phone: '13800138000' }],
      staffs: [{ id: 21, phone: '13800138000', adminId: null, nickname: '张三' }],
    });
    const expManual = plan.manual.find(
      m => m.sourceTable === 'user_expert' && m.sourceId === 11
    )!;
    expect(expManual.reasonCode).toBe('SHARED_PHONE');
    const staffManual = plan.manual.find(
      m => m.sourceTable === 'staff_staff' && m.sourceId === 21
    )!;
    expect(staffManual.reasonCode).toBe('SHARED_PHONE');
    // expert/staff 不自动绑定到共享 person
    expect(
      plan.bindings.filter(
        b => b.sourceTable === 'user_expert' || b.sourceTable === 'staff_staff'
      )
    ).toHaveLength(0);
  });
});

describe('同号同名 base_sys_user 合并为一个 person', () => {
  it('多条 base 账号挂同一 person，各自记 identity', () => {
    const plan = planPersonBackfill({
      baseUsers: [
        { id: 1, username: 'zs1', name: '张三', phone: '13800138000' },
        { id: 2, username: 'zs2', name: '张三', phone: '+86 138-0013-8000' },
        { id: 3, username: 'zs3', name: ' 张三 ', phone: '138 0013 8000' },
      ],
    });
    expect(plan.newPersons).toHaveLength(1);
    expect(plan.newPersons[0].phoneKind).toBe('personal');
    const refs = plan.bindings.map(b => b.personRef);
    expect(new Set(refs).size).toBe(1);
    expect(plan.bindings[0].rule).toBe('new_person_phone');
    expect(plan.bindings[1].rule).toBe('phone_unique');
    expect(plan.bindings[2].rule).toBe('phone_unique');
    expect(plan.identities).toHaveLength(3);
    expect(plan.identities.every(i => i.identityType === 'phone')).toBe(true);
    expect(plan.identities.every(i => i.identityValue === '13800138000')).toBe(true);
    expect(plan.manual).toHaveLength(0);
  });

  it('base 同号同名 + staff 同号同人 → 同一 person', () => {
    const plan = planPersonBackfill({
      baseUsers: [
        { id: 1, username: 'zs1', name: '张三', phone: '13800138000' },
        { id: 2, username: 'zs2', name: '张三', phone: '13800138000' },
      ],
      staffs: [
        { id: 11, phone: '13800138000', adminId: 1, nickname: '张三' },
        { id: 12, phone: '13800138000', adminId: null, nickname: '张三' },
      ],
    });
    expect(plan.newPersons).toHaveLength(1);
    expect(new Set(plan.bindings.map(b => b.personRef)).size).toBe(1);
    expect(
      plan.bindings.find(b => b.sourceTable === 'staff_staff' && b.sourceId === 11)!.rule
    ).toBe('admin_id');
    expect(
      plan.bindings.find(b => b.sourceTable === 'staff_staff' && b.sourceId === 12)!.rule
    ).toBe('phone_unique');
  });
});

describe('guide / expert 回填规则', () => {
  it('adminUserId 直接键优先，其次 phone 唯一命中，无命中新建 person', () => {
    const plan = planPersonBackfill({
      baseUsers: [
        { id: 1, username: 'g1', name: '美导甲', phone: '13800138001' },
        { id: 2, username: 'e1', name: '美容师乙', phone: '13800138002' },
      ],
      guides: [
        { id: 10, name: '美导甲', phone: '13800138009', adminUserId: 1 },
        { id: 11, name: '美导甲', phone: '13800138001', adminUserId: null },
      ],
      experts: [
        { id: 20, name: '美容师乙', phone: '13800138002', adminUserId: null },
        { id: 21, name: '美容师丙', phone: '13800138003', adminUserId: null },
        { id: 22, name: '无号美容师', phone: '', adminUserId: null },
      ],
    });
    const base1 = plan.bindings.find(b => b.sourceTable === 'base_sys_user' && b.sourceId === 1)!.personRef;
    const base2 = plan.bindings.find(b => b.sourceTable === 'base_sys_user' && b.sourceId === 2)!.personRef;
    const g10 = plan.bindings.find(b => b.sourceTable === 'user_guide' && b.sourceId === 10)!;
    expect(g10.personRef).toBe(base1);
    expect(g10.rule).toBe('admin_user_id');
    const g11 = plan.bindings.find(b => b.sourceTable === 'user_guide' && b.sourceId === 11)!;
    expect(g11.personRef).toBe(base1);
    expect(g11.rule).toBe('phone_unique');
    const e20 = plan.bindings.find(b => b.sourceTable === 'user_expert' && b.sourceId === 20)!;
    expect(e20.personRef).toBe(base2);
    expect(e20.rule).toBe('phone_unique');
    const e21 = plan.bindings.find(b => b.sourceTable === 'user_expert' && b.sourceId === 21)!;
    expect(e21.rule).toBe('new_person_phone');
    expect(plan.newPersons.find(p => p.phone === '13800138003')).toBeTruthy();
    // 空手机号且无 adminUserId 进人工
    const m22 = plan.manual.find(m => m.sourceTable === 'user_expert' && m.sourceId === 22)!;
    expect(m22.reasonCode).toBe('NO_PHONE');
  });
});

describe('staff_staff 回填规则', () => {
  it('优先级：adminId → qywxUserId → 真实 unionid → phone 唯一命中 → 新建', () => {
    const plan = planPersonBackfill({
      baseUsers: [
        { id: 1, username: 'a1', name: '甲', phone: '13800138001', qywxUserId: 'wx_a1' },
        { id: 2, username: 'a2', name: '乙', phone: '13800138002' },
        { id: 3, username: 'a3', name: '丙', phone: '13800138003' },
        { id: 4, username: 'a4', name: '丁', phone: '13800138004' },
      ],
      userInfos: [],
      staffs: [
        { id: 101, phone: '13900000001', adminId: 1, qywxUserId: '', unionid: 'o_real_101', nickname: '甲' },
        { id: 102, phone: '', adminId: null, qywxUserId: 'wx_a1', unionid: 'admin-2', nickname: '甲' },
        { id: 103, phone: '13900000003', adminId: null, qywxUserId: '', unionid: 'o_real_103', nickname: '丙' },
        { id: 104, phone: '13800138004', adminId: null, qywxUserId: '', unionid: 'o_other', nickname: '丁' },
        { id: 105, phone: '13900000005', adminId: null, qywxUserId: '', unionid: '', nickname: '戊' },
        { id: 106, phone: '', adminId: null, qywxUserId: '', unionid: 'demo-1', nickname: '己' },
      ],
      // 让 103 通过真实 unionid 命中 user_info 已有的 person（先预置一个 existing person）
      persons: [{ id: 50, name: '丙', phone: null, phoneKind: 'unknown', status: 1 }],
      identities: [
        {
          personId: 50,
          identityType: 'unionid',
          identityValue: 'o_real_103',
          sourceTable: 'user_info',
          sourceId: 1,
          isShared: 0,
        },
      ],
    });

    const b = (id: number) =>
      plan.bindings.find(x => x.sourceTable === 'staff_staff' && x.sourceId === id)!;
    const refOf = (table: string, id: number) =>
      plan.bindings.find(x => x.sourceTable === table && x.sourceId === id)!.personRef;

    expect(b(101).rule).toBe('admin_id');
    expect(b(101).personRef).toBe(refOf('base_sys_user', 1));
    expect(b(102).rule).toBe('qywx_unique');
    expect(b(102).personRef).toBe(refOf('base_sys_user', 1));
    expect(b(103).rule).toBe('unionid_unique');
    expect(b(103).personRef).toBe('p:50');
    expect(b(104).rule).toBe('phone_unique');
    expect(b(104).personRef).toBe(refOf('base_sys_user', 4));
    expect(b(105).rule).toBe('new_person_phone');
    expect(plan.newPersons.find(p => p.phone === '13900000005')).toBeTruthy();
    // 空 phone 且无 adminId → 人工
    expect(
      plan.manual.find(m => m.sourceTable === 'staff_staff' && m.sourceId === 106)!
        .reasonCode
    ).toBe('NO_PHONE_NO_ADMIN');
    // 103 的 identity 记录为主键 unionid
    expect(
      plan.identities.find(i => i.sourceTable === 'staff_staff' && i.sourceId === 103)!
        .identityType
    ).toBe('unionid');
  });

  it('adminId 指向不存在的管理员标记 ORPHAN_ADMIN，仍可回落手机号', () => {
    const plan = planPersonBackfill({
      staffs: [
        { id: 1, phone: '13800138000', adminId: 999, nickname: '张三' },
      ],
    });
    const m = plan.manual.find(
      x => x.sourceTable === 'staff_staff' && x.sourceId === 1 && x.reasonCode === 'ORPHAN_ADMIN'
    )!;
    expect(m).toBeTruthy();
    expect(plan.bindings[0].rule).toBe('new_person_phone');
  });
});

describe('user_info 回填规则', () => {
  it('identity=expert 经 identityId 直接命中；guide 经 unionid；普通顾客不建 person', () => {
    const plan = planPersonBackfill({
      baseUsers: [{ id: 1, username: 'e1', name: '专家甲', phone: '13800138001' }],
      experts: [{ id: 5, name: '专家甲', phone: '13800138001', adminUserId: 1 }],
      guides: [{ id: 6, name: '美导乙', phone: '13800138002', adminUserId: null }],
      userInfos: [
        { id: 1, identity: 'expert', identityId: 5, unionid: 'o_exp', phone: '13800138001', realName: '专家甲' },
        { id: 2, identity: 'guide', identityId: 6, unionid: 'o_guide', phone: '13800138002', realName: '美导乙' },
        { id: 3, identity: 'user', identityId: null, unionid: 'o_customer', phone: '13700137000', realName: '普通顾客' },
        { id: 4, identity: 'user', identityId: null, unionid: 'o_exp', phone: '13800138001', realName: '专家甲' },
        { id: 5, identity: 'expert', identityId: 999, unionid: '', phone: '', realName: '无档专家' },
      ],
    });
    const refOf = (table: string, id: number) =>
      plan.bindings.find(x => x.sourceTable === table && x.sourceId === id)?.personRef;
    // expert 的 adminUserId 直连 base 1
    expect(refOf('user_expert', 5)).toBe(refOf('base_sys_user', 1));
    expect(refOf('user_info', 1)).toBe(refOf('base_sys_user', 1));
    // guide 新建 person
    const guideRef = refOf('user_guide', 6)!;
    expect(guideRef.startsWith('new:')).toBe(true);
    expect(refOf('user_info', 2)).toBe(guideRef);
    // 普通顾客未建 person、未绑定、未进人工
    expect(refOf('user_info', 3)).toBeUndefined();
    expect(plan.manual.find(m => m.sourceTable === 'user_info' && m.sourceId === 3)).toBeUndefined();
    expect(plan.stats.skippedOther).toBe(1);
    // 普通顾客经真实 unionid 对上已有 person → 回填
    expect(refOf('user_info', 4)).toBe(refOf('base_sys_user', 1));
    // identity=expert 但无匹配 → 人工 NO_MATCH
    expect(
      plan.manual.find(m => m.sourceTable === 'user_info' && m.sourceId === 5)!
        .reasonCode
    ).toBe('NO_MATCH');
  });

  it('user_info 的占位 unionid 不参与匹配', () => {
    const plan = planPersonBackfill({
      staffs: [{ id: 1, phone: '13800138000', adminId: null, unionid: 'o_real', nickname: '甲' }],
      userInfos: [
        { id: 1, identity: 'user', identityId: null, unionid: 'admin-1', phone: '13800138000' },
      ],
    });
    // 占位 unionid 不命中，且普通顾客不走手机号匹配 → 不绑定
    expect(plan.bindings.filter(b => b.sourceTable === 'user_info')).toHaveLength(0);
  });
});

describe('人工清单与冲突', () => {
  it('同手机号命中多个已有 person → 判定 shared，走 SHARED_PHONE 人工清单并输出脱敏与候选', () => {
    const plan = planPersonBackfill({
      persons: [
        { id: 7, name: '甲', phone: '13800138000', phoneKind: 'personal', status: 1 },
        { id: 8, name: '乙', phone: '13800138000', phoneKind: 'personal', status: 1 },
      ],
      guides: [{ id: 3, name: '丙', phone: '13800138000' }],
    });
    const m = plan.manual.find(x => x.sourceTable === 'user_guide' && x.sourceId === 3)!;
    expect(m.reasonCode).toBe('SHARED_PHONE');
    expect(m.phone).toBe('138****8000');
    expect(m.candidatePersonIds.sort()).toEqual([7, 8]);
    expect(m.suggestedAction).toBeTruthy();
    expect(plan.bindings).toHaveLength(0);
    // 存量刷新：两个主档均为 personal -> shared，phone 身份行 isShared 0 -> 1
    expect(plan.refresh.personPhoneKind).toHaveLength(2);
    expect(plan.refresh.personPhoneKind.every(u => u.to === 'shared')).toBe(true);
  });

  it('非空非法手机号进 INVALID_PHONE 人工清单', () => {
    const plan = planPersonBackfill({
      baseUsers: [{ id: 1, username: 'u1', name: '甲', phone: '12345' }],
    });
    expect(plan.newPersons).toHaveLength(0);
    expect(plan.manual[0].reasonCode).toBe('INVALID_PHONE');
    expect(plan.manual[0].phone).toBe('1****5');
  });

  it('adminId 直连但手机号指向其他 person → 记录 IDENTITY_CONFLICT', () => {
    const plan = planPersonBackfill({
      baseUsers: [
        { id: 1, username: 'a1', name: '甲', phone: '13800138001' },
        { id: 2, username: 'a2', name: '乙', phone: '13800138002' },
      ],
      staffs: [{ id: 9, phone: '13800138002', adminId: 1, nickname: '甲' }],
    });
    const staff = plan.bindings.find(b => b.sourceTable === 'staff_staff')!;
    expect(staff.personRef).toBe(
      plan.bindings.find(b => b.sourceTable === 'base_sys_user' && b.sourceId === 1)!.personRef
    );
    const conflict = plan.manual.find(
      m => m.sourceTable === 'staff_staff' && m.sourceId === 9 && m.reasonCode === 'IDENTITY_CONFLICT'
    )!;
    expect(conflict).toBeTruthy();
    expect(conflict.candidatePersonRefs.length).toBeGreaterThanOrEqual(1);
    // 冲突身份键仍按来源行记录（verified=0），便于审计
    const conflictIdentity = plan.identities.find(
      i => i.sourceTable === 'staff_staff' && i.sourceId === 9 && i.identityType === 'phone'
    )!;
    expect(conflictIdentity).toBeTruthy();
    expect(conflictIdentity.verified).toBe(0);
  });
});

describe('幂等重跑', () => {
  it('apply 后重跑：不重复建 person、不重复绑定、不重复写 identity', () => {
    const input: BackfillInput = {
      dealerPhones: ['13900139000'],
      baseUsers: [
        { id: 1, username: 'zs1', name: '张三', phone: '13800138000' },
        { id: 2, username: 'zs2', name: '张三', phone: '13800138000' },
        { id: 3, username: 'ls', name: '李四', phone: '13900139000' },
        { id: 4, username: 'admin', name: '超级管理员', phone: '18000000000' },
      ],
      guides: [{ id: 10, name: '张三', phone: '13800138000', adminUserId: 1 }],
      experts: [
        { id: 20, name: '张三', phone: '13800138000', adminUserId: null },
        { id: 21, name: '王五', phone: '13800138005', adminUserId: null },
      ],
      staffs: [
        { id: 30, phone: '13800138000', adminId: 1, unionid: 'o_zs', nickname: '张三' },
        { id: 31, phone: '', adminId: null, unionid: 'admin-3', nickname: '无号' },
      ],
      userInfos: [
        { id: 40, identity: 'expert', identityId: 20, unionid: 'o_zs', realName: '张三' },
        { id: 41, identity: 'user', unionid: 'o_zs', realName: '张三' },
        { id: 42, identity: 'user', unionid: 'o_customer', realName: '顾客' },
      ],
    };

    const first = planPersonBackfill(input);
    expect(first.newPersons.length).toBeGreaterThan(0);
    expect(first.bindings.length).toBeGreaterThan(0);

    const afterFirst = applyPlanToSnapshot(input, first);
    const second = planPersonBackfill(afterFirst);

    expect(second.newPersons).toHaveLength(0);
    expect(second.bindings).toHaveLength(0);
    expect(second.identities).toHaveLength(0);
    expect(second.stats.skippedAlreadyBound).toBe(first.stats.bound);
    expect(second.stats.personsCreated).toBe(0);
    // 系统账号仍被排除、无号 staff 仍进人工；已绑定行的 SHARED_PHONE 等清单随重跑消失
    expect(second.stats.excludedSystem).toBe(first.stats.excludedSystem);
    expect(second.manual.map(m => m.reasonCode).sort()).toEqual([
      'NO_PHONE_NO_ADMIN',
      'SYSTEM_ACCOUNT',
    ]);

    // 第三次仍稳定
    const third = planPersonBackfill(applyPlanToSnapshot(afterFirst, second));
    expect(third.newPersons).toHaveLength(0);
    expect(third.bindings).toHaveLength(0);
  });
});

describe('同一来源行多身份键', () => {
  it('base 行同时有 phone 与 qywxUserId → 写两行 identity，phone 为主键', () => {
    const plan = planPersonBackfill({
      baseUsers: [
        {
          id: 1,
          username: 'zs',
          name: '张三',
          phone: '+86 138-0013-8000',
          qywxUserId: 'wx_zs',
        },
      ],
    });
    const rows = plan.identities.filter(
      i => i.sourceTable === 'base_sys_user' && i.sourceId === 1
    );
    expect(rows).toHaveLength(2);
    expect(rows.map(r => r.identityType).sort()).toEqual(['phone', 'wecom_userid']);
    const phoneRow = rows.find(r => r.identityType === 'phone')!;
    const wecomRow = rows.find(r => r.identityType === 'wecom_userid')!;
    expect(phoneRow.identityValue).toBe('13800138000');
    expect(phoneRow.isPrimary).toBe(1);
    expect(wecomRow.identityValue).toBe('wx_zs');
    expect(wecomRow.isPrimary).toBe(0);
    expect(plan.stats.identityRowsPlanned).toBe(2);
    expect(plan.stats.identityByType).toEqual({
      phone: 1,
      wecom_userid: 1,
    });
  });

  it('staff 行写 phone / qywxUserId / 真实 unionid / openid 多行；占位 unionid 不写', () => {
    const plan = planPersonBackfill({
      staffs: [
        {
          id: 1,
          phone: '13800138000',
          adminId: null,
          qywxUserId: 'wx_1',
          unionid: 'o_real_1',
          openid: 'openid_1',
          nickname: '甲',
        },
        {
          id: 2,
          phone: '13800138001',
          adminId: null,
          qywxUserId: '',
          unionid: 'admin-9',
          openid: '',
          nickname: '乙',
        },
      ],
    });
    const rows1 = plan.identities.filter(
      i => i.sourceTable === 'staff_staff' && i.sourceId === 1
    );
    expect(rows1.map(r => r.identityType).sort()).toEqual([
      'phone',
      'staff_openid',
      'unionid',
      'wecom_userid',
    ]);
    expect(rows1.every(r => r.identityValue !== '')).toBe(true);
    // 占位 unionid 不写，只有 phone 一条
    const rows2 = plan.identities.filter(
      i => i.sourceTable === 'staff_staff' && i.sourceId === 2
    );
    expect(rows2.map(r => r.identityType)).toEqual(['phone']);
  });

  it('expert 的 openid 写为 user_openid 身份键', () => {
    const plan = planPersonBackfill({
      experts: [
        { id: 1, name: '美容师', phone: '13800138000', openid: 'u_open_1' },
      ],
    });
    const rows = plan.identities.filter(
      i => i.sourceTable === 'user_expert' && i.sourceId === 1
    );
    expect(rows.map(r => r.identityType).sort()).toEqual(['phone', 'user_openid']);
  });

  it('同一 identityValue 跨来源可重复写入以显性化冲突，重跑不重复插入', () => {
    const input: BackfillInput = {
      baseUsers: [
        { id: 1, username: 'zs1', name: '张三', phone: '13800138000' },
        { id: 2, username: 'zs2', name: '张三', phone: '13800138000' },
      ],
      staffs: [
        {
          id: 11,
          phone: '13800138000',
          adminId: 1,
          qywxUserId: 'wx_same',
          unionid: 'o_same',
          openid: 'openid_same',
          nickname: '张三',
        },
        {
          id: 12,
          phone: '13800138000',
          adminId: 2,
          qywxUserId: 'wx_same',
          unionid: 'o_same',
          openid: 'openid_same',
          nickname: '张三',
        },
      ],
    };
    const first = planPersonBackfill(input);
    // 同一 phone/unionid/openid 值在不同来源行各自落一行 identity
    const phoneRows = first.identities.filter(
      i => i.identityType === 'phone' && i.identityValue === '13800138000'
    );
    expect(phoneRows.map(i => i.sourceTable)).toEqual(
      expect.arrayContaining(['base_sys_user', 'base_sys_user', 'staff_staff', 'staff_staff'])
    );
    expect(phoneRows).toHaveLength(4);
    const unionRows = first.identities.filter(i => i.identityType === 'unionid');
    expect(unionRows).toHaveLength(2);
    expect(unionRows.every(i => i.identityValue === 'o_same')).toBe(true);

    // 按唯一键去重后，重跑计划写入 identity 为 0
    const afterFirst = applyPlanToSnapshot(input, first);
    const second = planPersonBackfill(afterFirst);
    expect(second.identities).toHaveLength(0);
    expect(second.stats.identityRowsPlanned).toBe(0);
  });
});

describe('存量标记刷新（幂等）', () => {
  it('单 person 手机号与 dealer_dealer.phone 重合：存量 shared 刷新为 personal，isShared 1→0', () => {
    const input: BackfillInput = {
      dealerPhones: ['13900139000'],
      persons: [
        {
          id: 10,
          name: '张三',
          phone: '13900139000',
          phoneKind: 'shared',
          status: 1,
        },
      ],
      identities: [
        {
          id: 100,
          personId: 10,
          identityType: 'phone',
          identityValue: '13900139000',
          sourceTable: 'base_sys_user',
          sourceId: 1,
          isShared: 1,
        },
        {
          id: 101,
          personId: 10,
          identityType: 'unionid',
          identityValue: 'o_union',
          sourceTable: 'staff_staff',
          sourceId: 2,
          isShared: 1,
        },
      ],
      baseUsers: [
        {
          id: 1,
          username: 'zs',
          name: '张三',
          phone: '13900139000',
          personId: 10,
        },
      ],
    };
    const plan = planPersonBackfill(input);
    expect(plan.newPersons).toHaveLength(0);
    expect(plan.bindings).toHaveLength(0);
    expect(plan.identities).toHaveLength(0);
    expect(plan.refresh.personPhoneKind).toEqual([
      { personId: 10, phone: '13900139000', from: 'shared', to: 'personal' },
    ]);
    expect(plan.refresh.identityShared).toEqual([
      {
        identityId: 100,
        personId: 10,
        identityType: 'phone',
        identityValue: '13900139000',
        sourceTable: 'base_sys_user',
        sourceId: 1,
        from: 1,
        to: 0,
      },
    ]);
    // 非 phone 身份行保持不动
    expect(
      plan.refresh.identityShared.some(u => u.identityType !== 'phone')
    ).toBe(false);
    expect(plan.refresh.stats).toMatchObject({
      sharedPhoneCount: 0,
      dealerHintPersons: 1,
      personPhoneKindChanged: 1,
      phoneIdentitySharedChanged: 1,
      personPhoneKindBefore: { shared: 1 },
      personPhoneKindAfter: { personal: 1 },
      phoneIdentitySharedBefore: { '1': 1 },
      phoneIdentitySharedAfter: { '0': 1 },
    });
    // 再跑一次幂等：0 变化
    const after = applyPlanToSnapshot(input, plan);
    const second = planPersonBackfill(after);
    expect(second.refresh.personPhoneKind).toHaveLength(0);
    expect(second.refresh.identityShared).toHaveLength(0);
    expect(second.refresh.stats.personPhoneKindChanged).toBe(0);
    expect(second.refresh.stats.phoneIdentitySharedChanged).toBe(0);
  });

  it('同号多 person：personal 刷新为 shared，phone 身份行 isShared 0→1', () => {
    const input: BackfillInput = {
      persons: [
        { id: 11, name: '林静', phone: '18965885858', phoneKind: 'personal', status: 1 },
        { id: 12, name: '林静', phone: '18965885858', phoneKind: 'personal', status: 1 },
      ],
      identities: [
        {
          id: 110,
          personId: 11,
          identityType: 'phone',
          identityValue: '18965885858',
          sourceTable: 'user_expert',
          sourceId: 1,
          isShared: 0,
        },
        {
          id: 111,
          personId: 12,
          identityType: 'phone',
          identityValue: '18965885858',
          sourceTable: 'user_expert',
          sourceId: 2,
          isShared: 0,
        },
      ],
    };
    const plan = planPersonBackfill(input);
    expect(plan.refresh.personPhoneKind).toHaveLength(2);
    expect(plan.refresh.personPhoneKind.every(u => u.to === 'shared')).toBe(true);
    expect(plan.refresh.identityShared).toHaveLength(2);
    expect(plan.refresh.identityShared.every(u => u.to === 1)).toBe(true);
    const second = planPersonBackfill(applyPlanToSnapshot(input, plan));
    expect(second.refresh.personPhoneKind).toHaveLength(0);
    expect(second.refresh.identityShared).toHaveLength(0);
  });

  it('无手机号主档刷新为 unknown；同号同名单 person 保持 personal', () => {
    const input: BackfillInput = {
      persons: [
        { id: 20, name: '无号', phone: null, phoneKind: 'shared', status: 1 },
        { id: 21, name: '张三', phone: '13800138000', phoneKind: 'personal', status: 1 },
      ],
      identities: [
        {
          id: 200,
          personId: 21,
          identityType: 'phone',
          identityValue: '13800138000',
          sourceTable: 'base_sys_user',
          sourceId: 1,
          isShared: 0,
        },
      ],
      baseUsers: [
        { id: 1, username: 'zs', name: '张三', phone: '13800138000', personId: 21 },
        { id: 2, username: 'zs2', name: '张三', phone: '13800138000', personId: 21 },
      ],
    };
    const plan = planPersonBackfill(input);
    expect(plan.refresh.personPhoneKind).toEqual([
      { personId: 20, phone: null, from: 'shared', to: 'unknown' },
    ]);
    expect(plan.refresh.identityShared).toHaveLength(0);
    expect(plan.refresh.stats.personPhoneKindAfter).toMatchObject({
      unknown: 1,
      personal: 1,
    });
  });

  it('同号异名跨来源（即使尚未形成多主档）也判定 shared', () => {
    const input: BackfillInput = {
      persons: [
        { id: 30, name: '谢翠连', phone: '13859591008', phoneKind: 'shared', status: 1 },
      ],
      identities: [
        {
          id: 300,
          personId: 30,
          identityType: 'phone',
          identityValue: '13859591008',
          sourceTable: 'base_sys_user',
          sourceId: 1,
          isShared: 1,
        },
      ],
      baseUsers: [
        { id: 1, username: 'xcl', name: '谢翠连', phone: '13859591008', personId: 30 },
      ],
      experts: [
        { id: 2, name: '谢翠莲', phone: '13859591008', adminUserId: null },
      ],
    };
    const plan = planPersonBackfill(input);
    expect(plan.refresh.personPhoneKind).toHaveLength(0);
    expect(plan.refresh.identityShared).toHaveLength(0);
    const m = plan.manual.find(
      x => x.sourceTable === 'user_expert' && x.sourceId === 2
    )!;
    expect(m.reasonCode).toBe('SHARED_PHONE');
  });
});

describe('DDL 与 entity 一致性守护', () => {
  const sql = fs.readFileSync(
    path.join(__dirname, '../sql/base_person_master_20261227.sql'),
    'utf8'
  );

  it('建表脚本包含 base_person / base_person_identity 全部业务列与约束', () => {
    const personCols = [
      'id',
      'name',
      'phone',
      'phoneKind',
      'status',
      'mergedIntoId',
      'remark',
      'createTime',
      'updateTime',
      'tenantId',
    ];
    // 只截取 base_person 建表段，避免与 identity 列名混淆
    const personDdl = sql.slice(
      sql.indexOf('CREATE TABLE IF NOT EXISTS `base_person`'),
      sql.indexOf('CREATE TABLE IF NOT EXISTS `base_person_identity`')
    );
    for (const c of personCols) expect(personDdl).toContain('`' + c + '`');
    expect(personDdl).toMatch(/UNIQUE KEY|KEY `idx_base_person_phone`/);

    const identityCols = [
      'id',
      'personId',
      'identityType',
      'identityValue',
      'sourceTable',
      'sourceId',
      'isPrimary',
      'isShared',
      'verified',
      'createTime',
      'updateTime',
      'tenantId',
    ];
    const identityDdl = sql.slice(
      sql.indexOf('CREATE TABLE IF NOT EXISTS `base_person_identity`'),
      sql.indexOf('-- ---------- 段 3')
    );
    for (const c of identityCols) expect(identityDdl).toContain('`' + c + '`');
    expect(identityDdl).toContain(
      'UNIQUE KEY `uk_base_person_identity_source_identity` (`sourceTable`, `sourceId`, `identityType`, `identityValue`)'
    );
    // 旧版两列唯一键须被删除（兼容历史建表），且不在建表段出现
    expect(identityDdl).not.toContain(
      'UNIQUE KEY `uk_base_person_identity_source` (`sourceTable`, `sourceId`)'
    );
    expect(sql).toContain(
      'DROP INDEX `uk_base_person_identity_source`'
    );
    expect(sql).toContain(
      'ADD UNIQUE KEY `uk_base_person_identity_source_identity` (`sourceTable`, `sourceId`, `identityType`, `identityValue`)'
    );
    expect(identityDdl).toContain(
      'KEY `idx_base_person_identity_type_value` (`identityType`, `identityValue`)'
    );
    // 不单独对 (identityType, identityValue) 加唯一约束（仅随来源行四列唯一）
    expect(identityDdl).not.toMatch(
      /UNIQUE KEY[^(]*\(`identityType`, `identityValue`\)/
    );
  });

  it('五张源表均以 information_schema 守卫幂等加 personId 列与索引', () => {
    for (const table of [
      'base_sys_user',
      'staff_staff',
      'user_guide',
      'user_expert',
      'user_info',
    ]) {
      expect(sql).toContain(`ADD COLUMN \`personId\` int NULL`);
      expect(sql).toContain(`table_name = '${table}' AND column_name = 'personId'`);
      expect(sql).toContain(`idx_${table}_person_id`);
    }
  });

  it('实体文件已同步 personId / 新实体', () => {
    const read = (p: string) => fs.readFileSync(path.join(__dirname, '../src', p), 'utf8');
    expect(read('modules/base/entity/person.ts')).toContain("@Entity('base_person')");
    expect(read('modules/base/entity/person_identity.ts')).toContain(
      "@Entity('base_person_identity')"
    );
    for (const f of [
      'modules/base/entity/sys/user.ts',
      'modules/staff/entity/staff.ts',
      'modules/user/entity/guide.ts',
      'modules/user/entity/expert.ts',
      'modules/user/entity/info.ts',
    ]) {
      expect(read(f)).toContain('personId: number;');
    }
  });
});


describe('人员映射导出（meiliclub 批 2 消费）', () => {
  const baseInput = (): BackfillInput => ({
    baseUsers: [
      {
        id: 1,
        username: 'zhangsan',
        name: '张三',
        phone: '13800138000',
        qywxUserId: null,
        personId: 10,
      },
      {
        id: 2,
        username: 'lisi',
        name: '李四',
        phone: '13900139000',
        qywxUserId: 'base-lisi',
        personId: 11,
      },
      {
        id: 3,
        username: 'zhangsan2',
        name: '张三',
        phone: '13800138000',
        personId: 10,
      },
      {
        id: 4,
        username: 'left',
        name: '离职人员',
        phone: '13700137000',
        personId: 12,
      },
      {
        id: 5,
        username: 'merged',
        name: '已合并',
        phone: '13600136000',
        personId: 13,
      },
    ],
    guides: [{ id: 21, name: '张三', phone: '13800138000', personId: 10 }],
    experts: [
      { id: 32, name: '张三', phone: '13800138000', personId: 10 },
      { id: 31, name: '张三', phone: '13800138000', personId: 10 },
    ],
    staffs: [
      {
        id: 42,
        phone: '13800138000',
        qywxUserId: 'staff-zhangsan',
        personId: 10,
      },
      { id: 43, phone: '13900139000', qywxUserId: null, personId: 11 },
      // 未绑定（待本次 plan 绑定）：按手机号命中已有 person 10
      { id: 44, phone: '13800138000', qywxUserId: 'staff-44' },
    ],
    persons: [
      { id: 10, name: '张三', phone: '13800138000', phoneKind: 'personal', status: 1 },
      { id: 11, name: '李四', phone: '13900139000', phoneKind: 'personal', status: 1 },
      { id: 12, name: '离职人员', phone: '13700137000', phoneKind: 'personal', status: 0 },
      { id: 13, name: '已合并', phone: '13600136000', phoneKind: 'personal', status: 2, mergedIntoId: 10 },
    ],
    dealerPhones: [],
    identities: [],
  });

  it('只导出在职未合并 person；ID 列表升序去重；wecom 取值 prio 与字段顺序固定', () => {
    const input = baseInput();
    const plan = planPersonBackfill(input);
    const doc = buildPersonExport(input, plan, {
      mode: 'apply',
      generatedAt: '2026-12-27 12:00:00',
    });
    expect(doc.format).toBe('luolifen-person-map');
    expect(doc.version).toBe(1);
    expect(doc.encoding).toBe('UTF-8');
    expect(doc.mode).toBe('apply');
    expect(doc.generatedAt).toBe('2026-12-27 12:00:00');
    expect(Object.keys(doc.fields)).toEqual([
      'personId',
      'personName',
      'phone',
      'wecomUserid',
      'expertIds',
      'guideIds',
      'staffIds',
      'baseUserIds',
    ]);
    // 离职(12) 与已合并(13) 不导出
    expect(doc.persons.map(p => p.personId)).toEqual([10, 11]);

    const p10 = doc.persons[0];
    expect(Object.keys(p10)).toEqual([
      'personId',
      'personName',
      'phone',
      'wecomUserid',
      'expertIds',
      'guideIds',
      'staffIds',
      'baseUserIds',
    ]);
    expect(p10).toEqual({
      personId: 10,
      personName: '张三',
      phone: '13800138000',
      wecomUserid: 'staff-zhangsan', // staff 优先于 base
      expertIds: [31, 32],
      guideIds: [21],
      staffIds: [42, 44], // 44 由本次 plan 绑定到已有 person 10
      baseUserIds: [1, 3],
    });
    const p11 = doc.persons[1];
    expect(p11.wecomUserid).toBe('base-lisi'); // staff 无值时回落 base
    expect(p11.staffIds).toEqual([43]);
    expect(p11.baseUserIds).toEqual([2]);
  });

  it('dry-run 导出：计划新建 person personId=null，apply 传入 refToId 后解析为真实 id', () => {
    const input: BackfillInput = {
      baseUsers: [
        {
          id: 1,
          username: 'zhangsan',
          name: '张三',
          phone: '13800138000',
          personId: 10,
        },
        {
          id: 2,
          username: 'wangwu',
          name: '王五',
          phone: '13900139000',
        },
      ],
      persons: [
        { id: 10, name: '张三', phone: '13800138000', phoneKind: 'personal', status: 1 },
      ],
      dealerPhones: [],
      identities: [],
    };
    const plan = planPersonBackfill(input);
    expect(plan.newPersons).toHaveLength(1);
    const dry = buildPersonExport(input, plan, {
      mode: 'dry-run',
      generatedAt: '2026-12-27 12:00:00',
    });
    expect(dry.persons).toHaveLength(2);
    expect(dry.persons[0].personId).toBe(10);
    // 新建 person 在 dry-run 中 personId 为 null，排在已有 person 之后
    expect(dry.persons[1].personId).toBeNull();
    expect(dry.persons[1].baseUserIds).toEqual([2]);
    expect(dry.note).toContain('dry-run');

    const applied = buildPersonExport(input, plan, {
      mode: 'apply',
      refToId: new Map([[plan.newPersons[0].key, 101]]),
      generatedAt: '2026-12-27 12:00:00',
    });
    expect(applied.persons.map(p => p.personId)).toEqual([10, 101]);
    expect(applied.persons[1].personName).toBe('王五');
  });

  it('空输入输出稳定空列表与元数据（不抛错）', () => {
    const doc = buildPersonExport({}, planPersonBackfill({}), {
      mode: 'apply',
      generatedAt: '2026-12-27 12:00:00',
    });
    expect(doc.persons).toEqual([]);
    expect(doc.format).toBe('luolifen-person-map');
  });
});
