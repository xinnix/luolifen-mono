/**
 * 数据库自动迁移 runner 纯逻辑单测（scripts/migrate-lib.js）。
 *
 * 不连真实 MySQL：用假连接验证 dry-run、baseline、checksum 校验、失败中断与互斥锁行为；
 * 真实 MySQL 演练见 server/migrations/README.md 与本 PR 描述。
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

// migrate-lib.js 是 CommonJS 纯 JS（生产镜像里由 node 直接运行），单测用 require 引入
// eslint-disable-next-line @typescript-eslint/no-var-requires
const lib = require('../scripts/migrate-lib.js');

const makeMigration = (version: string, name: string, sql = 'SELECT 1;') => ({
  version,
  name,
  filename: `${version}_${name}.sql`,
  sql,
  checksum: lib.checksum(sql),
});

const makeConn = (opts: {
  existingRows?: any[];
  tablePresent?: boolean;
  failOnSqlContains?: string;
} = {}) => {
  const queries: Array<{ sql: string; params?: any[] }> = [];
  const query = jest.fn(async (sql: string, params?: any[]) => {
    queries.push({ sql, params });
    if (sql.includes('information_schema.tables')) {
      return [opts.tablePresent === false ? [] : [{ ok: 1 }]];
    }
    if (/^SELECT version, name, checksum/i.test(sql.trim())) {
      return [opts.existingRows ?? []];
    }
    if (/^INSERT INTO schema_migrations/i.test(sql.trim())) {
      return [{ affectedRows: 1 }];
    }
    if (opts.failOnSqlContains && sql.includes(opts.failOnSqlContains)) {
      throw Object.assign(new Error('Table already exists'), {
        errno: 1050,
        code: 'ER_TABLE_EXISTS_ERROR',
        sqlMessage: 'Table already exists',
      });
    }
    return [{ affectedRows: 1 }];
  });
  return { conn: { query }, queries };
};

describe('迁移文件名解析与目录加载', () => {
  it('合法文件名解析出版本与描述', () => {
    expect(lib.parseMigrationFilename('20261228120000_add_foo_column.sql')).toEqual({
      version: '20261228120000',
      name: 'add_foo_column',
    });
  });

  it.each([
    'add_foo.sql',
    '20261228120000-add-foo.sql',
    '20261228120000_AddFoo.sql',
    '2026122812000_short.sql',
    '20261228120000__double.sql',
    '20261228120000_add_foo.SQL',
    '20261228120000_add_foo.sql.bak',
  ])('非法文件名被拒绝：%s', name => {
    expect(lib.parseMigrationFilename(name)).toBeNull();
  });

  it('loadMigrations 按版本升序、忽略非 sql 文件', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'migrate-test-'));
    try {
      fs.writeFileSync(path.join(dir, 'README.md'), '# doc');
      fs.writeFileSync(path.join(dir, '.gitkeep'), '');
      fs.writeFileSync(path.join(dir, '20261228120002_second.sql'), 'SELECT 2;');
      fs.writeFileSync(path.join(dir, '20261228120001_first.sql'), 'SELECT 1;');
      const list = lib.loadMigrations(dir);
      expect(list.map((m: any) => m.filename)).toEqual([
        '20261228120001_first.sql',
        '20261228120002_second.sql',
      ]);
      expect(list[0].checksum).toBe(lib.checksum('SELECT 1;'));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('loadMigrations 拒绝非法文件名与重复版本', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'migrate-test-'));
    try {
      fs.writeFileSync(path.join(dir, 'bad_name.sql'), 'SELECT 1;');
      expect(() => lib.loadMigrations(dir)).toThrow(/文件名不合规/);
      fs.rmSync(path.join(dir, 'bad_name.sql'));
      fs.writeFileSync(path.join(dir, '20261228120001_a.sql'), 'SELECT 1;');
      fs.writeFileSync(path.join(dir, '20261228120001_b.sql'), 'SELECT 2;');
      expect(() => lib.loadMigrations(dir)).toThrow(/版本号重复/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('仓库内 server/migrations 目录当前通过命名校验', () => {
    const dir = path.join(__dirname, '..', 'migrations');
    expect(() => lib.loadMigrations(dir)).not.toThrow();
  });
});

describe('checksum 校验与待执行分析', () => {
  const m1 = makeMigration('20261228120001', 'first', 'SELECT 1;');
  const m2 = makeMigration('20261228120002', 'second', 'SELECT 2;');

  it('未应用的进入 pending，已应用的跳过', () => {
    const { pending, mismatched, unknownApplied } = lib.analyzeMigrations(
      [m1, m2],
      [{ version: m1.version, name: m1.name, checksum: m1.checksum }]
    );
    expect(pending.map((m: any) => m.version)).toEqual([m2.version]);
    expect(mismatched).toHaveLength(0);
    expect(unknownApplied).toHaveLength(0);
  });

  it('已应用文件 checksum 不一致时被识别', () => {
    const { mismatched } = lib.analyzeMigrations([m1], [
      { version: m1.version, name: m1.name, checksum: 'x'.repeat(64) },
    ]);
    expect(mismatched).toHaveLength(1);
    expect(mismatched[0].version).toBe(m1.version);
  });

  it('库内存在但目录已无对应文件时归入 unknownApplied', () => {
    const { unknownApplied } = lib.analyzeMigrations([], [
      { version: m1.version, name: 'gone', checksum: 'a'.repeat(64) },
    ]);
    expect(unknownApplied).toHaveLength(1);
  });
});

describe('baseline 规划', () => {
  const m1 = makeMigration('20261228120001', 'first');
  const m2 = makeMigration('20261228120002', 'second');

  it('--baseline all 只挑未记录的版本', () => {
    const plan = lib.planBaseline([m1, m2], [
      { version: m1.version, name: m1.name, checksum: m1.checksum },
    ], 'all');
    expect(plan.toInsert.map((m: any) => m.version)).toEqual([m2.version]);
    expect(plan.alreadyApplied.map((m: any) => m.version)).toEqual([m1.version]);
  });

  it('--baseline <版本> 只标记指定版本', () => {
    const plan = lib.planBaseline([m1, m2], [], m2.version);
    expect(plan.toInsert.map((m: any) => m.version)).toEqual([m2.version]);
  });

  it('--baseline 指定不存在的版本报错', () => {
    expect(() => lib.planBaseline([m1], [], '20990101000000')).toThrow(
      /不存在于迁移目录/
    );
  });
});

describe('命令行参数与运行模式', () => {
  it('解析各开关', () => {
    const args = lib.parseArgs([
      '--dry-run',
      '--dir',
      '/tmp/x',
      '--force',
    ]);
    expect(args).toMatchObject({
      dryRun: true,
      baseline: null,
      dir: '/tmp/x',
      force: true,
    });
    expect(lib.parseArgs(['--baseline=all']).baseline).toBe('all');
    expect(lib.parseArgs(['--baseline', '20261228120000']).baseline).toBe(
      '20261228120000'
    );
  });

  it('未知参数 / 非法 baseline / baseline 与 dry-run 冲突报错', () => {
    expect(() => lib.parseArgs(['--nope'])).toThrow(/未知参数/);
    expect(() => lib.parseArgs(['--baseline', '2026'])).toThrow(/不合法/);
    expect(() => lib.parseArgs(['--baseline'])).toThrow(/需要一个参数/);
    expect(() => lib.parseArgs(['--baseline', 'all', '--dry-run'])).toThrow(
      /不能同时使用/
    );
  });

  it('NODE_ENV=production 自动执行', () => {
    const mode = lib.resolveRunMode({ argv: [], env: { NODE_ENV: 'production' } });
    expect(mode.action).toBe('run');
  });

  it('本地开发（非 production）默认跳过，--force / RUN_MIGRATIONS=true 才执行', () => {
    expect(lib.resolveRunMode({ argv: [], env: { NODE_ENV: 'local' } }).action).toBe('skip');
    expect(lib.resolveRunMode({ argv: [], env: {} }).action).toBe('skip');
    expect(
      lib.resolveRunMode({ argv: ['--force'], env: { NODE_ENV: 'local' } }).action
    ).toBe('run');
    expect(
      lib.resolveRunMode({ argv: [], env: { RUN_MIGRATIONS: 'true' } }).action
    ).toBe('run');
  });

  it('RUN_MIGRATIONS=false 与 --skip 是逃生开关，优先于 production', () => {
    const off = lib.resolveRunMode({
      argv: [],
      env: { NODE_ENV: 'production', RUN_MIGRATIONS: 'false' },
    });
    expect(off.action).toBe('skip');
    expect(off.reason).toBe('RUN_MIGRATIONS=false');
    const skip = lib.resolveRunMode({
      argv: ['--skip'],
      env: { NODE_ENV: 'production' },
    });
    expect(skip.action).toBe('skip');
    expect(skip.reason).toBe('指定了 --skip');
  });

  it('--help 返回帮助', () => {
    expect(lib.resolveRunMode({ argv: ['--help'], env: {} }).action).toBe('help');
  });
});

describe('SQL 危险模式检查', () => {
  const rules = (sql: string) => lib.findDangerousSql(sql).map((h: any) => h.rule);

  it('允许普通幂等 DDL 与带条件 UPDATE/DELETE', () => {
    const sql = `
      -- 注释里的 DROP TABLE 不算
      CREATE TABLE IF NOT EXISTS t (id int);
      /* DROP TABLE t2; */
      INSERT INTO t VALUES (1) ON DUPLICATE KEY UPDATE id = id;
      UPDATE t SET id = 2 WHERE id = 1;
      DELETE FROM t WHERE id = 9;
      SELECT 'drop table x'; -- 字符串不算
    `;
    expect(rules(sql)).toEqual([]);
  });

  it('拒绝 DELIMITER 与存储过程/触发器', () => {
    expect(rules('DELIMITER $$\nCREATE PROCEDURE p() BEGIN END$$')).toEqual(
      expect.arrayContaining(['delimiter', 'routine'])
    );
    expect(rules('CREATE DEFINER=`root`@`%` FUNCTION f() RETURNS int RETURN 1;')).toEqual(
      ['routine']
    );
    expect(rules('CREATE TRIGGER tr AFTER INSERT ON t FOR EACH ROW SET @a=1;')).toEqual([
      'routine',
    ]);
  });

  it('拒绝 DROP TABLE / TRUNCATE / 无条件 DELETE、UPDATE', () => {
    expect(rules('DROP TABLE t;')).toEqual(['drop']);
    expect(rules('DROP TABLE IF EXISTS t;')).toEqual(['drop']);
    expect(rules('DROP DATABASE foo;')).toEqual(['drop']);
    expect(rules('TRUNCATE TABLE t;')).toEqual(['truncate']);
    expect(rules('DELETE FROM user_account;')).toEqual(['delete_without_where']);
    expect(rules('UPDATE user_account SET points = 0;')).toEqual(['update_without_where']);
  });

  it('validateMigrationFiles 汇总各文件问题', () => {
    const errors = lib.validateMigrationFiles([
      makeMigration('20261228120001', 'bad_one', 'DROP TABLE t;'),
      makeMigration('20261228120002', 'bad_two', 'DELIMITER $$'),
    ]);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toContain('20261228120001_bad_one.sql');
    expect(errors[1]).toContain('20261228120002_bad_two.sql');
  });
});

describe('execute 流程（假连接）', () => {
  const m1 = makeMigration('20261228120001', 'first', 'CREATE TABLE IF NOT EXISTS a (id int);');
  const m2 = makeMigration('20261228120002', 'second', 'SELECT 2;');
  const noop = () => {};

  it('dry-run 只列待执行，不建表、不执行 SQL', async () => {
    const { conn, queries } = makeConn({ tablePresent: false });
    const logs: string[] = [];
    const result = await lib.execute({
      conn,
      migrations: [m1, m2],
      args: { dryRun: true, baseline: null },
      log: (s: string) => logs.push(s),
    });
    expect(result.pending.map((m: any) => m.version)).toEqual([m1.version, m2.version]);
    expect(queries.some(q => /CREATE TABLE IF NOT EXISTS schema_migrations/i.test(q.sql))).toBe(false);
    expect(queries.some(q => q.sql === m1.sql || q.sql === m2.sql)).toBe(false);
    expect(logs.join('\n')).toContain('20261228120001_first.sql');
    expect(logs.join('\n')).toContain('dry-run');
  });

  it('按版本顺序执行未应用迁移并写入记录', async () => {
    const { conn, queries } = makeConn({
      existingRows: [{ version: m1.version, name: m1.name, checksum: m1.checksum }],
    });
    const result = await lib.execute({
      conn,
      migrations: [m1, m2],
      args: { dryRun: false, baseline: null },
      log: noop,
    });
    expect(result.applied.map((m: any) => m.version)).toEqual([m2.version]);
    expect(queries.some(q => q.sql === m1.sql)).toBe(false);
    expect(queries.some(q => q.sql === m2.sql)).toBe(true);
    const insert = queries.filter(q => /^INSERT INTO schema_migrations/i.test(q.sql));
    expect(insert).toHaveLength(1);
    expect(insert[0].params?.slice(0, 3)).toEqual([m2.version, m2.name, m2.checksum]);
  });

  it('失败立即停止，后续迁移不执行、不写记录、错误信息带文件名', async () => {
    const m3 = makeMigration('20261228120003', 'third', 'CREATE TABLE b (id int);');
    const { conn, queries } = makeConn({
      existingRows: [],
      failOnSqlContains: m2.sql,
    });
    await expect(
      lib.execute({
        conn,
        migrations: [m1, m2, m3],
        args: { dryRun: false, baseline: null },
        log: noop,
      })
    ).rejects.toThrow(/执行失败 20261228120002_second\.sql/);
    // m1 已执行并记录，m2 失败无记录，m3 完全没有执行
    expect(queries.some(q => q.sql === m1.sql)).toBe(true);
    expect(queries.some(q => q.sql === m3.sql)).toBe(false);
    const insert = queries.filter(q => /^INSERT INTO schema_migrations/i.test(q.sql));
    expect(insert.map(q => q.params?.[0])).toEqual([m1.version]);
  });

  it('已应用文件 checksum 不一致时拒绝执行任何迁移', async () => {
    const { conn, queries } = makeConn({
      existingRows: [{ version: m1.version, name: m1.name, checksum: 'x'.repeat(64) }],
    });
    await expect(
      lib.execute({
        conn,
        migrations: [m1, m2],
        args: { dryRun: false, baseline: null },
        log: noop,
      })
    ).rejects.toThrow(/checksum 不一致/);
    expect(queries.some(q => q.sql === m2.sql)).toBe(false);
    expect(
      queries.some(q => /^INSERT INTO schema_migrations/i.test(q.sql))
    ).toBe(false);
  });

  it('--baseline all 只写记录不执行 SQL', async () => {
    const { conn, queries } = makeConn({ existingRows: [] });
    const result = await lib.execute({
      conn,
      migrations: [m1, m2],
      args: { dryRun: false, baseline: 'all' },
      log: noop,
    });
    expect(result.baseline.map((m: any) => m.version)).toEqual([m1.version, m2.version]);
    expect(queries.some(q => q.sql === m1.sql || q.sql === m2.sql)).toBe(false);
    const insert = queries.filter(q => /^INSERT INTO schema_migrations/i.test(q.sql));
    expect(insert).toHaveLength(2);
    expect(insert.every(q => q.params?.[3] === undefined || q.sql.includes('NOW(), 0'))).toBe(
      true
    );
  });

  it('无待执行迁移时也建表并正常返回', async () => {
    const { conn } = makeConn({
      existingRows: [
        { version: m1.version, name: m1.name, checksum: m1.checksum },
        { version: m2.version, name: m2.name, checksum: m2.checksum },
      ],
    });
    const result = await lib.execute({
      conn,
      migrations: [m1, m2],
      args: { dryRun: false, baseline: null },
      log: noop,
    });
    expect(result.applied).toEqual([]);
  });
});

describe('互斥锁', () => {
  it('GET_LOCK 返回 1 通过，返回 0 报错退出', async () => {
    const okConn = {
      query: jest.fn(async () => [[{ ok: 1 }]]),
    };
    await expect(lib.acquireLock(okConn, 60)).resolves.toBeUndefined();
    expect(okConn.query).toHaveBeenCalledWith('SELECT GET_LOCK(?, ?) AS ok', [
      lib.LOCK_NAME,
      60,
    ]);

    const timeoutConn = {
      query: jest.fn(async () => [[{ ok: 0 }]]),
    };
    await expect(lib.acquireLock(timeoutConn, 5)).rejects.toThrow(/获取迁移互斥锁失败/);
  });

  it('releaseLock 调用 RELEASE_LOCK，自身失败不抛出', async () => {
    const conn = { query: jest.fn(async () => [[]]) };
    await lib.releaseLock(conn);
    expect(conn.query).toHaveBeenCalledWith('SELECT RELEASE_LOCK(?)', [lib.LOCK_NAME]);

    const broken = {
      query: jest.fn(async () => {
        throw new Error('connection gone');
      }),
    };
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(lib.releaseLock(broken)).resolves.toBeUndefined();
    spy.mockRestore();
  });
});
