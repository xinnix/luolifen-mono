import * as fs from 'fs';
import * as path from 'path';
import { OPEN_SCOPES } from '../src/modules/mall/open_error';
import { QUERY_SCOPES } from '../src/modules/mall/open_mall_contract';

/**
 * 手工 SQL 迁移脚本守护测试：
 * 1. 开放通道内置凭据的只读 scope 补全脚本（20261222 + 20261224）合起来必须覆盖
 *    OPEN_SCOPES 中的全部 query:*（历史上新增 query:guide_stores 时漏补 SQL，靠本测试防漂移）；
 * 2. open_mall_query_log 建表脚本必须包含实体全部业务列（缺表时审计写入异常被吞，静默丢日志）。
 */

const sqlDir = path.join(__dirname, '../sql');
const readSql = (name: string) => fs.readFileSync(path.join(sqlDir, name), 'utf8');

describe('开放通道凭据只读 scope 补全 SQL', () => {
  it('20261222 + 20261224 两个脚本合起来覆盖全部 query:* 作用域', () => {
    const scripts = [
      readSql('open_credential_default_readonly_scopes_20261222.sql'),
      readSql('open_credential_guide_stores_scope_20261224.sql'),
      readSql('open_credential_person_map_scope_20261231.sql'),
    ].join('\n');
    const appended = new Set<string>();
    const re = /CONCAT_WS\([^)]*?(?:NULLIF\(scopes,\s*''\)|scopes),\s*'([^']+)'\)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(scripts))) {
      appended.add(m[1]);
    }
    const expectedQueryScopes = OPEN_SCOPES.filter(s => s.startsWith('query:'));
    expect(expectedQueryScopes.length).toBe(Object.keys(QUERY_SCOPES).length);
    for (const scope of expectedQueryScopes) {
      expect(appended.has(scope)).toBe(true);
    }
    // 不自动追加写入/签票作用域（需管理员按需授权）
    expect(appended.has('staff:ticket')).toBe(false);
    expect(appended.has('write:guide_stores')).toBe(false);
  });

  it('20261224 脚本使用 FIND_IN_SET 守卫，可重复执行', () => {
    const sql = readSql('open_credential_guide_stores_scope_20261224.sql');
    expect(sql).toContain("FIND_IN_SET('query:guide_stores', scopes)");
    expect(sql).toContain("remark LIKE '%美丽俱乐部%'");
  });

  it('20261231 person_map scope 脚本幂等且仅追加 query:person_map', () => {
    const sql = readSql('open_credential_person_map_scope_20261231.sql');
    expect(sql).toContain("FIND_IN_SET('query:person_map', scopes)");
    expect(sql).toContain("remark LIKE '%美丽俱乐部%'");
    expect(sql).toContain("'query:person_map'");
  });

  it('20261228 员工企微通知 scope 脚本幂等且仅追加启用凭据的 write:staff_notify', () => {
    const sql = readSql('open_credential_write_staff_notify_20261228.sql');
    expect(sql).toContain("FIND_IN_SET('write:staff_notify', scopes)");
    expect(sql).toContain("remark LIKE '%美丽俱乐部%'");
    expect(sql).toContain('status = 1');
    expect(sql).toContain("'write:staff_notify'");
  });
});

describe('wecomorg 组织投影管理端权限点 SQL', () => {
  const sql = readSql('wecom_org_projection_perms_20261231.sql');

  it('声明两个新权限点且与原 orgSync 页面菜单同挂载、带幂等判重', () => {
    expect(sql).toContain("'wecomorg:orgSync:projection:status'");
    expect(sql).toContain("'wecomorg:orgSync:projection:full'");
    expect(sql).toContain("router = '/wecom/org-sync'");
    expect(sql).toContain('WHERE @orgSyncMenuId IS NOT NULL');
    expect(sql).toContain('NOT EXISTS');
    expect(sql).toContain("r.label IN ('admin', 'luolifen_op')");
  });
});

describe('open_mall_query_log 建表 SQL', () => {
  const sql = readSql('open_mall_query_log_20261224.sql');

  it('使用 CREATE TABLE IF NOT EXISTS 幂等建表', () => {
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS `open_mall_query_log`/);
  });

  it('包含实体全部业务列与 BaseEntity 列', () => {
    const columns = [
      'id',
      'credentialId',
      'appId',
      'adminUserId',
      'staffUserId',
      'queryType',
      'scopeType',
      'query',
      'rowCount',
      'costMs',
      'result',
      'createTime',
      'updateTime',
      'tenantId',
    ];
    for (const col of columns) {
      expect(sql).toContain('`' + col + '`');
    }
  });
});

describe('人员主档批 4 审计表与菜单权限 SQL', () => {
  const sql = readSql('base_person_admin_20261227.sql');

  it('审计表 base_person_op_log 幂等建表且包含实体全部列', () => {
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS `base_person_op_log`/);
    const columns = [
      'id',
      'operatorId',
      'operatorName',
      'action',
      'targetType',
      'personId',
      'sourceTable',
      'sourceId',
      'beforeJson',
      'afterJson',
      'remark',
      'createTime',
      'updateTime',
      'tenantId',
    ];
    for (const col of columns) {
      expect(sql).toContain('`' + col + '`');
    }
  });

  it('菜单 SQL 与 base/menu.json 覆盖管理端全部权限点', () => {
    const perms = [
      'base:person:personPage',
      'base:person:personDetail',
      'base:person:conflictList',
      'base:person:opLogs',
      'base:person:mergePersons',
      'base:person:unbindIdentity',
      'base:person:bindIdentityManual',
      'base:person:setPhoneShared',
      'base:person:moveSourceRow',
      'base:person:changeStatus',
    ];
    const menuJson = fs.readFileSync(
      path.join(__dirname, '../src/modules/base/menu.json'),
      'utf8'
    );
    for (const perm of perms) {
      expect(sql).toContain(perm);
      expect(menuJson).toContain(perm);
    }
    expect(sql).toContain("router = '/person/master'");
    expect(sql).toContain("router = '/person/conflict'");
    expect(menuJson).toContain('modules/base/views/person.vue');
    expect(menuJson).toContain('modules/base/views/personConflict.vue');
  });
});
