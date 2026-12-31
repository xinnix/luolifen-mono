import 'reflect-metadata';
import { MallOpenDictService } from '../src/modules/mall/service/open/dict';
import {
  DealerDictSchema,
  ExpertDictSchema,
} from '../src/modules/mall/open_mall_contract';

/**
 * 开放字典携带企微字段单测（item 232）：
 * - dict/dealers 每项带可选 wecomDeptId（来自 wecom_org_dept_map 持久化映射）；
 * - dict/experts 每项带可选 wecomUserid（identity 优先，缺失回落 staff/admin 关联）。
 */

function isInOp(v: any): boolean {
  return Boolean(v && typeof v === 'object' && v.type === 'in');
}

function matchesWhere(row: any, where: any): boolean {
  if (!where) return true;
  return Object.keys(where).every(k => {
    const cond = where[k];
    if (isInOp(cond)) {
      return (cond.value || []).map(String).includes(String(row[k]));
    }
    return String(row[k] ?? '') === String(cond ?? '');
  });
}

function makeQb(rows: any[]) {
  const qb: any = {};
  ['innerJoin', 'where', 'andWhere', 'orderBy', 'addOrderBy', 'select'].forEach(
    m => {
      qb[m] = () => qb;
    }
  );
  qb.take = () => qb;
  qb.getMany = async () => rows.slice();
  return qb;
}

function buildService(data: {
  dealers?: any[];
  experts?: any[];
  deptMap?: any[];
  identities?: any[];
  staffs?: any[];
  admins?: any[];
}) {
  const svc: any = new MallOpenDictService();
  svc.dealerDealerEntity = {
    createQueryBuilder: () => makeQb(data.dealers || []),
  };
  svc.userExpertEntity = {
    createQueryBuilder: () => makeQb(data.experts || []),
  };
  svc.deptMapEntity = {
    find: jest.fn(async (opts: any) =>
      (data.deptMap || []).filter((r: any) => matchesWhere(r, opts?.where))
    ),
  };
  svc.personIdentityEntity = {
    find: jest.fn(async (opts: any) =>
      (data.identities || []).filter((r: any) => matchesWhere(r, opts?.where))
    ),
  };
  svc.staffEntity = {
    find: jest.fn(async (opts: any) =>
      (data.staffs || []).filter((r: any) => matchesWhere(r, opts?.where))
    ),
  };
  svc.adminEntity = {
    find: jest.fn(async (opts: any) =>
      (data.admins || []).filter((r: any) => matchesWhere(r, opts?.where))
    ),
  };
  return svc;
}

const DEALER_ROW = (id: number, extra: any = {}) => ({
  id,
  dealerCode: `D${id}`,
  name: `门店${id}`,
  level: 2,
  brandIds: ['1'],
  isStore: 1,
  parentId: 25,
  phone: '13800000000',
  contact: '店长',
  province: '浙江',
  city: '杭州',
  district: '滨江',
  coordinates: '30.2,120.2',
  status: 1,
  updateTime: '2026-12-31 10:00:00',
  ...extra,
});

const EXPERT_ROW = (id: number, personId: number | null) => ({
  id,
  salerCode: `E${id}`,
  name: `美容师${id}`,
  phone: '13800001111',
  dealerId: 25,
  storeName: '滨江银泰店',
  personId,
  status: 1,
  updateTime: '2026-12-31 10:00:00',
});

describe('dict/dealers 携带 wecomDeptId', () => {
  it('有映射则输出字符串 wecomDeptId，无映射不带该键，旧字段不变', async () => {
    const svc = buildService({
      dealers: [DEALER_ROW(88), DEALER_ROW(89)],
      deptMap: [{ dealerId: 88, wecomDeptId: 12345 }],
    });
    const res = await svc.dealers(
      { appId: 'a', brandIds: ['*'], scopes: ['dict:read'], credentialId: 1 },
      {}
    );
    const d88 = res.items.find((x: any) => x.externalId === 88);
    const d89 = res.items.find((x: any) => x.externalId === 89);
    expect(d88.wecomDeptId).toBe('12345');
    expect(DealerDictSchema.parse(d88)).toEqual(d88);
    expect('wecomDeptId' in d89).toBe(false);
    expect(DealerDictSchema.parse(d89)).toEqual(d89);
    // 映射按页批量查询（一次 IN），不逐项 N+1
    expect(svc.deptMapEntity.find).toHaveBeenCalledTimes(1);
  });
});

describe('dict/experts 携带 wecomUserid', () => {
  it('identity 优先 → 缺失回落 staff → 缺失回落 admin；无 personId/无数据不带', async () => {
    const svc = buildService({
      experts: [
        EXPERT_ROW(1, 100),
        EXPERT_ROW(2, 101),
        EXPERT_ROW(3, 102),
        EXPERT_ROW(4, null),
      ],
      identities: [
        { id: 1, personId: 100, identityType: 'wecom_userid', identityValue: 'ident-u100' },
        { id: 2, personId: 100, identityType: 'phone', identityValue: '13800001111' },
      ],
      staffs: [
        { id: 1, personId: 100, qywxUserId: 'staff-u100' },
        { id: 1, personId: 101, qywxUserId: 'staff-u101' },
      ],
      admins: [
        { id: 1, personId: 102, qywxUserId: 'admin-u102' },
      ],
    });
    const res = await svc.experts(
      { appId: 'a', brandIds: ['*'], scopes: ['dict:read'], credentialId: 1 },
      {}
    );
    const byId = new Map(res.items.map((x: any) => [x.externalId, x]));
    expect((byId.get(1) as any).wecomUserid).toBe('ident-u100');
    expect((byId.get(2) as any).wecomUserid).toBe('staff-u101');
    expect((byId.get(3) as any).wecomUserid).toBe('admin-u102');
    expect('wecomUserid' in (byId.get(4) as any)).toBe(false);
    for (const item of res.items) {
      expect(ExpertDictSchema.parse(item)).toEqual(item);
    }
    // 按页批量查询，避免 N+1
    expect(svc.personIdentityEntity.find).toHaveBeenCalledTimes(1);
    expect(svc.staffEntity.find).toHaveBeenCalledTimes(1);
    expect(svc.adminEntity.find).toHaveBeenCalledTimes(1);
  });
});
