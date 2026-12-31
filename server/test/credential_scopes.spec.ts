import {
  OPEN_SCOPES,
  OPEN_SCOPE_LABELS,
  OPEN_SCOPE_OPTIONS,
  OPEN_SCOPE_GROUP_LABELS,
  deriveOpenScopeGroup,
} from '../src/modules/mall/open_error';
import { QUERY_SCOPES } from '../src/modules/mall/open_mall_contract';
import { MallCredentialService } from '../src/modules/mall/service/credential';

/**
 * 开放通道凭据作用域字典守护测试：
 * 1. 黄金清单：OPEN_SCOPES 全量恒等于写死的期望数组（改清单必须同步 meiliclub 契约）；
 * 2. 字典选项 value 完全由 OPEN_SCOPES 派生（数量/顺序/取值一致，避免管理端手写漂移）；
 * 3. 分组由 scope 前缀派生，选项保留 value/label 旧字段兼容并附带 group/groupLabel；
 * 4. 每个作用域都有非空中文标签，服务接口返回副本。
 */
describe('OPEN_SCOPES 黄金清单', () => {
  it('OPEN_SCOPES 全量等于写死的期望数组（顺序敏感）', () => {
    const GOLDEN_OPEN_SCOPES = [
      'dict:read',
      'code:inspect',
      'code:verify',
      'code:claim',
      'query:inventory',
      'query:transfers',
      'query:performance',
      'query:overview',
      'query:products',
      'query:customer_activity',
      'query:store_metrics',
      'query:guide_overview',
      'query:guide_stores',
      'query:person_map',
      'staff:ticket',
      'write:guide_stores',
      'write:person_bind',
      'write:staff_notify',
    ];
    expect([...OPEN_SCOPES]).toEqual(GOLDEN_OPEN_SCOPES);
  });
});

describe('OPEN_SCOPE_OPTIONS 与 OPEN_SCOPES 同源', () => {
  it('选项数量与顺序恒等于 OPEN_SCOPES（18 项，含人员主档映射只读查询）', () => {
    expect(OPEN_SCOPES).toHaveLength(18);
    expect(OPEN_SCOPE_OPTIONS).toHaveLength(OPEN_SCOPES.length);
    expect(OPEN_SCOPE_OPTIONS.map(o => o.value)).toEqual([...OPEN_SCOPES]);
  });

  it('包含 3 个新增只读查询作用域', () => {
    const values = OPEN_SCOPE_OPTIONS.map(o => o.value);
    expect(values).toEqual(
      expect.arrayContaining(['query:customer_activity', 'query:store_metrics', 'query:guide_overview'])
    );
    expect(QUERY_SCOPES.customer_activity).toBe('query:customer_activity');
    expect(QUERY_SCOPES.store_metrics).toBe('query:store_metrics');
    expect(QUERY_SCOPES.guide_overview).toBe('query:guide_overview');
  });

  it('标签覆盖全部作用域且非空，3 个新项文案正确', () => {
    expect(Object.keys(OPEN_SCOPE_LABELS).sort()).toEqual([...OPEN_SCOPES].sort());
    for (const o of OPEN_SCOPE_OPTIONS) {
      expect(typeof o.label).toBe('string');
      expect(o.label.trim().length).toBeGreaterThan(0);
    }
    const labelOf = (v: string) => OPEN_SCOPE_OPTIONS.find(o => o.value === v)?.label;
    expect(labelOf('query:customer_activity')).toBe('只读查询·顾客活动');
    expect(labelOf('query:store_metrics')).toBe('只读查询·门店指标');
    expect(labelOf('query:guide_overview')).toBe('只读查询·美导巡店');
    expect(labelOf('query:guide_stores')).toBe('只读查询·美导服务门店');
    expect(labelOf('query:person_map')).toBe('只读查询·人员主档映射');
    expect(labelOf('dict:read')).toBe('字典数据');
    expect(labelOf('write:guide_stores')).toBe('美导下辖门店调整');
    expect(labelOf('write:person_bind')).toBe('企微身份绑定写回');
    expect(labelOf('write:staff_notify')).toBe('员工企微通知推送');
  });
});

describe('作用域分组派生（字典分组）', () => {
  it('按 scope 前缀派生分组：query:* / write:* / staff:* / 其余为 basic', () => {
    expect(deriveOpenScopeGroup('query:inventory')).toBe('query');
    expect(deriveOpenScopeGroup('query:guide_overview')).toBe('query');
    expect(deriveOpenScopeGroup('write:guide_stores')).toBe('write');
    expect(deriveOpenScopeGroup('staff:ticket')).toBe('staff');
    expect(deriveOpenScopeGroup('dict:read')).toBe('basic');
    expect(deriveOpenScopeGroup('code:claim')).toBe('basic');
  });

  it('分组中文名固定：基础接口 / 只读查询 / 写入 / 员工票', () => {
    expect(OPEN_SCOPE_GROUP_LABELS).toEqual({
      basic: '基础接口',
      query: '只读查询',
      write: '写入',
      staff: '员工票',
    });
  });

  it('每个选项都有分组字段，且与 scope 前缀派生结果一致', () => {
    for (const option of OPEN_SCOPE_OPTIONS) {
      const group = deriveOpenScopeGroup(option.value);
      expect(option.group).toBe(group);
      expect(option.groupLabel).toBe(OPEN_SCOPE_GROUP_LABELS[group]);
      // 兼容旧字段 value/label 保持存在
      expect(typeof option.value).toBe('string');
      expect(typeof option.label).toBe('string');
    }
  });

  it('各分组包含预期的作用域集合', () => {
    const byGroup = (g: string) =>
      OPEN_SCOPE_OPTIONS.filter(o => o.group === g).map(o => o.value);
    expect(byGroup('basic')).toEqual([
      'dict:read',
      'code:inspect',
      'code:verify',
      'code:claim',
    ]);
    expect(byGroup('query')).toEqual([
      'query:inventory',
      'query:transfers',
      'query:performance',
      'query:overview',
      'query:products',
      'query:customer_activity',
      'query:store_metrics',
      'query:guide_overview',
      'query:guide_stores',
      'query:person_map',
    ]);
    expect(byGroup('write')).toEqual([
      'write:guide_stores',
      'write:person_bind',
      'write:staff_notify',
    ]);
    expect(byGroup('staff')).toEqual(['staff:ticket']);
  });
});

describe('MallCredentialService.scopes 管理端字典接口', () => {
  const svc = Object.create(MallCredentialService.prototype) as MallCredentialService;

  it('返回项数与 OPEN_SCOPES 一致且含 3 个新项', async () => {
    const list = await svc.scopes();
    expect(list).toHaveLength(OPEN_SCOPES.length);
    expect(list.map(o => o.value)).toEqual([...OPEN_SCOPES]);
    expect(list.map(o => o.value)).toEqual(
      expect.arrayContaining(['query:customer_activity', 'query:store_metrics', 'query:guide_overview'])
    );
  });

  it('返回带 group/groupLabel 且兼容旧字段 value/label', async () => {
    const list = await svc.scopes();
    for (const option of list) {
      expect(typeof option.value).toBe('string');
      expect(typeof option.label).toBe('string');
      expect(typeof option.group).toBe('string');
      expect(typeof option.groupLabel).toBe('string');
    }
    expect(list.find(o => o.value === 'query:store_metrics')).toMatchObject({
      label: '只读查询·门店指标',
      group: 'query',
      groupLabel: '只读查询',
    });
    expect(list.find(o => o.value === 'write:guide_stores')).toMatchObject({
      group: 'write',
      groupLabel: '写入',
    });
    expect(list.find(o => o.value === 'staff:ticket')).toMatchObject({
      group: 'staff',
      groupLabel: '员工票',
    });
    expect(list.find(o => o.value === 'dict:read')).toMatchObject({
      group: 'basic',
      groupLabel: '基础接口',
    });
  });

  it('返回副本，调用方改写不影响常量', async () => {
    const list = await svc.scopes();
    list[0].label = '被改写';
    expect(OPEN_SCOPE_OPTIONS[0].label).not.toBe('被改写');
  });
});
