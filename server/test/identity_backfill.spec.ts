import {
  mapRoleToIdentityType,
  planIdentityBackfill,
} from '../src/modules/base/identity_backfill';

/**
 * 存量身份回填纯逻辑单测：不连库，验证主账号选择、角色×经销商/品牌展开、
 * 美容师/美导身份、重复账号清单、幂等比对（insert/update/unchanged）与跳过项。
 */

describe('mapRoleToIdentityType', () => {
  it('按 roleName / roleLabel 识别五类业务身份', () => {
    expect(mapRoleToIdentityType({ roleName: 'self_guide' })).toBe('GUIDE');
    expect(mapRoleToIdentityType({ roleName: '美导' })).toBe('GUIDE');
    expect(mapRoleToIdentityType({ roleLabel: 'self_expert' })).toBe('EXPERT');
    expect(mapRoleToIdentityType({ roleName: '美容师' })).toBe('EXPERT');
    expect(mapRoleToIdentityType({ roleLabel: 'dealer_op' })).toBe('DEALER');
    expect(mapRoleToIdentityType({ roleName: '经销商负责人' })).toBe('DEALER');
    expect(mapRoleToIdentityType({ roleLabel: 'store_manager' })).toBe('STORE');
    expect(mapRoleToIdentityType({ roleName: '店长' })).toBe('STORE');
    expect(mapRoleToIdentityType({ roleName: '店长', roleLabel: 'store_manager' })).toBe('STORE');
    expect(mapRoleToIdentityType({ roleName: '管理员', roleLabel: 'admin' })).toBe('HQ');
    expect(mapRoleToIdentityType({})).toBe('HQ');
  });
});

describe('planIdentityBackfill', () => {
  const dealers = [
    { id: 1, name: '总部', dealerCode: 'HQ', brandIds: '' },
    { id: 10, name: '陕西总代', dealerCode: 'D010', brandIds: '3,4' },
    { id: 20, name: '厦门XX店', dealerCode: 'S020', brandIds: '4' },
  ];

  it('单账号：按角色展开 DEALER/HQ 身份，并生成 EXPRT/GUIDE 身份', () => {
    const plan = planIdentityBackfill({
      persons: [
        { id: 1, name: '张三', phone: '13800138000', status: 1, mergedIntoId: null },
      ],
      users: [
        { id: 50, username: '13800138000', phone: '13800138000', personId: 1, status: 1, isDeleted: 0, dealerId: 10, dealerName: '陕西总代', brandIds: '3' },
      ],
      userRoles: [
        { id: 101, userId: 50, roleId: 2, roleName: '经销商负责人', roleLabel: 'dealer_op' },
        { id: 102, userId: 50, roleId: 1, roleName: '管理员', roleLabel: 'admin' },
        { id: 103, userId: 50, roleId: 7, roleName: 'self_expert', roleLabel: '美容师' },
        { id: 104, userId: 50, roleId: 8, roleName: 'self_guide', roleLabel: '美导' },
      ],
      experts: [
        { id: 5, personId: 1, adminUserId: 50, dealerId: 10, storeId: 20, status: 1, isDeleted: 0 },
        { id: 6, personId: 1, adminUserId: 50, dealerId: 10, storeId: 0, status: 0, isDeleted: 0 },
      ],
      guides: [
        { id: 9, personId: 1, adminUserId: 50, dealerId: 1, brandId: 3, status: 1, isDeleted: 0 },
      ],
      dealers,
      existingIdentities: [],
    });
    expect(plan.stats.validPersons).toBe(1);
    expect(plan.stats.personsWithAccount).toBe(1);
    expect(plan.stats.primaryByPersonId).toBe(1);
    expect(plan.stats.identitiesInsert).toBe(7);
    expect(plan.stats.identitiesByType).toEqual({
      DEALER: 1,
      EXPERT: 3,
      GUIDE: 2,
      HQ: 1,
    });
    expect(plan.identities.every(i => i.primaryUserId === 50)).toBe(true);

    const dealer = plan.identities.find(i => i.identityType === 'DEALER');
    expect(dealer).toMatchObject({
      personId: 1,
      primaryUserId: 50,
      roleId: 2,
      dealerId: 10,
      brandId: 3,
      sourceTable: 'base_sys_user_role',
      sourceId: 101,
      label: '陕西总代·经销商负责人',
      status: 1,
    });
    // 管理员角色归 HQ：dealerId/brandId 归一 0，避免同角色多经销商重复
    const hq = plan.identities.find(i => i.identityType === 'HQ');
    expect(hq).toMatchObject({
      roleId: 1,
      dealerId: 0,
      brandId: 0,
      label: '总部·管理员',
    });
    // 美容师：storeId 优先；状态跟随档案（0→禁用）
    const expertStore = plan.identities.find(
      i => i.sourceTable === 'user_expert' && i.sourceId === 5
    );
    expect(expertStore).toMatchObject({
      identityType: 'EXPERT',
      roleId: 7,
      dealerId: 20,
      brandId: 4,
      label: '美容师',
      status: 1,
    });
    const expertDealer = plan.identities.find(
      i => i.sourceTable === 'user_expert' && i.sourceId === 6
    );
    expect(expertDealer).toMatchObject({
      dealerId: 10,
      brandId: 3,
      roleId: 7,
      status: 0,
    });
    // 美导
    const guide = plan.identities.find(
      i => i.sourceTable === 'user_guide' && i.sourceId === 9
    );
    expect(guide).toMatchObject({
      roleId: 8,
      dealerId: 1,
      brandId: 3,
      sourceTable: 'user_guide',
      sourceId: 9,
      label: '美导',
      status: 1,
    });
  });

  it('多账号：主账号取最小 id，展开名下全部账号的角色身份，并输出重复账号清单（不停用旧账号）', () => {
    const plan = planIdentityBackfill({
      persons: [
        { id: 1, name: '张三', phone: '13800138000', status: 1, mergedIntoId: null },
      ],
      users: [
        { id: 60, username: '13800138000', phone: '13800138000', personId: 1, status: 1, isDeleted: 0, dealerId: 10, name: '张三' },
        { id: 50, username: 'zs_old', phone: '13800138000', personId: 1, status: 1, isDeleted: 0, dealerId: 20, name: '张三' },
      ],
      userRoles: [
        { id: 201, userId: 50, roleId: 3, roleName: '店长', roleLabel: 'store_manager' },
        { id: 202, userId: 60, roleId: 2, roleName: '经销商负责人', roleLabel: 'dealer_op' },
      ],
      experts: [],
      guides: [],
      dealers,
      existingIdentities: [],
    });
    expect(plan.stats.primaryByPersonId).toBe(1);
    expect(plan.identities.every(i => i.primaryUserId === 50)).toBe(true);
    expect(plan.identities.map(i => i.identityType).sort()).toEqual(['DEALER', 'STORE']);
    const store = plan.identities.find(i => i.identityType === 'STORE');
    expect(store).toMatchObject({
      roleId: 3,
      dealerId: 20,
      brandId: 4,
      sourceId: 201,
      label: '厦门XX店·店长',
    });
    expect(plan.stats.duplicatePersons).toBe(1);
    expect(plan.stats.duplicateAccounts).toBe(2);
    expect(plan.duplicates).toHaveLength(1);
    expect(plan.duplicates[0].personId).toBe(1);
    expect(plan.duplicates[0].accounts.map((a: any) => a.id)).toEqual([50, 60]);
    expect(plan.duplicates[0].accounts[0]).toMatchObject({
      username: 'zs_old',
      dealerId: 20,
      roleIdList: [3],
      roleLabels: ['店长'],
    });
    expect(plan.identities.some(i => i.status === 0)).toBe(false);
  });

  it('无 personId 关联时按手机号唯一命中主账号；命中多个则跳过并记录原因', () => {
    const plan = planIdentityBackfill({
      persons: [
        { id: 1, name: '张三', phone: '138-0013-8000', status: 1, mergedIntoId: null },
        { id: 2, name: '张三', phone: '13900139000', status: 1, mergedIntoId: null },
      ],
      users: [
        { id: 31, username: 'u31', phone: '13800138000', personId: null, status: 1, isDeleted: 0, dealerId: 1 },
        { id: 32, username: 'u32', phone: '13800138000', personId: null, status: 1, isDeleted: 0, dealerId: 1 },
        { id: 33, username: 'u33', phone: '13900139000', personId: null, status: 1, isDeleted: 0, dealerId: 10 },
      ],
      userRoles: [
        { id: 301, userId: 33, roleId: 2, roleName: '经销商负责人', roleLabel: 'dealer_op' },
      ],
      experts: [],
      guides: [],
      dealers,
      existingIdentities: [],
    });
    expect(plan.stats.primaryByPhone).toBe(1);
    expect(plan.stats.personsWithAccount).toBe(1);
    expect(plan.stats.personsNoPrimaryAccount).toBe(1);
    expect(plan.skipped).toHaveLength(1);
    expect(plan.skipped[0]).toMatchObject({ personId: 1, reason: expect.stringContaining('手机号命中多个账号(31,32)') });
    expect(plan.identities).toHaveLength(1);
    expect(plan.identities[0]).toMatchObject({
      personId: 2,
      primaryUserId: 33,
      identityType: 'DEALER',
      dealerId: 10,
      sourceId: 301,
    });
  });

  it('未激活/已合并人员跳过；无账号人员跳过；已删除账号不参与', () => {
    const plan = planIdentityBackfill({
      persons: [
        { id: 1, name: '离职', phone: '13800138000', status: 0, mergedIntoId: null },
        { id: 2, name: '已合并', phone: '13800138001', status: 1, mergedIntoId: 99 },
        { id: 3, name: '无账号', phone: '13800138002', status: 1, mergedIntoId: null },
        { id: 4, name: '仅已删账号', phone: '13800138003', status: 1, mergedIntoId: null },
      ],
      users: [
        { id: 40, username: 'del', phone: '13800138003', personId: 4, status: 1, isDeleted: 1 },
      ],
      userRoles: [],
      experts: [],
      guides: [],
      dealers,
      existingIdentities: [],
    });
    expect(plan.stats.validPersons).toBe(2);
    expect(plan.stats.personsWithoutAccount).toBe(2);
    expect(plan.stats.personsWithAccount).toBe(0);
    expect(plan.identities).toHaveLength(0);
    expect(plan.skipped.map(s => s.personId).sort()).toEqual([3, 4]);
  });

  it('与现有 base_user_identity 比对：相同记 unchanged，字段差异记 update', () => {
    const snapshot: any = {
      persons: [{ id: 1, name: '张三', phone: '13800138000', status: 1, mergedIntoId: null }],
      users: [
        { id: 50, username: '13800138000', phone: '13800138000', personId: 1, status: 1, isDeleted: 0, dealerId: 10, dealerName: '陕西总代' },
      ],
      userRoles: [
        { id: 101, userId: 50, roleId: 2, roleName: '经销商负责人', roleLabel: 'dealer_op' },
      ],
      experts: [],
      guides: [],
      dealers,
      existingIdentities: [],
    };
    const first = planIdentityBackfill(snapshot);
    const planned = first.identities[0];
    expect(planned.action).toBe('insert');

    // 已有反填结果 → 全部 unchanged
    snapshot.existingIdentities = [
      {
        id: 900,
        userId: planned.primaryUserId,
        identityType: planned.identityType,
        roleId: planned.roleId,
        brandId: planned.brandId,
        sourceTable: planned.sourceTable,
        sourceId: planned.sourceId,
        dealerId: planned.dealerId,
        label: planned.label,
        status: planned.status,
        sort: planned.sort,
      },
    ];
    const second = planIdentityBackfill(snapshot);
    expect(second.stats.identitiesUnchanged).toBe(1);
    expect(second.stats.identitiesInsert).toBe(0);
    expect(second.identities[0]).toMatchObject({ action: 'unchanged', existingId: 900 });

    // 标签变化 → update
    snapshot.existingIdentities[0].label = '旧标签';
    const third = planIdentityBackfill(snapshot);
    expect(third.stats.identitiesUpdate).toBe(1);
    expect(third.identities[0]).toMatchObject({ action: 'update', existingId: 900 });

    // 幂等：再次以更新后的状态比对应 unchanged（同键同值）
    snapshot.existingIdentities[0].label = planned.label;
    const fourth = planIdentityBackfill(snapshot);
    expect(fourth.stats.identitiesUnchanged).toBe(1);
  });
});
