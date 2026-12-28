import 'reflect-metadata';
import {
  IssueList,
  buildDepartments,
  buildMembers,
  buildWecomOrgModelFromData,
  cleanDeptName,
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

    const model = await svc.loadModel();
    expect(model.deptInfo.orderedNodes.map(x => x.node.id)).toEqual([1]);
    expect(model.members.map(m => m.userid)).toEqual(['g201', 'u10']);
  });
});
