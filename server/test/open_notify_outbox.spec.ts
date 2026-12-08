import 'reflect-metadata';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import axios from 'axios';
import {
  MallOutboxService,
  OUTBOX_STATUS,
  MAX_RETRY,
  MALL_EVENT_ENDPOINT,
  getBackoffMinutes,
  buildEventTarget,
} from '../src/modules/mall/service/outbox';
import { computeOpenSign } from '../src/modules/mall/service/sign';
import { OpenNotifyOutboxEntity } from '../src/modules/mall/entity/outbox';
import { OpenAppCredentialEntity } from '../src/modules/mall/entity/credential';
import { BrandConfEntity } from '../src/modules/brand/entity/conf';

jest.mock('axios', () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));

jest.mock('../src/comm/env', () => {
  const actual = jest.requireActual('../src/comm/env');
  return { ...actual, isStaging: jest.fn(() => false) };
});

const mockedAxios = axios as unknown as jest.Mocked<typeof axios>;
const env = require('../src/comm/env') as { isStaging: jest.Mock };

function duplicateError(): any {
  const err: any = new Error('Duplicate entry for key');
  err.code = 'ER_DUP_ENTRY';
  err.errno = 1062;
  return err;
}

class FakeOutboxRepo {
  rows: any[] = [];
  updates: Array<{ criteria: any; patch: any }> = [];

  insert = jest.fn(async (row: any) => {
    if (this.rows.some(r => r.eventId === row.eventId)) {
      throw duplicateError();
    }
    const inserted = {
      id: this.rows.length + 1,
      createTime: '2026-12-07 10:00:00',
      ...row,
    };
    this.rows.push(inserted);
    return inserted;
  });

  find = jest.fn(async (opts: any) => {
    const where = Array.isArray(opts.where) ? opts.where : [opts.where];
    const statuses = where.map(w => w && w.status).filter(v => v !== undefined);
    return this.rows
      .filter(row => statuses.length === 0 || statuses.includes(row.status))
      .filter(
        row =>
          row.nextRetryTime == null ||
          new Date(row.nextRetryTime).getTime() <= Date.now()
      )
      .sort((a, b) => a.id - b.id)
      .slice(0, opts.take ?? 50);
  });

  findOneBy = jest.fn(async (where: any) => {
    return this.rows.find(row => row.eventId === where.eventId) || null;
  });

  update = jest.fn(async (criteria: any, patch: any) => {
    const row = this.rows.find(r => r.id === criteria.id);
    if (row) Object.assign(row, patch);
    this.updates.push({ criteria, patch });
  });
}

class FakeCredentialRepo {
  credentials: any[] = [];

  find = jest.fn(async (opts: any) => {
    return this.credentials.filter(c => c.status === opts.where.status);
  });

  findOneBy = jest.fn(async (where: any) => {
    return (
      this.credentials.find(
        c =>
          c.appId === where.appId &&
          (where.status === undefined || c.status === where.status)
      ) || null
    );
  });
}

class FakeBrandConfRepo {
  confs: any[] = [];

  findOneBy = jest.fn(async (where: any) => {
    return this.confs.find(c => c.brandId === where.brandId) || null;
  });
}

class FakeQueryRunner {
  pending: any[] = [];
  committed = false;
  rolledBack = false;

  constructor(
    private credentialRepo: FakeCredentialRepo,
    private brandConfRepo: FakeBrandConfRepo
  ) {}

  manager = {
    getRepository: (entity: any) => {
      if (entity === OpenAppCredentialEntity) return this.credentialRepo as any;
      if (entity === BrandConfEntity) return this.brandConfRepo as any;
      if (entity === OpenNotifyOutboxEntity) {
        return {
          insert: async (row: any) => {
            this.pending.push({ ...row });
          },
        } as any;
      }
      return {} as any;
    },
    insert: async (entity: any, row: any) => {
      if (entity === OpenNotifyOutboxEntity) {
        if (this.pending.some(r => r.eventId === row.eventId)) {
          throw duplicateError();
        }
        this.pending.push({ ...row });
      }
    },
  };

  async commitTransaction() {
    this.committed = true;
  }

  async rollbackTransaction() {
    this.pending = [];
    this.rolledBack = true;
  }
}

function createService() {
  const outboxRepo = new FakeOutboxRepo();
  const credentialRepo = new FakeCredentialRepo();
  const brandConfRepo = new FakeBrandConfRepo();
  credentialRepo.credentials = [
    {
      appId: 'mall_test',
      appSecret: 'test-secret',
      status: 1,
      remark: '美丽俱乐部',
      brandIds: ['12'],
    },
  ];
  brandConfRepo.confs = [{ brandId: 12, mallBaseUrl: 'https://mall.test' }];

  const service = new MallOutboxService();
  service.outboxEntity = outboxRepo as any;
  service.credentialEntity = credentialRepo as any;
  service.brandConfEntity = brandConfRepo as any;
  service.logger = {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  } as any;
  return { service, outboxRepo, credentialRepo, brandConfRepo };
}

function pendingRow(overrides: Record<string, any> = {}): any {
  return {
    id: 1,
    eventId: 'evt_1',
    type: 'transfer.dispatched',
    payload: { brandId: 12 },
    target: `https://mall.test${MALL_EVENT_ENDPOINT}`,
    targetAppId: 'mall_test',
    status: OUTBOX_STATUS.PENDING,
    retryCount: 0,
    nextRetryTime: new Date(Date.now() - 1000),
    deadLetterTime: null,
    lastError: null,
    createTime: '2026-12-07 10:00:00',
    ...overrides,
  };
}

function networkError(responseStatus?: number): any {
  const err: any = new Error('delivery failed');
  if (responseStatus) {
    err.response = { status: responseStatus, data: 'target error' };
  }
  return err;
}

function emitBlocks(source: string): string[] {
  const marker = 'mallOutboxService.emit({';
  const blocks: string[] = [];
  let from = 0;
  while (true) {
    const start = source.indexOf(marker, from);
    if (start < 0) break;
    const objectStart = start + marker.length - 1;
    let depth = 0;
    let end = -1;
    for (let i = objectStart; i < source.length; i++) {
      if (source[i] === '{') depth++;
      if (source[i] === '}') {
        depth--;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
    if (end < 0) break;
    blocks.push(source.slice(start, end));
    from = end;
  }
  return blocks;
}

function sourceOf(relativePath: string): string {
  return fs.readFileSync(
    path.join(__dirname, '..', 'src', relativePath),
    'utf8'
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  env.isStaging.mockReturnValue(false);
  mockedAxios.post.mockReset();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('open_notify_outbox', () => {
  it('uses the claim-revoked HMAC algorithm and builds the D1 event endpoint', () => {
    const base = 'https://mall.test/';
    expect(buildEventTarget(base)).toBe(
      `https://mall.test${MALL_EVENT_ENDPOINT}`
    );
    expect(buildEventTarget(`https://mall.test${MALL_EVENT_ENDPOINT}`)).toBe(
      `https://mall.test${MALL_EVENT_ENDPOINT}`
    );
    expect(buildEventTarget(null)).toBeNull();

    const secret = 'test-secret';
    const appId = 'mall_test';
    const timestamp = '1733558400';
    const nonce = 'nonce_1';
    const body = '{"eventId":"evt_1"}';
    const bodyHash = crypto
      .createHash('sha256')
      .update(body, 'utf8')
      .digest('hex');
    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${appId}\n${timestamp}\n${nonce}\n${bodyHash}`, 'utf8')
      .digest('hex');
    expect(computeOpenSign(secret, appId, timestamp, nonce, body)).toBe(
      expected
    );
  });

  it('writes through the business queryRunner so rollback removes the outbox row', async () => {
    const { service, outboxRepo, credentialRepo, brandConfRepo } =
      createService();
    const queryRunner = new FakeQueryRunner(credentialRepo, brandConfRepo);

    await service.emit({
      type: 'transfer.dispatched',
      payload: { brandId: 12, transferId: 7 },
      brandId: 12,
      dedupeKey: 'transfer-7-dispatched',
      queryRunner: queryRunner as any,
    });

    expect(outboxRepo.insert).not.toHaveBeenCalled();
    expect(queryRunner.pending).toHaveLength(1);
    expect(queryRunner.pending[0]).toMatchObject({
      eventId: 'transfer-7-dispatched',
      target: `https://mall.test${MALL_EVENT_ENDPOINT}`,
      targetAppId: 'mall_test',
      status: OUTBOX_STATUS.PENDING,
      deadLetterTime: null,
    });

    await queryRunner.rollbackTransaction();
    expect(queryRunner.pending).toHaveLength(0);
    expect(outboxRepo.rows).toHaveLength(0);
  });

  it('deduplicates the same eventId', async () => {
    const { service, outboxRepo } = createService();
    const params = {
      type: 'return.registered',
      payload: { brandId: 12, returnId: 9 },
      brandId: 12,
      dedupeKey: 'return-9-registered',
    };

    await service.emit(params);
    await service.emit(params);

    expect(outboxRepo.rows).toHaveLength(1);
    expect(outboxRepo.rows[0].eventId).toBe('return-9-registered');
  });

  it('retries with the configured backoff schedule and dead-letters after seven failures', async () => {
    const now = 1733558400000;
    jest.spyOn(Date, 'now').mockReturnValue(now);
    const { service, outboxRepo } = createService();
    const row = pendingRow({ nextRetryTime: new Date(now - 1000) });
    outboxRepo.rows.push(row);
    mockedAxios.post.mockRejectedValue(networkError());

    for (let attempt = 1; attempt <= MAX_RETRY; attempt++) {
      row.nextRetryTime = new Date(now - 1000);
      await service.deliverPending();
      const patch = outboxRepo.updates[outboxRepo.updates.length - 1].patch;
      expect(patch.retryCount).toBe(attempt);
      if (attempt < MAX_RETRY) {
        expect(patch.status).toBeUndefined();
        expect(patch.deadLetterTime).toBeNull();
        expect(patch.nextRetryTime.getTime() - now).toBe(
          getBackoffMinutes(attempt) * 60 * 1000
        );
      } else {
        expect(patch.status).toBe(OUTBOX_STATUS.DEAD);
        expect(patch.nextRetryTime).toBeNull();
        expect(patch.deadLetterTime).toBeTruthy();
      }
    }

    expect(mockedAxios.post).toHaveBeenCalledTimes(MAX_RETRY);
    const [url, body, config] = mockedAxios.post.mock.calls[0] as any[];
    expect(url).toBe(row.target);
    expect(JSON.parse(body)).toMatchObject({
      eventId: row.eventId,
      type: row.type,
    });
    expect(config.headers['X-App-Id']).toBe(row.targetAppId);
    expect(config.headers['X-Sign']).toBe(
      computeOpenSign(
        'test-secret',
        row.targetAppId,
        config.headers['X-Timestamp'],
        config.headers['X-Nonce'],
        body
      )
    );
    expect(config.headers['X-Request-Id']).toBeTruthy();

    // 死信不再被捞起自动投递
    await service.deliverPending();
    expect(mockedAxios.post).toHaveBeenCalledTimes(MAX_RETRY);
  });

  it('dead-letters a non-retryable 4xx immediately', async () => {
    const now = 1733558400000;
    jest.spyOn(Date, 'now').mockReturnValue(now);
    const { service, outboxRepo } = createService();
    outboxRepo.rows.push(pendingRow({ nextRetryTime: new Date(now - 1000) }));
    mockedAxios.post.mockRejectedValue(networkError(400));

    await service.deliverPending();

    const patch = outboxRepo.updates[0].patch;
    expect(patch.status).toBe(OUTBOX_STATUS.DEAD);
    expect(patch.retryCount).toBe(1);
    expect(patch.deadLetterTime).toBeTruthy();
    expect(patch.nextRetryTime).toBeNull();
    expect(mockedAxios.post).toHaveBeenCalledTimes(1);
  });

  it('does not make an outbound call in staging', async () => {
    env.isStaging.mockReturnValue(true);
    const now = 1733558400000;
    jest.spyOn(Date, 'now').mockReturnValue(now);
    const { service, outboxRepo } = createService();
    const row = pendingRow({ nextRetryTime: new Date(now - 1000) });
    outboxRepo.rows.push(row);
    mockedAxios.post.mockResolvedValue({ status: 200 } as any);

    await service.deliverPending();

    expect(mockedAxios.post).not.toHaveBeenCalled();
    expect(row.status).toBe(OUTBOX_STATUS.DELIVERED);
    expect(outboxRepo.updates[0].patch.lastError).toBeNull();
  });

  it('redelivers dead letters and keeps delivered events idempotent', async () => {
    const { service, outboxRepo } = createService();
    const row = pendingRow({
      eventId: 'evt_dead',
      status: OUTBOX_STATUS.DEAD,
      retryCount: MAX_RETRY,
      deadLetterTime: new Date(),
      nextRetryTime: null,
      lastError: { message: 'failed' },
    });
    outboxRepo.rows.push(row);

    await service.redeliver('evt_dead');

    expect(row.status).toBe(OUTBOX_STATUS.PENDING);
    expect(row.retryCount).toBe(0);
    expect(row.deadLetterTime).toBeNull();
    expect(row.lastError).toBeNull();
    expect(row.nextRetryTime).toBeTruthy();

    row.status = OUTBOX_STATUS.DELIVERED;
    await service.redeliver('evt_dead');
    expect(row.status).toBe(OUTBOX_STATUS.DELIVERED);
  });

  it('keeps goods instrumentation in business transactions and out of the warning event bus', () => {
    const warningCallers = [
      'modules/inventory/service/stock.ts',
      'modules/itemcode/service/code.ts',
      'modules/itemcode/service/veritylog.ts',
      'modules/user/service/account.ts',
    ];
    for (const file of warningCallers) {
      const activeWarningBusLines = sourceOf(file)
        .split('\n')
        .filter(line => !line.trim().startsWith('//'))
        .filter(line =>
          /coolEventManager\.emit\(\s*['"]warning\.create['"]/.test(line)
        );
      expect(activeWarningBusLines).toEqual([]);
    }

    const transferSource = sourceOf('modules/inventory/service/transfer.ts');
    expect(transferSource).toMatch(
      /@CoolTransaction\(\{ isolation: 'SERIALIZABLE' \}\)\s*async reportException\(/
    );
    const reportStart = transferSource.indexOf('async reportException');
    const reportSection = transferSource.slice(reportStart, reportStart + 4000);
    expect(reportSection).toContain('queryRunner');
    expect(reportSection).not.toContain('无事务上下文');

    // 每日扫描 near_confirm 没有业务事务可挂；其余 emit 均显式携带事务上下文。
    const transactionalSources = [
      sourceOf('modules/inventory/service/transfer.ts'),
      sourceOf('modules/inventory/service/return.ts'),
      sourceOf('modules/warning/service/warning.ts'),
    ];
    for (const source of transactionalSources) {
      const blocks = emitBlocks(source);
      expect(blocks.length).toBeGreaterThan(0);
      for (const block of blocks) {
        expect(block).toContain('queryRunner');
      }
    }
  });
});
