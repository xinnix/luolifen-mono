import { OPEN_SCOPES, OPEN_SCOPE_LABELS, OPEN_SCOPE_OPTIONS } from '../src/modules/mall/open_error';
import { QUERY_SCOPES } from '../src/modules/mall/open_mall_contract';
import { MallCredentialService } from '../src/modules/mall/service/credential';

/**
 * 开放通道凭据作用域字典守护测试：
 * 1. 字典选项 value 完全由 OPEN_SCOPES 派生（数量/顺序/取值一致，避免管理端手写漂移）；
 * 2. 包含 3 个已上线只读查询作用域（customer_activity/store_metrics/guide_overview）；
 * 3. 每个作用域都有非空中文标签，服务接口返回副本。
 */
describe('OPEN_SCOPE_OPTIONS 与 OPEN_SCOPES 同源', () => {
  it('选项数量与顺序恒等于 OPEN_SCOPES（14 项，含 item 113 写入作用域）', () => {
    expect(OPEN_SCOPES).toHaveLength(14);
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
    expect(labelOf('dict:read')).toBe('字典数据');
    expect(labelOf('write:guide_stores')).toBe('美导下辖门店调整');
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

  it('返回副本，调用方改写不影响常量', async () => {
    const list = await svc.scopes();
    list[0].label = '被改写';
    expect(OPEN_SCOPE_OPTIONS[0].label).not.toBe('被改写');
  });
});
