import { OPEN_SCOPE_OPTIONS } from '../src/modules/mall/open_error';
import {
  MALL_CREDENTIAL_REMARK_KEYWORD,
  CRITICAL_INTEGRATION_SCOPES,
  defaultAddScopes,
  missingReadonlyScopes,
  missingCriticalScopes,
  remarkHasMallKeyword,
} from '../../admin/src/modules/mall/utils/scopes';

/**
 * 管理端凭据页作用域纯逻辑守护测试（与后端字典同源输入）：
 * 1. 签发默认勾选仍只包含基础接口 + 只读查询，不默认放开写入/员工票；
 * 2. 编辑时缺只读 query:* 会被提示（含 query:guide_stores）；
 * 3. 跨系统联调关键 scope 缺失提示覆盖 query:guide_stores / write:guide_stores / staff:ticket；
 * 4. 备注关键字校验与三条出站链路硬编码口径一致（含「美丽俱乐部」）。
 */
describe('管理端凭据页作用域提示逻辑', () => {
  const options = OPEN_SCOPE_OPTIONS.map(o => ({ ...o }));

  it('签发默认勾选 = basic + query，不含 staff:ticket / write:guide_stores', () => {
    const defaults = defaultAddScopes(options);
    expect(defaults).toEqual(
      options.filter(o => o.group === 'basic' || o.group === 'query').map(o => o.value)
    );
    expect(defaults).toContain('query:guide_stores');
    expect(defaults).not.toContain('staff:ticket');
    expect(defaults).not.toContain('write:guide_stores');
  });

  it('编辑时缺少 query:guide_stores 会被只读缺失提示捕获', () => {
    const missing = missingReadonlyScopes(['query:inventory'], options);
    expect(missing.map(o => o.value)).toContain('query:guide_stores');
  });

  it('跨系统关键 scope 缺失提示覆盖三项，且只提示已注册项', () => {
    expect([...CRITICAL_INTEGRATION_SCOPES]).toEqual([
      'query:guide_stores',
      'write:guide_stores',
      'staff:ticket',
    ]);
    expect(missingCriticalScopes([], options).map(o => o.value)).toEqual([
      'query:guide_stores',
      'write:guide_stores',
      'staff:ticket',
    ]);
    expect(
      missingCriticalScopes(['query:guide_stores', 'staff:ticket'], options).map(o => o.value)
    ).toEqual(['write:guide_stores']);
  });

  it('备注必须包含「美丽俱乐部」', () => {
    expect(MALL_CREDENTIAL_REMARK_KEYWORD).toBe('美丽俱乐部');
    expect(remarkHasMallKeyword('美丽俱乐部-生产')).toBe(true);
    expect(remarkHasMallKeyword('meiliclub 联调')).toBe(false);
    expect(remarkHasMallKeyword('')).toBe(false);
    expect(remarkHasMallKeyword(null)).toBe(false);
  });
});
