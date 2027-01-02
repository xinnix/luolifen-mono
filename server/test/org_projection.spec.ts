import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import {
  EXAMPLE_ORG_PROJECTION_PAYLOAD,
  OUTBOX_EVENT_TYPES,
  OUTBOX_PAYLOAD_CONTRACT,
  OrgProjectionPayloadSchema,
} from '../src/modules/mall/open_mall_contract';
import { MallOutboxService } from '../src/modules/mall/service/outbox';
import {
  OrgProjectionService,
  ORG_PROJECTION_STATE_KEY,
  ORG_PROJECTION_CHUNK_SIZE,
  nextProjectionRevision,
  orgProjectionEventId,
} from '../src/modules/wecomorg/service/projection';
import {
  buildOrgProjectionMembers,
  collectOrgProjectionDirty,
  memberMatchesDirty,
} from '../src/modules/wecomorg/service/projection_model';

/**
 * item 232 P1 组织/人员投影事件（org.projection）单测：
 * 契约/黄金载荷、成员聚合（多身份合并/无主档不丢人/字段齐全）、
 * 增量水位与确定性 eventId、分片、outbox 集团级凭据解析。
 */

const MEMBER_KEYS = [
  'personExtId',
  'name',
  'phone',
  'wecomUserid',
  'title',
  'roles',
  'status',
  'expertExtIds',
  'guideExtIds',
  'staffExtIds',
  'baseUserIds',
  'storeExternalIds',
  'dealerExternalIds',
  'wecomDeptIds',
];

const SNAPSHOT = () => ({
  persons: [
    { id: 1, name: ' 张三 ', phone: '138-0013-8000', status: 1, mergedIntoId: null, updateTime: '2026-12-30 10:00:00' },
    { id: 2, name: '李四', phone: '13900139000', status: 2, mergedIntoId: 1, updateTime: '2026-12-30 10:00:00' },
    { id: 3, name: '王五', phone: '', status: 0, mergedIntoId: null, updateTime: '2026-12-30 10:00:00' },
  ],
  identities: [
    { id: 50, personId: 1, identityType: 'wecom_userid', identityValue: 'ident-u1', updateTime: '2026-12-30 10:00:00' },
    { id: 51, personId: 3, identityType: 'wecom_userid', identityValue: 'u3', updateTime: '2026-12-30 10:00:00' },
  ],
  baseUsers: [
    { id: 10, personId: 1, name: '张三管理', phone: '', qywxUserId: 'base-u10', dealerId: 88, status: 1, isDeleted: 0, updateTime: '2026-12-30 10:00:00' },
    { id: 11, personId: 2, name: '李四管理', phone: '13900139000', qywxUserId: '', dealerId: 25, status: 1, isDeleted: 0, updateTime: '2026-12-30 10:00:00' },
  ],
  experts: [
    { id: 30, personId: 1, name: '张三', phone: '13800138000', storeId: 88, dealerId: 25, status: 1, isDeleted: 0, updateTime: '2026-12-30 10:00:00' },
    { id: 31, personId: 1, name: '张三', phone: '13800138000', storeId: 89, dealerId: 25, status: 0, isDeleted: 0, updateTime: '2026-12-30 10:00:00' },
    { id: 32, personId: null, name: '赵六', phone: '13700137000', storeId: 89, dealerId: 25, status: 1, isDeleted: 0, updateTime: '2026-12-30 10:00:00' },
    { id: 33, personId: null, name: '赵六', phone: '+8613700137000', storeId: 89, dealerId: 25, status: 1, isDeleted: 0, updateTime: '2026-12-30 10:00:00' },
    { id: 34, personId: null, name: '孙八', phone: '', storeId: null, dealerId: 25, status: 1, isDeleted: 0, updateTime: '2026-12-30 10:00:00' },
  ],
  guides: [
    { id: 40, personId: 1, name: '张三', phone: '13800138000', dealerId: 25, status: 1, isDeleted: 0, updateTime: '2026-12-30 10:00:00' },
  ],
  staffs: [
    { id: 1, personId: 1, nickname: '张三', phone: '13800138000', qywxUserId: 'u10', status: 1, isDeleted: 0, updateTime: '2026-12-30 10:00:00' },
    { id: 2, personId: 1, nickname: '张三', phone: '13800138000', qywxUserId: 'u10-old', status: 0, isDeleted: 0, updateTime: '2026-12-30 10:00:00' },
    { id: 9, personId: null, nickname: '赵六员工', phone: '13700137000', qywxUserId: 'wx-orphan', status: 1, isDeleted: 0, updateTime: '2026-12-30 10:00:00' },
    { id: 21, personId: null, nickname: '李四员工', phone: '13900139000', qywxUserId: 'wx-merged', status: 1, isDeleted: 0, updateTime: '2026-12-30 10:00:00' },
  ],
  guideStores: [],
  dealers: [
    { id: 1, name: '总部', parentId: 0, isStore: 0, status: 1, isDeleted: 0, updateTime: '2026-12-30 10:00:00' },
    { id: 25, name: '华东', parentId: 1, isStore: 0, status: 1, isDeleted: 0, updateTime: '2026-12-30 10:00:00' },
    { id: 88, name: '滨江店', parentId: 25, isStore: 1, status: 1, isDeleted: 0, updateTime: '2026-12-30 10:00:00' },
    { id: 89, name: '西湖店', parentId: 25, isStore: 1, status: 1, isDeleted: 0, updateTime: '2026-12-30 10:00:00' },
  ],
  deptMaps: [
    { id: 1, dealerId: 88, wecomDeptId: 888, updateTime: '2026-12-30 10:00:00' },
    { id: 2, dealerId: 25, wecomDeptId: 250, updateTime: '2026-12-30 10:00:00' },
  ],
});

describe('org.projection 契约与黄金载荷', () => {
  it('事件类型与载荷键登记', () => {
    expect(OUTBOX_EVENT_TYPES.ORG_PROJECTION).toBe('org.projection');
    expect(OUTBOX_PAYLOAD_CONTRACT[OUTBOX_EVENT_TYPES.ORG_PROJECTION]).toEqual([
      'revision',
      'generatedAt',
      'full',
      'members',
    ]);
  });

  it('EXAMPLE 与 fixtures/org-projection-payload.json 均过 schema，成员键一字不差', () => {
    expect(
      OrgProjectionPayloadSchema.safeParse(EXAMPLE_ORG_PROJECTION_PAYLOAD).success
    ).toBe(true);
    const fixturePath = path.join(
      __dirname,
      'fixtures',
      'org-projection-payload.json'
    );
    const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
    for (const key of Object.keys(fixture.examples)) {
      const payload = fixture.examples[key];
      const res = OrgProjectionPayloadSchema.safeParse(payload);
      expect(res.success).toBe(true);
      expect(Object.keys(payload).sort()).toEqual(
        ['revision', 'generatedAt', 'full', 'members'].sort()
      );
      for (const m of payload.members) {
        expect(Object.keys(m).sort()).toEqual([...MEMBER_KEYS].sort());
      }
    }
    expect(fixture.examples.FULL.members[0].title).toBe('美容师');
  });
});

describe('buildOrgProjectionMembers 成员聚合', () => {
  it('一人多身份合并为一条：ext id 升序、roles/title/wecom 优先级/门店/经销商/企微部门齐全', () => {
    const members = buildOrgProjectionMembers(SNAPSHOT());
    const p1 = members.find(m => m.personExtId === 1) as any;
    expect(p1).toMatchObject({
      personExtId: 1,
      name: '张三',
      phone: '13800138000',
      wecomUserid: 'u10', // staff 优先于 base_sys_user/identity
      title: '美容师',
      roles: ['admin', 'expert', 'guide'],
      status: 1,
      expertExtIds: [30, 31],
      guideExtIds: [40],
      staffExtIds: [1, 2],
      baseUserIds: [10],
      storeExternalIds: [88, 89],
      dealerExternalIds: [25, 88],
      wecomDeptIds: ['250', '888'],
    });
    expect(Object.keys(p1).sort()).toEqual([...MEMBER_KEYS].sort());
  });

  it('已合并/离职主档 status=0；来源行全停用 status=0；wecom 回落 identity', () => {
    const members = buildOrgProjectionMembers(SNAPSHOT());
    const p2 = members.find(m => m.personExtId === 2) as any;
    expect(p2.status).toBe(0);
    expect(p2.roles).toEqual(['admin']);
    expect(p2.title).toBe('管理员');
    // 无主档 staff 行按手机号唯一命中主档，归并到同一 member
    expect(p2.staffExtIds).toEqual([21]);
    expect(p2.wecomUserid).toBe('wx-merged');

    const p3 = members.find(m => m.personExtId === 3) as any;
    expect(p3.status).toBe(0); // base_person.status=0
    expect(p3.wecomUserid).toBe('u3'); // identity 回落
    expect(p3.phone).toBeNull();
    expect(p3.title).toBeNull();
    expect(p3.roles).toEqual([]);

    // 主档在职但所有来源行停用 → status=0
    const snap = SNAPSHOT();
    snap.persons.push({
      id: 4,
      name: '停用者',
      phone: '13600136000',
      status: 1,
      mergedIntoId: null,
      updateTime: '2026-12-30 10:00:00',
    });
    snap.experts.push({
      id: 35,
      personId: 4,
      name: '停用者',
      phone: '13600136000',
      storeId: 88,
      dealerId: 25,
      status: 0,
      isDeleted: 0,
      updateTime: '2026-12-30 10:00:00',
    });
    const p4 = buildOrgProjectionMembers(snap).find(
      m => m.personExtId === 4
    ) as any;
    expect(p4.status).toBe(0);
    expect(p4.title).toBe('美容师');
  });

  it('无主档来源行不丢人：按手机号归并成一个 personExtId=null 成员，无手机号单独成条', () => {
    const members = buildOrgProjectionMembers(SNAPSHOT());
    const orphans = members.filter(m => m.personExtId === null);
    expect(orphans).toHaveLength(2);

    const group = orphans.find(m => m.expertExtIds.includes(32)) as any;
    expect(group).toMatchObject({
      personExtId: null,
      name: '赵六',
      phone: '13700137000',
      wecomUserid: 'wx-orphan',
      title: '美容师',
      roles: ['expert'],
      status: 1,
      expertExtIds: [32, 33],
      staffExtIds: [9],
      storeExternalIds: [89],
      dealerExternalIds: [25],
      wecomDeptIds: [],
    });

    const single = orphans.find(m => m.expertExtIds.includes(34)) as any;
    expect(single).toMatchObject({
      personExtId: null,
      name: '孙八',
      phone: null,
      wecomUserid: null,
      title: '美容师',
      roles: ['expert'],
      status: 1,
      dealerExternalIds: [25],
      storeExternalIds: [],
    });
  });

  it('全部成员通过 OrgProjectionPayloadSchema', () => {
    const members = buildOrgProjectionMembers(SNAPSHOT());
    const res = OrgProjectionPayloadSchema.safeParse({
      revision: '2026-12-31 10:00:00#1',
      generatedAt: '2026-12-31T02:00:00.000Z',
      full: true,
      members,
    });
    expect(res.success).toBe(true);
  });
});

describe('增量水位与脏成员过滤', () => {
  it('collectOrgProjectionDirty：updateTime >= watermark 命中，旧行不命中', () => {
    const snap = SNAPSHOT();
    snap.experts[0].updateTime = '2026-12-31 10:00:00'; // 边界含
    const dirty = collectOrgProjectionDirty(snap, '2026-12-31 10:00:00');
    expect(dirty.expertIds.has(30)).toBe(true);
    expect(dirty.expertIds.has(31)).toBe(false);
    expect(dirty.personIds.has(1)).toBe(true);
    expect(dirty.orphanPhones.has('13800138000')).toBe(true);

    const members = buildOrgProjectionMembers(snap);
    expect(memberMatchesDirty(members.find(m => m.personExtId === 1) as any, dirty)).toBe(true);
    expect(memberMatchesDirty(members.find(m => m.personExtId === 2) as any, dirty)).toBe(false);
    expect(memberMatchesDirty(members.find(m => m.personExtId === 3) as any, dirty)).toBe(false);
  });

  it('dealer / dept_map / guide_store 变更命中对应成员', () => {
    const snap = SNAPSHOT();
    const members = buildOrgProjectionMembers(snap);
    const dirtyDealer = collectOrgProjectionDirty(
      {
        ...snap,
        dealers: snap.dealers.map(d =>
          d.id === 88 ? { ...d, updateTime: '2026-12-31 10:00:00' } : d
        ),
        experts: snap.experts.map(e => ({ ...e, updateTime: '2026-12-20 00:00:00' })),
        baseUsers: snap.baseUsers.map(e => ({ ...e, updateTime: '2026-12-20 00:00:00' })),
        guides: snap.guides.map(e => ({ ...e, updateTime: '2026-12-20 00:00:00' })),
        staffs: snap.staffs.map(e => ({ ...e, updateTime: '2026-12-20 00:00:00' })),
        persons: snap.persons.map(e => ({ ...e, updateTime: '2026-12-20 00:00:00' })),
        identities: snap.identities.map(e => ({ ...e, updateTime: '2026-12-20 00:00:00' })),
        deptMaps: snap.deptMaps.map(e => ({ ...e, updateTime: '2026-12-20 00:00:00' })),
      },
      '2026-12-31 00:00:00'
    );
    expect(dirtyDealer.dealerIds.has(88)).toBe(true);
    expect(
      memberMatchesDirty(members.find(m => m.personExtId === 1) as any, dirtyDealer)
    ).toBe(true);
    expect(
      memberMatchesDirty(members.find(m => m.personExtId === 2) as any, dirtyDealer)
    ).toBe(false);

    const dirtyDept = collectOrgProjectionDirty(
      {
        ...snap,
        deptMaps: snap.deptMaps.map(d =>
          d.dealerId === 25 ? { ...d, updateTime: '2026-12-31 10:00:00' } : d
        ),
      },
      '2026-12-31 00:00:00'
    );
    expect(dirtyDept.dealerIds.has(25)).toBe(true);

    const dirtyGuideStore = collectOrgProjectionDirty(
      {
        ...snap,
        guideStores: [
          { id: 1, guideId: 40, storeId: 88, updateTime: '2026-12-31 10:00:00' },
        ],
      },
      '2026-12-31 00:00:00'
    );
    expect(dirtyGuideStore.guideIds.has(40)).toBe(true);
    expect(
      memberMatchesDirty(members.find(m => m.personExtId === 1) as any, dirtyGuideStore)
    ).toBe(true);
  });
});

describe('版本与 eventId 确定性', () => {
  it('nextProjectionRevision：同秒 seq 递增，跨秒重置为 #1', () => {
    const t1 = new Date(2026, 11, 31, 10, 0, 0);
    const t2 = new Date(2026, 11, 31, 10, 0, 1);
    const r1 = nextProjectionRevision(null, t1);
    expect(r1).toBe('2026-12-31 10:00:00#1');
    expect(nextProjectionRevision(r1, t1)).toBe('2026-12-31 10:00:00#2');
    expect(nextProjectionRevision('2026-12-31 10:00:00#9', t2)).toBe(
      '2026-12-31 10:00:01#1'
    );
  });

  it('orgProjectionEventId 确定性拼接', () => {
    expect(orgProjectionEventId('2026-12-31 10:00:00#1', 0)).toBe(
      'org-proj:2026-12-31 10:00:00#1:0'
    );
    expect(orgProjectionEventId('2026-12-31 10:00:00#1', 0)).toBe(
      orgProjectionEventId('2026-12-31 10:00:00#1', 0)
    );
    expect(
      orgProjectionEventId('2026-12-31 10:00:00#1', 1)
    ).not.toBe(orgProjectionEventId('2026-12-31 10:00:00#1', 0));
  });
});

function buildService(snapshot: any, state: any = null) {
  const confRows: any[] = state
    ? [{ id: 1, cKey: ORG_PROJECTION_STATE_KEY, cValue: JSON.stringify(state) }]
    : [];
  const emits: any[] = [];
  const svc: any = new OrgProjectionService();
  const repo = (getRows: () => any[]) => ({
    find: jest.fn(async () => getRows()),
  });
  svc.personEntity = repo(() => snapshot.persons);
  svc.identityEntity = repo(() => snapshot.identities);
  svc.staffEntity = repo(() => snapshot.staffs);
  svc.adminEntity = repo(() => snapshot.baseUsers);
  svc.expertEntity = repo(() => snapshot.experts);
  svc.guideEntity = repo(() => snapshot.guides);
  svc.guideStoreEntity = repo(() => snapshot.guideStores);
  svc.dealerEntity = repo(() => snapshot.dealers);
  svc.deptMapEntity = repo(() => snapshot.deptMaps);
  svc.userIdentityEntity = repo(() => snapshot.userIdentities || []);
  svc.confEntity = {
    findOneBy: jest.fn(async (where: any) =>
      confRows.find(r => r.cKey === where.cKey) || null
    ),
    update: jest.fn(async (criteria: any, patch: any) => {
      const row = confRows.find(r => r.id === criteria.id);
      if (row) Object.assign(row, patch);
    }),
    save: jest.fn(async (row: any) => {
      const saved = { id: confRows.length + 1, ...row };
      confRows.push(saved);
      return saved;
    }),
  };
  svc.mallOutboxService = {
    emitGroup: jest.fn(async (params: any) => {
      emits.push(params);
    }),
  };
  svc.logger = {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };
  return { svc, emits, confRows };
}

describe('OrgProjectionService 生成与水位', () => {
  it('首次无水位发 full=true 全量，状态落 base_sys_conf；无变更时只推进水位不生成事件', async () => {
    const snap = SNAPSHOT();
    const { svc, emits, confRows } = buildService(snap);
    const first = await svc.runOnce({ trigger: 'test' });
    expect(first).toMatchObject({
      skipped: false,
      full: true,
      memberCount: buildOrgProjectionMembers(snap).length,
      eventCount: 1,
    });
    expect(emits).toHaveLength(1);
    expect(emits[0].type).toBe(OUTBOX_EVENT_TYPES.ORG_PROJECTION);
    expect(emits[0].relatedType).toBe('org_projection');
    expect(emits[0].dedupeKey).toBe(`org-proj:${first.revision}:0`);
    expect(Object.keys(emits[0].payload).sort()).toEqual(
      ['revision', 'generatedAt', 'full', 'members'].sort()
    );
    expect(emits[0].payload.full).toBe(true);
    expect(emits[0].payload.members.every((m: any) => Object.keys(m).sort().join() === [...MEMBER_KEYS].sort().join())).toBe(true);
    expect(confRows).toHaveLength(1);
    const saved = JSON.parse(confRows[0].cValue);
    expect(saved.revision).toBe(first.revision);
    expect(saved.lastMode).toBe('full');
    expect(saved.watermark).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);

    // 同水位、无新变更 → 不再发事件，水位推进
    const before = emits.length;
    const second = await svc.runOnce({ trigger: 'test' });
    expect(second.full).toBe(false);
    expect(second.eventCount).toBe(0);
    expect(emits).toHaveLength(before);
    const saved2 = JSON.parse(confRows[0].cValue);
    expect(saved2.lastMode).toBe('incremental');
    expect(saved2.lastMemberCount).toBe(0);
  });

  it('增量仅推送水位后变更成员；版本单调递增；重复调用幂等不重复发', async () => {
    const snap = SNAPSHOT();
    snap.experts[0].updateTime = '2026-12-31 09:00:00';
    const { svc, emits, confRows } = buildService(snap, {
      watermark: '2026-12-30 23:00:00',
      revision: '2026-12-30 23:00:00#3',
      lastRunAt: '2026-12-30T15:00:00.000Z',
      lastMode: 'incremental',
      lastMemberCount: 1,
      lastEventIds: [],
    });
    const res = await svc.runOnce({ trigger: 'test' });
    expect(res.full).toBe(false);
    expect(res.memberCount).toBe(1);
    expect(res.eventCount).toBe(1);
    expect(res.revision > '2026-12-30 23:00:00#3').toBe(true);
    expect(emits).toHaveLength(1);
    expect(emits[0].payload.full).toBe(false);
    expect(emits[0].payload.members).toHaveLength(1);
    expect(emits[0].payload.members[0].personExtId).toBe(1);
    expect(emits[0].dedupeKey).toBe(`org-proj:${res.revision}:0`);

    // 把水位推进到所有行之后、无新变更 → 不生成事件
    for (const row of snap.experts) row.updateTime = '2026-12-20 00:00:00';
    const state = JSON.parse(confRows[0].cValue);
    state.watermark = '2026-12-31 09:30:00';
    confRows[0].cValue = JSON.stringify(state);
    const res2 = await svc.runOnce({ trigger: 'test' });
    expect(res2.eventCount).toBe(0);
    expect(emits).toHaveLength(1);
  });

  it('成员超过 200 时分片为多个事件，同 revision，eventId=org-proj:<revision>:<chunk>', async () => {
    const snap = SNAPSHOT();
    snap.persons = [];
    snap.identities = [];
    snap.baseUsers = [];
    snap.experts = [];
    snap.guides = [];
    snap.staffs = [];
    for (let i = 1; i <= ORG_PROJECTION_CHUNK_SIZE + 5; i++) {
      snap.persons.push({
        id: i,
        name: `员工${i}`,
        phone: `138${String(i).padStart(8, '0')}`,
        status: 1,
        mergedIntoId: null,
        updateTime: '2026-12-30 10:00:00',
      });
    }
    const { svc, emits } = buildService(snap);
    const res = await svc.runOnce({ trigger: 'test' });
    expect(res.full).toBe(true);
    expect(res.memberCount).toBe(ORG_PROJECTION_CHUNK_SIZE + 5);
    expect(res.eventCount).toBe(2);
    expect(emits).toHaveLength(2);
    expect(emits[0].dedupeKey).toBe(`org-proj:${res.revision}:0`);
    expect(emits[1].dedupeKey).toBe(`org-proj:${res.revision}:1`);
    expect(emits[0].payload.revision).toBe(emits[1].payload.revision);
    expect(emits[0].payload.members).toHaveLength(ORG_PROJECTION_CHUNK_SIZE);
    expect(emits[1].payload.members).toHaveLength(5);
  });

  it('triggerFull 强制全量；triggerAfterOrgSync 异常不外抛', async () => {
    const snap = SNAPSHOT();
    const { svc, emits } = buildService(snap, {
      watermark: '2026-12-30 23:00:00',
      revision: '2026-12-30 23:00:00#1',
      lastRunAt: null,
      lastMode: 'full',
      lastMemberCount: 5,
      lastEventIds: [],
    });
    const res = await svc.triggerFull();
    expect(res.full).toBe(true);
    expect(res.memberCount).toBe(buildOrgProjectionMembers(snap).length);
    expect(emits[0].payload.full).toBe(true);

    snap.experts[0].updateTime = '9999-01-01 00:00:00';
    svc.mallOutboxService.emitGroup = jest.fn(async () => {
      throw new Error('boom');
    });
    await expect(svc.triggerAfterOrgSync()).resolves.toBeNull();
    expect(svc.logger.warn).toHaveBeenCalled();
  });
});

describe('MallOutboxService.emitGroup 集团级凭据选择', () => {
  it('优先 remark 含美丽俱乐部且 brandIds 含 * 的凭据，取对应品牌 mallBaseUrl；重复 dedupeKey 幂等', async () => {
    const svc: any = new MallOutboxService();
    const rows: any[] = [];
    svc.credentialEntity = {
      find: jest.fn(async () => [
        { id: 1, appId: 'brand2-app', remark: '美丽俱乐部', brandIds: ['2'], status: 1 },
        { id: 2, appId: 'mall-app', remark: '美丽俱乐部(集团)', brandIds: ['*'], status: 1 },
        { id: 3, appId: 'other-app', remark: '其它系统', brandIds: ['*'], status: 1 },
      ]),
    };
    svc.brandConfEntity = {
      find: jest.fn(async () => [
        { id: 1, brandId: 1, mallBaseUrl: 'https://mall1.example.com' },
        { id: 2, brandId: 2, mallBaseUrl: 'https://mall2.example.com/' },
      ]),
    };
    svc.outboxEntity = {
      insert: jest.fn(async (row: any) => {
        if (rows.some(r => r.eventId === row.eventId)) {
          const err: any = new Error('Duplicate entry');
          err.code = 'ER_DUP_ENTRY';
          throw err;
        }
        rows.push({ id: rows.length + 1, createTime: '2026-12-31 10:00:00', ...row });
      }),
    };
    svc.logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };

    const payload = {
      revision: '2026-12-31 10:00:00#1',
      generatedAt: '2026-12-31T02:00:00.000Z',
      full: true,
      members: EXAMPLE_ORG_PROJECTION_PAYLOAD.members,
    };
    await svc.emitGroup({
      type: OUTBOX_EVENT_TYPES.ORG_PROJECTION,
      payload,
      dedupeKey: 'org-proj:2026-12-31 10:00:00#1:0',
      relatedType: 'org_projection',
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      eventId: 'org-proj:2026-12-31 10:00:00#1:0',
      type: 'org.projection',
      targetAppId: 'mall-app',
      target: 'https://mall1.example.com/api/open/itemcode/events',
      status: 0,
      relatedType: 'org_projection',
    });
    // 契约键无漂移告警
    expect(svc.logger.warn).not.toHaveBeenCalled();

    // 同 dedupeKey 重复 emit 幂等吞掉（仍 1 行）
    await svc.emitGroup({
      type: OUTBOX_EVENT_TYPES.ORG_PROJECTION,
      payload,
      dedupeKey: 'org-proj:2026-12-31 10:00:00#1:0',
      relatedType: 'org_projection',
    });
    expect(rows).toHaveLength(1);
  });
});


describe('统一身份 P2：组织投影从 base_user_identity 派生', () => {
  it('legacy（无身份行）与空数组身份行输出完全一致', () => {
    const legacy = SNAPSHOT();
    const withEmpty = { ...SNAPSHOT(), userIdentities: [] };
    expect(buildOrgProjectionMembers(withEmpty as any)).toEqual(
      buildOrgProjectionMembers(legacy as any)
    );
  });

  it('双门店/多经销商身份：store/dealer/wecomDeptIds/roles 并集去重', () => {
    const snap: any = SNAPSHOT();
    snap.deptMaps.push(
      { id: 3, dealerId: 89, wecomDeptId: 889, updateTime: '2026-12-30 10:00:00' }
    );
    snap.dealers.push({
      id: 90,
      name: '华南',
      parentId: 1,
      isStore: 0,
      status: 1,
      isDeleted: 0,
      updateTime: '2026-12-30 10:00:00',
    });
    // 人员 1 名下账号 10 追加两个启用门店身份 + 一个启用经销商身份 + 一个停用身份
    snap.userIdentities = [
      { id: 1, userId: 10, identityType: 'STORE', dealerId: 89, status: 1, sort: 1, updateTime: '2026-12-30 10:00:00' },
      { id: 2, userId: 10, identityType: 'HQ', dealerId: 0, status: 1, sort: 2, updateTime: '2026-12-30 10:00:00' },
      { id: 3, userId: 10, identityType: 'GUIDE', dealerId: 25, status: 1, sort: 3, updateTime: '2026-12-30 10:00:00' },
      { id: 4, userId: 10, identityType: 'STORE', dealerId: 90, status: 0, sort: 4, updateTime: '2026-12-30 10:00:00' },
      { id: 5, userId: 999, identityType: 'EXPERT', dealerId: 90, status: 1, sort: 1, updateTime: '2026-12-30 10:00:00' },
    ];
    const p1 = buildOrgProjectionMembers(snap).find(
      m => m.personExtId === 1
    ) as any;
    // 原有专家门店 88/89 + 身份门店 89 去重；停用身份 90 忽略
    expect(p1.storeExternalIds).toEqual([88, 89]);
    expect(p1.dealerExternalIds).toEqual([25, 88, 89]);
    expect(p1.wecomDeptIds).toEqual(['250', '888', '889']);
    expect(p1.roles).toEqual(['admin', 'expert', 'guide']);
    // title 保持现有优先级（美容师 > 美导 > 管理员 > 员工）
    expect(p1.title).toBe('美容师');
  });

  it('仅身份行存在（无 expert/guide 来源行）也能派生 roles/归属；title 保持管理员', () => {
    const snap: any = SNAPSHOT();
    snap.deptMaps.push(
      { id: 3, dealerId: 89, wecomDeptId: 889, updateTime: '2026-12-30 10:00:00' }
    );
    snap.persons.push({
      id: 7,
      name: '双店店长',
      phone: '13500135000',
      status: 1,
      mergedIntoId: null,
      updateTime: '2026-12-30 10:00:00',
    });
    snap.baseUsers.push({
      id: 17,
      personId: 7,
      name: '双店店长',
      phone: '13500135000',
      dealerId: 25,
      status: 1,
      isDeleted: 0,
      updateTime: '2026-12-30 10:00:00',
    });
    snap.userIdentities = [
      { id: 11, userId: 17, identityType: 'STORE', dealerId: 88, status: 1, sort: 1, updateTime: '2026-12-30 10:00:00' },
      { id: 12, userId: 17, identityType: 'STORE', dealerId: 89, status: 1, sort: 2, updateTime: '2026-12-30 10:00:00' },
      { id: 13, userId: 17, identityType: 'EXPERT', dealerId: 88, status: 1, sort: 3, updateTime: '2026-12-30 10:00:00' },
    ];
    const m = buildOrgProjectionMembers(snap).find(
      x => x.personExtId === 7
    ) as any;
    expect(m.roles).toEqual(['admin', 'expert']);
    expect(m.storeExternalIds).toEqual([88, 89]);
    expect(m.dealerExternalIds).toEqual([25, 88, 89]);
    expect(m.wecomDeptIds).toEqual(['250', '888', '889']);
    expect(m.title).toBe('管理员');
  });

  it('身份行变更（新增/停用/dealerId 变化）进入脏标记并可命中成员', () => {
    const snap: any = SNAPSHOT();
    snap.userIdentities = [
      { id: 1, userId: 10, identityType: 'STORE', dealerId: 88, status: 1, sort: 1, updateTime: '2026-12-31 10:00:00' },
      { id: 2, userId: 10, identityType: 'STORE', dealerId: 89, status: 1, sort: 2, updateTime: '2026-12-20 00:00:00' },
      { id: 3, userId: 11, identityType: 'STORE', dealerId: 25, status: 1, sort: 1, updateTime: '2026-12-20 00:00:00' },
    ];
    const dirty = collectOrgProjectionDirty(snap, '2026-12-31 00:00:00');
    expect(dirty.baseUserIds.has(10)).toBe(true);
    expect(dirty.personIds.has(1)).toBe(true);
    expect(dirty.dealerIds.has(88)).toBe(true);
    expect(dirty.orphanSourceKeys.has('admin:10')).toBe(true);
    expect(dirty.baseUserIds.has(11)).toBe(false);

    const members = buildOrgProjectionMembers(snap);
    expect(
      memberMatchesDirty(members.find(m => m.personExtId === 1) as any, dirty)
    ).toBe(true);
    expect(
      memberMatchesDirty(members.find(m => m.personExtId === 2) as any, dirty)
    ).toBe(false);
  });

  it('OrgProjectionService.loadSnapshot 读取 base_user_identity 并用于投影输出', async () => {
    const snap: any = SNAPSHOT();
    snap.deptMaps.push(
      { id: 3, dealerId: 89, wecomDeptId: 889, updateTime: '2026-12-30 10:00:00' }
    );
    snap.userIdentities = [
      { id: 1, userId: 10, identityType: 'STORE', dealerId: 89, status: 1, sort: 1, updateTime: '2026-12-30 10:00:00' },
    ];
    const { svc, emits } = buildService(snap);
    const res = await svc.runOnce({ trigger: 'test' });
    expect(res.full).toBe(true);
    expect(emits).toHaveLength(1);
    const p1 = emits[0].payload.members.find(
      (m: any) => m.personExtId === 1
    );
    expect(p1.storeExternalIds).toEqual([88, 89]);
    expect(p1.wecomDeptIds).toEqual(['250', '888', '889']);
  });
});
