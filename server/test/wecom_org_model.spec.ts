import 'reflect-metadata';
import {
  IssueList,
  buildDepartments,
  buildMembers,
  buildWecomOrgModelFromData,
  cleanDeptName,
  collectDeptRenames,
  filterDealersByBrand,
  parseBrandIds,
  summarizeDepartments,
  summarizeIssues,
} from '../src/modules/wecomorg/service/model';
import { WecomOrgModelService } from '../src/modules/wecomorg/service/model_service';

/**
 * 企微通讯录组织模型单测（纯逻辑，不连库）：
 * 部门树构建 / 特殊字符清洗 / 重名消歧 / 截断 / 孤儿与循环防御 /
 * 成员手机号归并 / 同号异名 → 问题清单 / userid 规则 / 停用过滤 /
 * staff 对照 / 概览统计。
 */

const baseDealers = () => [
  { id: 1, name: '罗丽芬集团', level: 0, status: 1, isStore: 0, parentId: null, dealerCode: 'HQ', isDeleted: 0 },
  { id: 2, name: '华东/区域', level: 1, status: 1, isStore: 0, parentId: 1, dealerCode: 'D2', isDeleted: 0 },
  { id: 3, name: '门店A，旗舰', level: 2, status: 1, isStore: 1, parentId: 2, dealerCode: 'S3', isDeleted: 0 },
  { id: 4, name: '同名店', level: 2, status: 1, isStore: 1, parentId: 2, dealerCode: 'S4', isDeleted: 0 },
  { id: 5, name: '同名店', level: 2, status: 1, isStore: 1, parentId: 2, dealerCode: 'S5', isDeleted: 0 },
  { id: 6, name: '孤儿店', level: 2, status: 1, isStore: 1, parentId: 999, dealerCode: 'S6', isDeleted: 0 },
  { id: 7, name: '超长门店名称超长门店名称超长门店名称超长门店名称超长门店名称超长门店名称', level: 2, status: 1, isStore: 1, parentId: 2, dealerCode: 'S7', isDeleted: 0 },
  { id: 8, name: '总部不应有上级', level: 0, status: 1, isStore: 0, parentId: 2, dealerCode: 'H8', isDeleted: 0 },
  { id: 9, name: '循环A', level: 2, status: 1, isStore: 1, parentId: 10, dealerCode: 'C9', isDeleted: 0 },
  { id: 10, name: '循环B', level: 2, status: 1, isStore: 1, parentId: 9, dealerCode: 'C10', isDeleted: 0 },
];

describe('部门树构建', () => {
  it('特殊字符清洗规则与 problems 记录', () => {
    expect(cleanDeptName(' A/B，C;D；E\nF\tG ')).toEqual({
      original: 'A/B，C;D；E\nF\tG',
      cleaned: 'A／B、C-D-E F G',
      changed: true,
    });
    expect(cleanDeptName('正常门店')).toEqual({
      original: '正常门店',
      cleaned: '正常门店',
      changed: false,
    });
  });

  it('构建层级、重名消歧、截断、孤儿/循环防御与问题清单', () => {
    const issues = new IssueList();
    const deptInfo = buildDepartments(baseDealers(), issues);
    const exportedIds = [...deptInfo.exported.keys()].sort((a, b) => a - b);
    expect(exportedIds).toEqual([1, 2, 3, 4, 5, 7]);

    const ordered = deptInfo.orderedNodes.map(x => ({
      id: x.node.id,
      finalName: x.node.finalName,
      path: x.node.path,
      depth: x.depth,
      sort: x.sort,
    }));
    expect(ordered.map(x => x.id)).toEqual([1, 2, 3, 4, 5, 7]);
    expect(ordered.map(x => x.depth)).toEqual([0, 1, 2, 2, 2, 2]);
    expect(ordered.map(x => x.sort)).toEqual([1, 1, 1, 2, 3, 4]);
    expect(ordered[0].path).toBe('罗丽芬集团');
    expect(ordered[1].finalName).toBe('华东／区域');
    expect(ordered[1].path).toBe('罗丽芬集团/华东／区域');
    expect(ordered[2].finalName).toBe('门店A、旗舰');
    expect(ordered[2].path).toBe('罗丽芬集团/华东／区域/门店A、旗舰');
    expect(ordered[3].finalName).toBe('同名店-S4');
    expect(ordered[4].finalName).toBe('同名店-S5');
    expect(ordered[5].finalName.length).toBeLessThanOrEqual(32);

    const types = issues.countByType();
    expect(types['部门名含特殊字符已替换']).toBe(2); // 华东/区域、门店A，旗舰
    expect(types['部门重名已改名']).toBe(2);
    expect(types['部门名过长已截断']).toBe(1);
    expect(types['部门未导出']).toBe(4); // 孤儿店、总部不应有上级、循环节点 9/10
    expect(types['部门路径超过32字符（模板提示上限）']).toBeGreaterThan(0);
  });

  it('重名无 dealerCode 时回退 id 后缀，超长截断保留后缀', () => {
    const issues = new IssueList();
    const deptInfo = buildDepartments(
      [
        { id: 1, name: '总部', level: 0, status: 1, isStore: 0, parentId: null, dealerCode: null },
        { id: 2, name: '重名', level: 1, status: 1, isStore: 0, parentId: 1, dealerCode: '' },
        { id: 3, name: '重名', level: 1, status: 1, isStore: 0, parentId: 1, dealerCode: null },
      ],
      issues
    );
    expect(deptInfo.exported.get(2)?.finalName).toBe('重名-id2');
    expect(deptInfo.exported.get(3)?.finalName).toBe('重名-id3');
  });

  it('部门概览统计', () => {
    const issues = new IssueList();
    const deptInfo = buildDepartments(baseDealers(), issues);
    expect(summarizeDepartments(deptInfo)).toEqual({
      total: 6,
      headquarter: 1,
      dealer: 1,
      store: 4,
    });
  });
});

const memberModel = () => {
  const dealers = [
    { id: 1, name: '总部', level: 0, status: 1, isStore: 0, parentId: null, dealerCode: 'HQ' },
    { id: 2, name: '经销商', level: 1, status: 1, isStore: 0, parentId: 1, dealerCode: 'D2' },
    { id: 3, name: '门店一', level: 2, status: 1, isStore: 1, parentId: 2, dealerCode: 'S3' },
    { id: 4, name: '门店二', level: 2, status: 1, isStore: 1, parentId: 2, dealerCode: 'S4' },
  ];
  const data = {
    dealers,
    admins: [
      { id: 10, name: '张三', phone: '13800138000', dealerId: 2, status: 1, isDeleted: 0 },
      { id: 11, name: '李四', phone: '13900139000', dealerId: 4, status: 1, isDeleted: 0 },
      { id: 12, name: '停用后台', phone: '13700137000', dealerId: 2, status: 0, isDeleted: 0 },
      { id: 13, name: '缺手机', phone: '', dealerId: 2, status: 1, isDeleted: 0 },
      { id: 14, name: '无部门', phone: '13600136000', dealerId: 999, status: 1, isDeleted: 0 },
    ],
    adminRoles: [
      { userId: 10, roleId: 3, roleName: 'self_guide' },
      { userId: 10, roleId: 1, roleName: '运营' },
    ],
    experts: [
      { id: 101, name: '张三', phone: ' 13800138000 ', storeId: 3, dealerId: 2, adminUserId: 10, status: 1, isDeleted: 0 },
      { id: 102, name: '王五', phone: '13900139000', storeId: 3, dealerId: 2, adminUserId: null, status: 1, isDeleted: 0 },
      { id: 103, name: '赵六', phone: '13500135000', storeId: 3, dealerId: 2, adminUserId: null, status: 1, isDeleted: null },
      { id: 104, name: '停用美容', phone: '13400134000', storeId: 3, dealerId: 2, adminUserId: null, status: 0, isDeleted: 0 },
    ],
    guides: [
      { id: 201, name: '钱七', phone: '13300133000', dealerId: 2, adminUserId: null, status: 1, isDeleted: 0 },
      { id: 202, name: '张三', phone: '13800138000', dealerId: 2, adminUserId: null, status: 1, isDeleted: 0 },
    ],
    staffs: [
      { id: 301, phone: '13800138000', adminId: null, nickname: '张三', status: 1, isDeleted: 0 },
      { id: 302, phone: '13900139000', adminId: 11, nickname: '李四', status: 1, isDeleted: 0 },
      { id: 303, phone: '', adminId: 10, nickname: '张三', status: 1, isDeleted: null },
      { id: 304, phone: '13100131000', adminId: null, nickname: '停用员工', status: 0, isDeleted: 0 },
      { id: 305, phone: '13200132000', adminId: null, nickname: '外人', status: 1, isDeleted: 0 },
    ],
  };
  return data;
};

describe('成员归并', () => {
  it('按手机号合并三类身份、userid 规则、部门顺序、职务映射与 staff 对照', () => {
    const model = buildWecomOrgModelFromData(memberModel());
    const byUserid = new Map(model.members.map(m => [m.userid, m]));
    expect([...byUserid.keys()].sort()).toEqual(['e103', 'g201', 'u10']);

    const zhang = byUserid.get('u10') as any;
    expect(zhang.name).toBe('张三');
    expect(zhang.phone).toBe('13800138000');
    expect(zhang.deptIds).toEqual([3, 2]); // expert storeId 优先，再 admin dealerId；guide dealerId 去重
    expect(zhang.primaryDeptId).toBe(3);
    expect(zhang.deptPaths).toEqual(['总部/经销商/门店一', '总部/经销商']);
    expect(zhang.titles).toEqual(['美容师', '美导', '运营']); // 美容师+美导(guide/角色映射)+运营(roleId 1 排前?)
    expect(zhang.identityDetailParts).toEqual([
      'admin#10',
      'expert#101',
      'guide#202',
      'staff#301',
      'staff#303',
    ]);

    const zhao = byUserid.get('e103') as any;
    expect(zhao.name).toBe('赵六');
    expect(zhao.title).toBe('美容师');
    expect(zhao.deptIds).toEqual([3]);

    const qian = byUserid.get('g201') as any;
    expect(qian.name).toBe('钱七');
    expect(qian.title).toBe('美导');
    expect(qian.deptIds).toEqual([2]);

    // 排序：部门树先序（dept2 preorder=1 先于 store3 preorder=2），同部门按姓名
    expect(model.members.map(m => m.userid)).toEqual(['g201', 'u10', 'e103']);
  });

  it('同号异名、缺手机号、停用、无效部门、未匹配 staff 均进入问题清单且不入表', () => {
    const model = buildWecomOrgModelFromData(memberModel());
    const byPhone = new Map(model.members.map(m => [m.phone, m]));
    // 13900139000 / 13600136000 / 137... / 134... 均不入表
    expect(byPhone.has('13900139000')).toBe(false); // 同号异名（李四/王五）
    expect(byPhone.has('13600136000')).toBe(false); // 无有效部门
    expect(byPhone.has('13700137000')).toBe(false); // 停用后台
    expect(byPhone.has('13400134000')).toBe(false); // 停用美容师
    expect(model.members.length).toBe(3);

    const types = model.issues.countByType();
    expect(types['同手机号姓名不一致']).toBe(1);
    expect(types['手机号缺失或格式非法']).toBe(1);
    expect(types['已停用/禁用，未导入']).toBe(2);
    expect(types['归属部门已停用或不存在']).toBe(1);
    expect(types['员工端账号未匹配到美容师/美导/后台账号']).toBe(2);

    const summary = summarizeIssues(model.issues);
    expect(summary.categories.samePhoneDiffName).toBe(1);
    expect(summary.categories.invalidPhone).toBe(1);
    expect(summary.categories.inactive).toBe(2);
    expect(summary.categories.unmatchedStaff).toBe(2);
    expect(summary.categories.invalidDept).toBe(1);
    expect(summary.total).toBe(7);
  });

  it('同手机号停用身份注明同号另有启用身份已入表', () => {
    const data = memberModel();
    data.admins.push({
      id: 15,
      name: '停用重复号',
      phone: '13800138000',
      dealerId: 2,
      status: 0,
      isDeleted: 0,
    });
    const model = buildWecomOrgModelFromData(data);
    const inactiveIssue = model.issues.items.find(
      it => it.type === '已停用/禁用，未导入' && it.phone === '13800138000'
    );
    expect(inactiveIssue).toBeTruthy();
    expect(inactiveIssue?.detail).toContain('同手机号另有启用身份已按启用身份入表');
    // 未改变启用身份合并结果
    expect(model.members.map(m => m.userid)).toEqual(['g201', 'u10', 'e103']);
  });
});

describe('WecomOrgModelService.loadData 查询口径（停用/软删过滤）', () => {
  it('拆除停用/软删过滤对齐脚本：经销商 status=1，美容师/员工端 isDeleted 允许 NULL', async () => {
    const calls: any = {};
    const rowSet = {
      dealer: [{ id: 1, name: '总部', level: 0, parentId: null, status: 1, isStore: 0, dealerCode: 'HQ', isDeleted: 0 }],
      admin: [{ id: 10, name: '张三', phone: '13800138000', dealerId: 1, status: 1, isDeleted: 0 }],
      expert: [{ id: 101, name: '张三', phone: '13800138000', storeId: 1, dealerId: 1, adminUserId: 10, status: 1, isDeleted: null }],
      guide: [{ id: 201, name: '钱七', phone: '13300133000', dealerId: 1, adminUserId: null, status: 1, isDeleted: 0 }],
      staff: [{ id: 301, phone: '13800138000', adminId: null, nickname: '张三', status: 1, isDeleted: null }],
      identity: [
        { id: 1, userId: 10, identityType: 'STORE', roleId: 0, dealerId: 1, label: '门店店长', status: 1, sort: 0 },
      ],
    };
    const makeRepo = (key: string) => ({
      find: jest.fn(async (opts: any) => {
        calls[key] = opts;
        return rowSet[key as keyof typeof rowSet];
      }),
    });
    const roleRows = [{ userId: 10, roleId: 3, roleName: 'self_guide' }];
    const queryBuilder: any = {
      innerJoin: jest.fn(() => queryBuilder),
      select: jest.fn(() => queryBuilder),
      orderBy: jest.fn(() => queryBuilder),
      addOrderBy: jest.fn(() => queryBuilder),
      getRawMany: jest.fn(async () => roleRows),
    };
    const svc = new WecomOrgModelService();
    (svc as any).dealerEntity = makeRepo('dealer');
    (svc as any).adminEntity = makeRepo('admin');
    (svc as any).expertEntity = makeRepo('expert');
    (svc as any).guideEntity = makeRepo('guide');
    (svc as any).staffEntity = makeRepo('staff');
    (svc as any).userIdentityEntity = makeRepo('identity');
    (svc as any).userRoleEntity = {
      createQueryBuilder: jest.fn(() => queryBuilder),
    };

    const data = await svc.loadData();
    expect(calls.dealer.where).toEqual({ isDeleted: 0, status: 1 });
    expect(calls.admin.where).toEqual({ isDeleted: 0 });
    expect(calls.guide.where).toEqual({ isDeleted: 0 });
    // 美容师/员工端：isDeleted=0 OR IS NULL（IsNull FindOperator 对象）
    expect(Array.isArray(calls.expert.where)).toBe(true);
    expect(calls.expert.where).toHaveLength(2);
    expect(calls.staff.where).toHaveLength(2);
    expect(queryBuilder.innerJoin).toHaveBeenCalled();
    expect(data.adminRoles).toEqual(roleRows);
    expect(data.userIdentities).toEqual(rowSet.identity);

    const model = await svc.loadModel();
    expect(model.deptInfo.orderedNodes.map(x => x.node.id)).toEqual([1]);
    expect(model.members.map(m => m.userid)).toEqual(['g201', 'u10']);
  });
});

describe('需求3：同名组织节点命名「名称-编号」', () => {
  it('仅重名节点加编号（dealerCode 优先，缺失回退 id）；同父同名与全局同名都消歧；原名→最终名写入问题清单', () => {
    const issues = new IssueList();
    const deptInfo = buildDepartments(
      [
        { id: 1, name: '总部', level: 0, status: 1, isStore: 0, parentId: null, dealerCode: 'HQ' },
        { id: 2, name: '华东', level: 1, status: 1, isStore: 0, parentId: 1, dealerCode: 'D2' },
        { id: 3, name: '门店甲', level: 2, status: 1, isStore: 1, parentId: 2, dealerCode: 'S3' },
        // 同父同名（parentId 都是 2）
        { id: 4, name: '同名店', level: 2, status: 1, isStore: 1, parentId: 2, dealerCode: 'S4' },
        { id: 5, name: '同名店', level: 2, status: 1, isStore: 1, parentId: 2, dealerCode: '' },
        // 全局同名（不同父级）
        { id: 6, name: '门店甲', level: 2, status: 1, isStore: 1, parentId: 1, dealerCode: null },
        // 清洗后同名：A/B 与 A／B 清洗后都是 A／B
        { id: 7, name: 'A/B', level: 2, status: 1, isStore: 1, parentId: 2, dealerCode: 'S7' },
        { id: 8, name: 'A／B', level: 2, status: 1, isStore: 1, parentId: 2, dealerCode: 'S8' },
      ],
      issues
    );
    expect(deptInfo.exported.get(2)?.finalName).toBe('华东');
    // 非同名的节点不加编号
    expect(deptInfo.exported.get(3)?.finalName).toBe('门店甲-S3');
    expect(deptInfo.exported.get(4)?.finalName).toBe('同名店-S4');
    expect(deptInfo.exported.get(5)?.finalName).toBe('同名店-id5');
    expect(deptInfo.exported.get(6)?.finalName).toBe('门店甲-id6');
    expect(deptInfo.exported.get(7)?.finalName).toBe('A／B-S7');
    expect(deptInfo.exported.get(8)?.finalName).toBe('A／B-S8');

    const renamed = issues.items.filter(it => it.type === '部门重名已改名');
    expect(renamed.map(it => it.detail)).toEqual(
      expect.arrayContaining([
        '原名「同名店」改为「同名店-S4」',
        '原名「同名店」改为「同名店-id5」',
        '原名「门店甲」改为「门店甲-S3」',
        '原名「门店甲」改为「门店甲-id6」',
      ])
    );
    const renames = collectDeptRenames(deptInfo);
    expect(renames.find(r => r.id === 5)).toMatchObject({
      original: '同名店',
      finalName: '同名店-id5',
    });
    expect(renames.find(r => r.id === 1)).toBeUndefined();
  });

  it('重名且 dealerCode 相同导致后缀冲突时追加 dept id 兜底，保证全局唯一', () => {
    const issues = new IssueList();
    const deptInfo = buildDepartments(
      [
        { id: 1, name: '总部', level: 0, status: 1, isStore: 0, parentId: null, dealerCode: 'HQ' },
        { id: 2, name: '重名', level: 1, status: 1, isStore: 0, parentId: 1, dealerCode: 'SAME' },
        { id: 3, name: '重名', level: 1, status: 1, isStore: 0, parentId: 1, dealerCode: 'SAME' },
      ],
      issues
    );
    const names = [
      deptInfo.exported.get(2)?.finalName,
      deptInfo.exported.get(3)?.finalName,
    ];
    expect(names[0]).toBe('重名-SAME');
    expect(names[1]).toBe('重名-SAME-3');
    expect(new Set(names).size).toBe(2);
    expect(issues.countByType()['部门名冲突已追加ID']).toBe(1);
  });

  it('重名且名称超 32 字符时截断保后缀（编号优先 dealerCode，缺失用 id）', () => {
    const longName = '超长重名门店名称超长重名门店名称超长重名门店名称超长重名门店名称';
    const issues = new IssueList();
    const deptInfo = buildDepartments(
      [
        { id: 1, name: '总部', level: 0, status: 1, isStore: 0, parentId: null, dealerCode: 'HQ' },
        { id: 2, name: longName, level: 1, status: 1, isStore: 0, parentId: 1, dealerCode: 'CODE99' },
        { id: 3, name: longName, level: 1, status: 1, isStore: 0, parentId: 1, dealerCode: '' },
      ],
      issues
    );
    const n2 = deptInfo.exported.get(2)?.finalName as string;
    const n3 = deptInfo.exported.get(3)?.finalName as string;
    expect(n2.length).toBeLessThanOrEqual(32);
    expect(n2.endsWith('-CODE99')).toBe(true);
    expect(n3.length).toBeLessThanOrEqual(32);
    expect(n3.endsWith('-id3')).toBe(true);
    expect(n2).not.toBe(n3);
    expect(issues.countByType()['部门名过长已截断']).toBe(2);
    expect(collectDeptRenames(deptInfo).find(r => r.id === 2)).toMatchObject({
      finalName: n2,
    });
  });
});

describe('需求2：按品牌筛选经销商体系', () => {
  it('parseBrandIds 兼容数组、逗号分隔字符串与空值', () => {
    expect(parseBrandIds([1, '2', 2, '', null])).toEqual([1, 2]);
    expect(parseBrandIds('3, 4,abc,0,-1')).toEqual([3, 4]);
    expect(parseBrandIds('5')).toEqual([5]);
    expect(parseBrandIds(null)).toEqual([]);
    expect(parseBrandIds(undefined)).toEqual([]);
    expect(parseBrandIds('')).toEqual([]);
  });

  it('filterDealersByBrand 保留命中品牌部门 + 祖先链路 + 总部；无命中返回空且 matchedCount=0', () => {
    const dealers = [
      { id: 1, name: '总部', level: 0, parentId: null, brandIds: [1, 2] },
      { id: 2, name: '区域A', level: 1, parentId: 1, brandIds: '1' },
      { id: 3, name: '区域B', level: 1, parentId: 1, brandIds: '2' },
      { id: 10, name: '门店A-1', level: 2, parentId: 2, brandIds: ['1', '2'] },
      { id: 11, name: '门店A-2', level: 2, parentId: 2, brandIds: '2' },
      { id: 12, name: '门店B-1', level: 2, parentId: 3, brandIds: [2] },
      { id: 13, name: '门店C', level: 2, parentId: 2, brandIds: '' },
    ];
    const r1 = filterDealersByBrand(dealers, 1);
    expect(r1.matchedCount).toBe(3); // 总部(1) + 区域A(2) + 门店A-1(10)
    expect(r1.dealers.map(d => d.id)).toEqual([1, 2, 10]);

    const r2 = filterDealersByBrand(dealers, 2);
    expect(r2.matchedCount).toBe(5); // 总部+区域B+门店A-1/门店A-2/门店B-1
    expect(r2.dealers.map(d => d.id)).toEqual([1, 2, 3, 10, 11, 12]);

    const none = filterDealersByBrand(dealers, 99);
    expect(none).toEqual({ dealers: [], matchedCount: 0 });
  });

  it('按品牌构建模型：只保留过滤后部门与成员（跨品牌成员仅保留过滤后部门列表），重名统计基于过滤后集合', () => {
    const data = {
      dealers: [
        { id: 1, name: '总部', level: 0, status: 1, isStore: 0, parentId: null, dealerCode: 'HQ', isDeleted: 0, brandIds: [1, 2] },
        { id: 2, name: '区域A', level: 1, status: 1, isStore: 0, parentId: 1, dealerCode: 'D2', isDeleted: 0, brandIds: [1] },
        { id: 3, name: '区域B', level: 1, status: 1, isStore: 0, parentId: 1, dealerCode: 'D3', isDeleted: 0, brandIds: [2] },
        { id: 4, name: '门店甲', level: 2, status: 1, isStore: 1, parentId: 2, dealerCode: 'S4', isDeleted: 0, brandIds: '1' },
        // 与品牌 1 内的门店甲同名，但属于品牌 2：按过滤后集合不应触发重名编号
        { id: 5, name: '门店甲', level: 2, status: 1, isStore: 1, parentId: 3, dealerCode: 'S5', isDeleted: 0, brandIds: [2] },
        // 品牌 1 内全局同名（不同父级）仍触发重名编号
        { id: 6, name: '重名', level: 2, status: 1, isStore: 1, parentId: 2, dealerCode: 'S6', isDeleted: 0, brandIds: [1] },
        { id: 7, name: '重名', level: 1, status: 1, isStore: 0, parentId: 1, dealerCode: 'D7', isDeleted: 0, brandIds: [1] },
      ],
      admins: [
        // 品牌 1 内人员
        { id: 10, name: '张三', phone: '13800138000', dealerId: 2, status: 1, isDeleted: 0 },
        // 仅在品牌 2 部门的人员：过滤后不应入表
        { id: 11, name: '李四', phone: '13900139000', dealerId: 3, status: 1, isDeleted: 0 },
        { id: 12, name: '王五', phone: '13700137000', dealerId: 5, status: 1, isDeleted: 0 },
      ],
      adminRoles: [],
      experts: [
        // 跨品牌成员：storeId=4(品牌1) + dealerId=3(品牌2)
        { id: 101, name: '张三', phone: '13800138000', storeId: 4, dealerId: 3, adminUserId: 10, status: 1, isDeleted: 0 },
      ],
      guides: [],
      staffs: [],
    };

    const model = buildWecomOrgModelFromData(data as any, { brandId: 1 });
    expect(model.brandId).toBe(1);
    expect(model.brandMatchedCount).toBe(5);
    expect(model.deptInfo.orderedNodes.map(x => x.node.id)).toEqual([1, 2, 4, 6, 7]);
    const byId = model.deptInfo.exported;
    expect(byId.get(4)?.finalName).toBe('门店甲');
    expect(byId.get(5)).toBeUndefined();
    expect(byId.get(6)?.finalName).toBe('重名-S6');
    expect(byId.get(7)?.finalName).toBe('重名-D7');

    // 成员只保留品牌 1 部门：张三只保留 [4, 2]（admin dealerId=2 + expert storeId=4；dealerId=3 被过滤）
    const members = model.members;
    expect(members.map(m => m.userid)).toEqual(['u10']);
    const zhang = members[0];
    expect(zhang.deptIds).toEqual([4, 2]);
    expect(zhang.deptPaths).toEqual(['总部/区域A/门店甲', '总部/区域A']);

    // 品牌 2 无命中的成员不进入问题清单（不污染问题清单）
    expect(
      model.issues.items.filter(it => it.type === '归属部门已停用或不存在')
    ).toHaveLength(0);

    // 无命中品牌：空部门、空成员、matchedCount=0
    const empty = buildWecomOrgModelFromData(data as any, { brandId: 99 });
    expect(empty.brandMatchedCount).toBe(0);
    expect(empty.deptInfo.orderedNodes).toHaveLength(0);
    expect(empty.members).toHaveLength(0);

    // 不传 brandId：全量行为不变
    const all = buildWecomOrgModelFromData(data as any);
    expect(all.brandId).toBeNull();
    expect(all.deptInfo.orderedNodes.map(x => x.node.id)).toEqual([1, 2, 4, 6, 3, 5, 7]);
  });
});

describe('统一身份 P2：成员部门/职务从 base_user_identity 派生', () => {
  const dealers = () => [
    { id: 1, name: '总部', level: 0, status: 1, isStore: 0, parentId: null, dealerCode: 'HQ', isDeleted: 0 },
    { id: 2, name: '华东', level: 1, status: 1, isStore: 0, parentId: 1, dealerCode: 'D2', isDeleted: 0 },
    { id: 3, name: '门店A', level: 2, status: 1, isStore: 1, parentId: 2, dealerCode: 'S3', isDeleted: 0 },
    { id: 4, name: '门店B', level: 2, status: 1, isStore: 1, parentId: 2, dealerCode: 'S4', isDeleted: 0 },
  ];
  const base = () => ({
    dealers: dealers(),
    admins: [
      { id: 10, name: '多店管家', phone: '13800138000', dealerId: 1, status: 1, isDeleted: 0 },
    ],
    adminRoles: [{ userId: 10, roleId: 5, roleName: '店长' }],
    experts: [],
    guides: [],
    staffs: [],
  });

  it('无身份行时（legacy）输出与旧口径完全一致', () => {
    const model = buildWecomOrgModelFromData(base());
    const m = model.members[0];
    expect(m.userid).toBe('u10'); // 单账号 → u<adminId> 不变
    expect(m.deptIds).toEqual([1]);
    expect(m.titles).toEqual(['店长']);
  });

  it('聚合启用身份的 dealerId 去重（停用身份忽略），并派生职务去重', () => {
    const data: any = base();
    data.userIdentities = [
      // 经销商管理员：角色名优先
      { id: 1, userId: 10, identityType: 'DEALER', roleId: 7, dealerId: 2, status: 1, sort: 1 },
      // 门店店长（dealerId 3）：与 adminRole 的「店长」同义去重
      { id: 2, userId: 10, identityType: 'STORE', roleId: 5, dealerId: 3, status: 1, sort: 2 },
      // 第二家门店：角色名缺失，标签「门店B·门店店长」取尾段
      { id: 3, userId: 10, identityType: 'STORE', roleId: 0, dealerId: 4, label: '门店B·门店店长', status: 1, sort: 3 },
      // 美导身份
      { id: 4, userId: 10, identityType: 'GUIDE', roleId: 0, dealerId: 2, status: 1, sort: 4 },
      // 停用身份：不参与部门/职务
      { id: 5, userId: 10, identityType: 'HQ', roleId: 8, dealerId: 0, status: 0, sort: 5 },
    ];
    data.adminRoles.push({ userId: 99, roleId: 7, roleName: '经销商管理员' });
    const model = buildWecomOrgModelFromData(data);
    expect(model.members).toHaveLength(1);
    const m = model.members[0];
    expect(m.userid).toBe('u10');
    // 旧来源 admin.dealerId=1 保留在前，再按身份 sort/id 追加 2、3、4，去重
    expect(m.deptIds).toEqual([1, 2, 3, 4]);
    // 「门店店长」与已有「店长」同义去重，不重复出现
    expect(m.titles).toEqual(['店长', '经销商管理员', '美导']);
    expect(m.title).toBe('店长/经销商管理员/美导');
  });

  it('身份行 userId 不匹配 / 停用账号不派生', () => {
    const data: any = base();
    data.userIdentities = [
      { id: 1, userId: 999, identityType: 'STORE', roleId: 5, dealerId: 3, status: 1, sort: 1 },
    ];
    const model = buildWecomOrgModelFromData(data);
    expect(model.members[0].deptIds).toEqual([1]);
    expect(model.members[0].titles).toEqual(['店长']);
  });
});
