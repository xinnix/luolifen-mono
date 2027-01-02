import { Init, Inject, Provide } from '@midwayjs/core';
import {
  BaseService,
  CoolCommException,
  CoolTransaction,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, QueryRunner, Repository } from 'typeorm';
import { UserInfoEntity } from '../entity/info';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { UserWxEntity } from '../entity/wx';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { UserGuideEntity } from '../entity/guide';
import { UserGuideStoreEntity } from '../entity/guideStore';
import { UserExpertEntity } from '../entity/expert';
import { UserGuidePerformanceRecordEntity } from '../entity/guidePerformanceRecord';
import { BrandBrandEntity } from '../../brand/entity/brand';
import { StaffProvisionService } from '../../staff/service/provision';
import { StaffScopeService } from '../../staff/service/scope';
import {
  PersonIdentityService,
  UserIdentityInput,
  normalizeIdentityPhone,
} from '../../base/service/person_identity';

/*
 * 描述
 */
@Provide()
export class UserGuideService extends BaseService {
  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @InjectEntityModel(UserWxEntity)
  userWxEntity: Repository<UserWxEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(UserGuideEntity)
  userGuideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(UserGuidePerformanceRecordEntity)
  userGuidePerformanceRecordEntity: Repository<UserGuidePerformanceRecordEntity>;

  @InjectEntityModel(BrandBrandEntity)
  brandBrandEntity: Repository<BrandBrandEntity>;

  @InjectEntityModel(UserGuideStoreEntity)
  userGuideStoreEntity: Repository<UserGuideStoreEntity>;

  @Inject()
  ctx;

  @Inject()
  staffProvisionService: StaffProvisionService;

  @Inject()
  staffScopeService: StaffScopeService;

  @Inject()
  personIdentityService: PersonIdentityService;

  async add(param: any) {
    if (Array.isArray(param)) {
      // 数组批量已收口到导入接口（行级校验 + 失败清单），避免无校验直插撞唯一索引
      throw new CoolCommException('批量导入请使用 Excel 导入功能');
    }
    // 先拿到{name,phone}
    const { name, phone, dealerId: inputDealerId } = param;
    const operatorId = this.ctx.admin.userId;
    const operator = await this.baseSysUserEntity.findOne({
      where: {
        id: operatorId,
      },
    });

    const isExpert = await this.userExpertEntity.findOne({
      where: {
        phone,
      },
    });
    if (isExpert) {
      throw new CoolCommException(
        '该号码已经绑定为美容师，用户只能具备一种身份'
      );
    }
    const isExist = await this.userGuideEntity.findOne({
      where: {
        phone,
      },
    });
    if (isExist) {
      throw new CoolCommException('该手机号已被绑定为美导');
    }

    // 确定 dealerId：优先使用前端传入的，再回退到操作人的
    let dealerId: number;
    if (inputDealerId) {
      dealerId = inputDealerId;
    } else if (operator?.dealerId) {
      dealerId = operator.dealerId;
    } else {
      throw new CoolCommException('缺少经销商信息');
    }

    const dealer = await this.dealerDealerEntity.findOne({
      where: {
        id: dealerId,
      },
    });

    if (!dealer) {
      throw new CoolCommException('经销商不存在');
    }

    const guide = await this.userGuideEntity.save({
      name,
      phone,
      dealerName: dealer.name,
      dealerId: dealer.id,
      createType: '人工录入',
      createBy: operator.name,
      status: 1,
      guideCode: this.generateGuideCode(),
    });

    this.coolEventManager.emit('guide.add', guide);
    // 同步预建员工端可关联账号(失败静默,登录时会兜底)
    await this.staffProvisionService.tryProvision(phone);
    return guide;
  }

  async update(param: any): Promise<void> {
    console.log(param);
    // 在变更状态时要同步更新用户的角色

    const user = await this.userInfoEntity.findOne({
      where: {
        identityId: param.id,
      },
    });
    if (user && param.status !== undefined) {
      user.identity = param.status === 1 ? 'guide' : 'user';
      await this.userInfoEntity.save(user);
    }

    return super.update(param);
  }

  async delete(ids: any): Promise<void> {
    // 删除时要同步删除用户的角色
    await this.userInfoEntity.update(
      {
        identityId: In(ids),
      },
      {
        identity: 'user',
        identityId: null,
      }
    );
    return super.delete(ids);
  }

  /**
   * 列表分页（覆写补贴小程序用户关联状态，口径同 expert.page）：
   * - boundUserId/boundUserNickName：identity='guide' 且 identityId 指向本美导的
   *   user_info 记录（与登录挂钩 bindIdentity、记业绩的生效链路一致）；
   * - phoneRegistered：手机号已注册 user_info 但身份未挂到本美导
   *   （导入不发事件/先绑手机后导入等断链形态的信号，供管理端黄标提示）；
   * 按本页手机号一次批量查询，不做 join，避免 user_info 手机号重复导致分页行膨胀。
   */
  async page(query: any, option?: any, connectionName?: any) {
    const result = await super.page(query, option, connectionName);
    const list = result?.list || [];
    if (list.length > 0) {
      const phones = [
        ...new Set(
          list
            .map((item: any) => String(item?.phone ?? '').trim())
            .filter(Boolean)
        ),
      ];
      const users =
        phones.length > 0
          ? await this.userInfoEntity.find({
              where: { phone: In(phones) },
              select: ['id', 'phone', 'nickName', 'identity', 'identityId'],
            })
          : [];
      const byPhone = new Map<string, any[]>();
      for (const u of users) {
        const p = String(u.phone ?? '').trim();
        if (!byPhone.has(p)) {
          byPhone.set(p, []);
        }
        byPhone.get(p)!.push(u);
      }
      for (const item of list) {
        const regs = byPhone.get(String(item?.phone ?? '').trim()) || [];
        // 已关联：美导身份挂在本美导上（identity 条件同时防 expert/guide id 撞号误判）
        const boundUser = regs.find(
          (u: any) =>
            u.identity === 'guide' && Number(u.identityId) === Number(item.id)
        );
        item.boundUserId = boundUser ? Number(boundUser.id) : null;
        item.boundUserNickName = boundUser?.nickName || null;
        // 手机号已注册但身份未挂到本美导
        item.phoneRegistered = !boundUser && regs.length > 0;
      }
      // 关联管理员账号展示(自动供给/人工指认/回填 SQL 的结果,口径同 expert.page)
      const adminIds = list
        .map((item: any) => Number(item.adminUserId))
        .filter(Boolean);
      if (adminIds.length > 0) {
        const admins = await this.baseSysUserEntity.find({
          where: { id: In(adminIds) },
          select: ['id', 'username', 'name', 'phone'],
        });
        const adminMap = new Map(admins.map(a => [a.id, a] as [number, any]));
        for (const item of list) {
          const a = adminMap.get(Number(item.adminUserId));
          item.adminUsername = a?.username || null;
          item.adminName = a?.name || null;
        }
      }
    }
    return result;
  }

  /**
   * 严格正整数 ID 校验：非法值（undefined/null/空串/非数字/NaN）直接抛业务错误，
   * 避免把 NaN 带进 TypeORM 查询条件（如 `WHERE id = NaN`）。
   */
  private requirePositiveId(value: any, label: string): number {
    const n = Number(value);
    if (!Number.isInteger(n) || n <= 0) {
      throw new CoolCommException(`${label}不正确`);
    }
    return n;
  }

  /**
   * 后台人工指认关联管理员账号(优先于自动供给与回填 SQL)
   * 校验管理员手机号与美导档案一致,防错绑;变更后清范围解析缓存即时生效
   */
  async bindAdminUser(id: number, adminUserId: number) {
    const guideId = this.requirePositiveId(id, '美导ID');
    const targetAdminId = this.requirePositiveId(adminUserId, '管理员账号ID');
    const guide = await this.userGuideEntity.findOneBy({ id: guideId });
    if (!guide) {
      throw new CoolCommException('美导不存在');
    }
    const admin = await this.baseSysUserEntity.findOneBy({
      id: targetAdminId,
      isDeleted: 0,
    });
    if (!admin) {
      throw new CoolCommException('管理员账号不存在');
    }
    if ((admin.phone || '') !== (guide.phone || '')) {
      throw new CoolCommException('该账号手机号与美导档案不一致，不能指认');
    }
    await this.userGuideEntity.update(guideId, { adminUserId: targetAdminId });
    // 60s TTL 短缓存,全清代价可接受,保证指认即时生效
    this.staffScopeService.clearCache();
  }

  /**
   * 解除关联(adminUserId 置 0,与回填 SQL「空值或 0 可回填」口径一致)
   */
  async unbindAdminUser(id: number) {
    const guideId = this.requirePositiveId(id, '美导ID');
    const guide = await this.userGuideEntity.findOneBy({ id: guideId });
    if (!guide) {
      throw new CoolCommException('美导不存在');
    }
    await this.userGuideEntity.update(guideId, { adminUserId: 0 });
    this.staffScopeService.clearCache();
  }

  /**
   * 指认弹窗数据:同手机号的启用管理员账号(脱敏,标记当前已关联)
   */
  async bindCandidates(id: number) {
    const guideId = this.requirePositiveId(id, '美导ID');
    const guide = await this.userGuideEntity.findOneBy({ id: guideId });
    if (!guide?.phone) {
      return [];
    }
    const list = await this.baseSysUserEntity.find({
      where: { phone: guide.phone, isDeleted: 0, status: 1 },
      order: { id: 'ASC' },
    });
    return list.map(a => ({
      id: a.id,
      username: a.username,
      name: a.name || a.nickName,
      dealerName: a.dealerName,
      bound: Number(guide.adminUserId) === a.id,
    }));
  }

  // ── 美导归属与下辖门店配置(2026-12-20) ──

  /**
   * 美导是否有效(未删除;isDeleted 存量可能为 NULL,按 0 或 NULL 均有效判定)
   */
  private isGuideNotDeleted(guide: UserGuideEntity): boolean {
    return Number(guide?.isDeleted) !== 1;
  }

  /**
   * 校验美导存在且未删
   */
  private async requireAliveGuide(
    guideId: number,
    manager?: any
  ): Promise<UserGuideEntity> {
    if (!Number.isInteger(guideId) || guideId <= 0) {
      throw new CoolCommException('美导ID不正确');
    }
    const guide = manager
      ? await manager.findOne(UserGuideEntity, { where: { id: guideId } })
      : await this.userGuideEntity.findOneBy({ id: guideId });
    if (!guide || !this.isGuideNotDeleted(guide)) {
      throw new CoolCommException('美导不存在');
    }
    return guide;
  }

  /**
   * 调整美导归属(总部或经销商，不能是门店)
   * - 校验美导存在未删、归属行存在未删且 isStore != 1；
   * - 更新 user_guide.dealerId/dealerName；
   * - 清员工范围解析缓存，归属变化即时生效。
   */
  async bindDealer(id: number, dealerId: number) {
    if (!Number.isInteger(dealerId) || dealerId <= 0) {
      throw new CoolCommException('请选择归属经销商');
    }
    await this.requireAliveGuide(id);
    const dealer = await this.dealerDealerEntity.findOneBy({ id: dealerId });
    if (!dealer || Number(dealer.isDeleted) === 1) {
      throw new CoolCommException('归属经销商不存在');
    }
    if (Number(dealer.isStore) === 1) {
      throw new CoolCommException('归属只能选择总部或经销商，不能是门店');
    }
    await this.userGuideEntity.update(id, {
      dealerId: dealer.id,
      dealerName: dealer.name,
    });
    // 60s TTL 短缓存，全清代价可接受，保证归属变更即时生效
    this.staffScopeService.clearCache();
    return await this.userGuideEntity.findOneBy({ id });
  }

  /**
   * 可作「归属」的选项：未删且启用的非门店行（总部 + 各经销商）
   * 总部行（level=0 或 id=1 或无上级）标 isHq 并排最前，其余按名称排序。
   */
  async dealerOptions() {
    const dealers = await this.dealerDealerEntity.find({
      where: { isDeleted: 0, status: 1 },
      select: ['id', 'name', 'level', 'parentId', 'isStore'],
    });
    const options = dealers
      .filter(d => Number(d.isStore) !== 1)
      .map(d => ({
        id: d.id,
        name: d.name,
        isHq: Number(d.level) === 0 || d.id === 1 || d.parentId == null,
      }));
    options.sort(
      (a, b) =>
        Number(b.isHq) - Number(a.isHq) ||
        String(a.name || '').localeCompare(String(b.name || ''), 'zh')
    );
    return options;
  }

  /**
   * 可选门店列表（isStore=1 未删启用；可按名称关键字模糊搜索、按上级经销商过滤）
   * 返回 { id: 门店id, name, dealerId: 上级经销商id, dealerName: 上级经销商名 }
   */
  async storeOptions(params: {
    keyword?: string;
    dealerId?: number;
    limit?: number;
  }) {
    const keyword = String(params?.keyword ?? '').trim();
    const dealerId = Number(params?.dealerId);
    let limit = Number(params?.limit);
    if (!Number.isInteger(limit) || limit <= 0) limit = 50;
    limit = Math.min(limit, 200);

    const qb = this.dealerDealerEntity
      .createQueryBuilder('s')
      .select(['s.id', 's.name', 's.parentId'])
      .where('s.isStore = 1')
      .andWhere('s.isDeleted = 0')
      .andWhere('s.status = 1');
    if (keyword) {
      qb.andWhere('s.name LIKE :kw', { kw: `%${keyword}%` });
    }
    if (Number.isInteger(dealerId) && dealerId > 0) {
      qb.andWhere('s.parentId = :dealerId', { dealerId });
    }
    qb.orderBy('s.name', 'ASC').take(limit);
    const stores = await qb.getMany();
    return this.attachParentDealer(stores);
  }

  /**
   * 门店行补齐上级经销商名（二次批量查询，避免 N+1）
   */
  private async attachParentDealer(
    stores: Array<{ id: number; name: string; parentId?: number }>
  ) {
    const parentIds = [
      ...new Set(
        stores
          .map(s => Number(s.parentId))
          .filter(id => Number.isInteger(id) && id > 0)
      ),
    ];
    const parents =
      parentIds.length > 0
        ? await this.dealerDealerEntity.find({
            where: { id: In(parentIds) },
            select: ['id', 'name'],
          })
        : [];
    const parentMap = new Map(
      parents.map(p => [p.id, p.name] as [number, string])
    );
    return stores.map(s => ({
      id: s.id,
      name: s.name,
      dealerId: s.parentId != null ? Number(s.parentId) : null,
      dealerName:
        s.parentId != null ? parentMap.get(Number(s.parentId)) ?? null : null,
    }));
  }

  /**
   * 某美导已绑定的下辖门店（仅返回仍存在、isStore=1 且未删的门店）
   */
  async guideStores(guideId: number) {
    if (!Number.isInteger(guideId) || guideId <= 0) {
      throw new CoolCommException('美导ID不正确');
    }
    const bindings = await this.userGuideStoreEntity.find({
      where: { guideId },
      select: ['storeId'],
    });
    const storeIds = [...new Set(bindings.map(b => b.storeId))];
    if (storeIds.length === 0) {
      return [];
    }
    const stores = await this.dealerDealerEntity.find({
      where: { id: In(storeIds), isStore: 1, isDeleted: 0 },
      select: ['id', 'name', 'parentId'],
    });
    stores.sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''), 'zh')
    );
    return this.attachParentDealer(stores);
  }

  /**
   * 整体替换某美导的下辖门店（事务内先删后插）
   * storeIds 去重转 int；校验每个 id 都是有效门店；空数组 = 清空绑定（允许）。
   * 返回保存后的绑定列表（同 guideStores 结构）。
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async saveStores(
    guideIdInput: any,
    storeIdsInput: any,
    operator?: { id?: number; name?: string },
    queryRunner?: QueryRunner
  ) {
    const guideId = Number(guideIdInput);
    if (!Number.isInteger(guideId) || guideId <= 0) {
      throw new CoolCommException('美导ID不正确');
    }
    if (!Array.isArray(storeIdsInput)) {
      throw new CoolCommException('门店列表格式不正确');
    }
    const storeIds: number[] = [];
    for (const raw of storeIdsInput) {
      const v = Number(raw);
      if (!Number.isInteger(v) || v <= 0) {
        throw new CoolCommException(`门店ID不正确：${raw}`);
      }
      if (!storeIds.includes(v)) {
        storeIds.push(v);
      }
    }
    // 无事务上下文时降级到普通仓库（单测直接调用场景）
    const manager = queryRunner?.manager ?? this.userGuideStoreEntity.manager;
    await this.requireAliveGuide(guideId, manager);

    if (storeIds.length > 0) {
      const stores = await manager.find(DealerDealerEntity, {
        where: { id: In(storeIds), isStore: 1, isDeleted: 0 },
        select: ['id'],
      });
      const validIds = new Set(stores.map((s: any) => Number(s.id)));
      const invalidIds = storeIds.filter(id => !validIds.has(id));
      if (invalidIds.length > 0) {
        throw new CoolCommException(
          `以下门店不存在或不是有效门店：${invalidIds.join('、')}`
        );
      }
    }

    await manager.delete(UserGuideStoreEntity, { guideId });
    if (storeIds.length > 0) {
      const createBy =
        operator?.name || (operator?.id != null ? String(operator.id) : '');
      const rows = storeIds.map(storeId =>
        manager.create(UserGuideStoreEntity, { guideId, storeId, createBy })
      );
      await manager.save(UserGuideStoreEntity, rows);
    }

    const savedStores =
      storeIds.length > 0
        ? await manager.find(DealerDealerEntity, {
            where: { id: In(storeIds), isStore: 1, isDeleted: 0 },
            select: ['id', 'name', 'parentId'],
          })
        : [];
    savedStores.sort((a: any, b: any) =>
      String(a.name || '').localeCompare(String(b.name || ''), 'zh')
    );
    const parentIds = [
      ...new Set(
        savedStores
          .map((s: any) => Number(s.parentId))
          .filter((id: number) => Number.isInteger(id) && id > 0)
      ),
    ];
    const parents =
      parentIds.length > 0
        ? await manager.find(DealerDealerEntity, {
            where: { id: In(parentIds) },
            select: ['id', 'name'],
          })
        : [];
    const parentMap = new Map(
      parents.map((p: any) => [p.id, p.name] as [number, string])
    );
    return savedStores.map((s: any) => ({
      id: s.id,
      name: s.name,
      dealerId: s.parentId != null ? Number(s.parentId) : null,
      dealerName:
        s.parentId != null ? parentMap.get(Number(s.parentId)) ?? null : null,
    }));
  }

  generateGuideCode() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  }

  /**
   * 批量导入美导（后台 Excel 导入，逐行校验，行级失败收集）
   * - 归属品牌：brandId 必传，整批美导统一归属该品牌（brandId/brandName 落到美导自身）；
   * - 行内校验：姓名/手机号必填、手机号格式、批内手机号/编号重复；
   * - 重复处理（按业务员编号匹配更新）：编号非空且库内存在同编号美导 →
   *   更新白名单字段（name/phone/dealerId/dealerName/brandId/brandName/status），
   *   保留 adminUserId/personId 等其余字段，计 updatedCount；编号未匹配且手机号已绑定同表
   *   其他美导、或编号为空且手机号已存在 → 拦截进 failList（无编号无法定位更新目标）；
   * - 归属：美导均归属总部，导入时统一指定 dealerId=1（不按行匹配经销商）；
   * - 库内校验（新增路径）：仅拦截手机号已绑定同表其他美导；与美容师不再互斥（同一手机号
   *   可兼任多身份，共用 base_person + 统一账号）；人员主档冲突（同号异名/多人员）拦截进
   *   failList 并带 mergedTo，不自动合并；
   * - 统一身份：通过 PersonIdentityService 解析/创建人员主档与统一账号，写 GUIDE 身份行
   *   （sourceTable=user_guide），并保留 staffProvisionService.tryProvision；
   * - dryRun：只做校验与人员/账号冲突预检返回 successList/failList，不写档案/账号/身份；
   * - 编号为空自动生成（guideCode 有唯一索引，多行空串会撞 ER_DUP_ENTRY 变 500）；
   * - 通过的行入库，失败的行连同原因返回 failList（含 personId/userId/identityId/mergedTo），
   *   由前端汇总导出失败清单 Excel。
   * rowNo 由前端按 Excel 行号传入（首行为表头），用于失败清单定位。
   */
  async importGuides(param: {
    list?: any[];
    brandId?: number;
    dryRun?: boolean;
  }) {
    const list = param?.list;
    if (!Array.isArray(list) || list.length === 0) {
      throw new CoolCommException('没有要导入的数据');
    }
    const dryRun = param?.dryRun === true;

    // ===== 归属品牌校验：整批美导必须归属同一品牌，品牌无效则整体拒绝 =====
    const brandId = Number(param?.brandId);
    if (!Number.isFinite(brandId) || brandId <= 0) {
      throw new CoolCommException('请选择导入美导归属的品牌');
    }
    const brand = await this.brandBrandEntity.findOneBy({
      id: brandId,
      isDeleted: 0,
    });
    if (!brand || brand.status !== 1) {
      throw new CoolCommException('所选品牌不存在或已禁用');
    }

    const seenPhones = new Map<string, number>();
    const seenCodes = new Map<string, number>();
    const failList: {
      row: number;
      name: string;
      phone: string;
      reason: string;
      personId?: number | null;
      userId?: number | null;
      identityId?: number | null;
      mergedTo?: number | null;
    }[] = [];
    const rows: { rowNo: number; data: any }[] = [];

    const fail = (
      rowNo: number,
      name: string,
      phone: string,
      reason: string,
      extra: {
        personId?: number | null;
        userId?: number | null;
        identityId?: number | null;
        mergedTo?: number | null;
      } = {}
    ) => {
      failList.push({
        row: rowNo,
        name,
        phone,
        reason,
        personId: extra.personId ?? null,
        userId: extra.userId ?? null,
        identityId: extra.identityId ?? null,
        mergedTo: extra.mergedTo ?? null,
      });
    };

    // ===== 行内校验 + 规范化 =====
    list.forEach((item: any, i: number) => {
      const rowNo = Number(item?.rowNo) || i + 2;
      const name = String(item?.name ?? '').trim();
      const rawPhone = String(item?.phone ?? '').trim();
      const phone = normalizeIdentityPhone(rawPhone) || rawPhone;
      const guideCode = String(item?.guideCode ?? '').trim();

      if (!name) {
        fail(rowNo, name, phone, '姓名不能为空');
        return;
      }
      if (!phone) {
        fail(rowNo, name, phone, '手机号不能为空');
        return;
      }
      if (!/^1[3-9]\d{9}$/.test(phone)) {
        fail(rowNo, name, phone, `手机号格式不正确（${phone}）`);
        return;
      }
      if (seenPhones.has(phone)) {
        fail(rowNo, name, phone, `手机号与第${seenPhones.get(phone)}行重复`);
        return;
      }
      if (guideCode && seenCodes.has(guideCode)) {
        fail(rowNo, name, phone, `编号与第${seenCodes.get(guideCode)}行重复`);
        return;
      }
      seenPhones.set(phone, rowNo);
      if (guideCode) {
        seenCodes.set(guideCode, rowNo);
      }

      rows.push({
        rowNo,
        data: {
          guideCode,
          name,
          phone,
          status: Number(item?.status) === 1 ? 1 : 0,
          createType: String(item?.createType ?? '').trim() || '导入',
          createBy: String(item?.createBy ?? '').trim() || '系统导入',
        },
      });
    });

    // ===== 统一挂总部（美导均归属总部，无需按行匹配经销商）并打上品牌归属 =====
    if (rows.length > 0) {
      const hq = await this.dealerDealerEntity.findOneBy({ id: 1 });
      if (!hq) {
        throw new CoolCommException('总部经销商不存在，无法导入');
      }
      for (const row of rows) {
        row.data.dealerId = hq.id;
        row.data.dealerName = hq.name;
        row.data.brandId = brand.id;
        row.data.brandName = brand.name;
      }
    }

    // ===== 库内批量查重 → 按 guideCode upsert / 冲突拦截（一次批量查询，避免逐行查库） =====
    // 去掉 guide↔expert 手机号互斥：同一手机号可同时是美导与美容师（一人一账号）。
    const upsertRows: {
      rowNo: number;
      data: any;
      existing: UserGuideEntity | null;
    }[] = [];
    if (rows.length > 0) {
      const phones = rows.map(r => r.data.phone);
      const codes = rows.map(r => r.data.guideCode).filter(Boolean);
      const [existGuides, existCodes] = await Promise.all([
        this.userGuideEntity.find({
          where: { phone: In(phones) },
        }),
        codes.length
          ? this.userGuideEntity.find({
              where: { guideCode: In(codes) },
            })
          : Promise.resolve([] as UserGuideEntity[]),
      ]);
      const phoneOwners = new Map<string, UserGuideEntity[]>();
      for (const g of existGuides) {
        const key = String(g.phone ?? '');
        if (!phoneOwners.has(key)) phoneOwners.set(key, []);
        phoneOwners.get(key).push(g);
      }
      const existByCode = new Map(
        existCodes.map(x => [x.guideCode, x] as [string, UserGuideEntity])
      );

      for (const row of rows) {
        const owners = phoneOwners.get(row.data.phone) || [];
        // 按业务员编号匹配到已有美导 → 更新白名单字段（保留 adminUserId/personId 等）
        const byCode = row.data.guideCode
          ? existByCode.get(row.data.guideCode)
          : null;
        if (byCode) {
          const other = owners.find(o => Number(o.id) !== Number(byCode.id));
          if (other) {
            fail(
              row.rowNo,
              row.data.name,
              row.data.phone,
              `该手机号已绑定其他美导（编号 ${
                other.guideCode || '-'
              }），不能重复绑定`
            );
            continue;
          }
          upsertRows.push({
            rowNo: row.rowNo,
            data: row.data,
            existing: byCode,
          });
        } else if (owners.length > 0) {
          fail(
            row.rowNo,
            row.data.name,
            row.data.phone,
            row.data.guideCode
              ? `编号 ${row.data.guideCode} 库内不存在，且手机号已被绑定为美导（编号与库内不一致，请核对）`
              : '该手机号已被绑定为美导，编号为空无法按编号更新，请补充编号'
          );
        } else {
          upsertRows.push({ rowNo: row.rowNo, data: row.data, existing: null });
        }
      }

      // ===== 落库：按 guideCode upsert + 统一人员/账号/GUIDE 身份 =====
      let roleId: number | null = null;
      try {
        if (!dryRun && this.staffProvisionService?.ensureRoles) {
          const roleMap = await this.staffProvisionService.ensureRoles();
          roleId = roleMap.get('self_guide') ?? null;
        } else if (this.personIdentityService?.findRoleId) {
          roleId = await this.personIdentityService.findRoleId({
            name: 'self_guide',
          });
        }
      } catch {
        roleId = null;
      }

      const successList: any[] = [];
      let createCount = 0;
      let updateCount = 0;
      const usedCodes = new Set<string>(seenCodes.keys());
      for (const row of upsertRows) {
        const { data, existing } = row;
        if (!data.guideCode && !existing) {
          // 编号为空自动生成（防多行空串撞 guideCode 唯一索引）
          data.guideCode = await this.generateUniqueGuideCode(usedCodes);
          usedCodes.add(data.guideCode);
        } else if (data.guideCode) {
          usedCodes.add(data.guideCode);
        }

        const identity: UserIdentityInput = {
          identityType: 'GUIDE',
          roleId,
          dealerId: Number(data.dealerId) || 1,
          brandId: Number(data.brandId) || 0,
          sourceTable: 'user_guide',
          sourceId: existing ? Number(existing.id) : 0,
          label: '美导',
        };

        // 预检人员/账号冲突（dryRun），冲突不写库直接进 failList
        const pre = await this.personIdentityService.ensurePersonAndAccount({
          phone: data.phone,
          name: data.name,
          identity,
          dealerName: data.dealerName,
          isImport: 1,
          dryRun: true,
        });
        if (pre.conflict) {
          fail(
            row.rowNo,
            data.name,
            data.phone,
            `人员/账号冲突（${pre.reason}），未自动合并`,
            { mergedTo: pre.mergedTo ?? null }
          );
          continue;
        }

        if (dryRun) {
          successList.push({
            row: row.rowNo,
            id: existing ? Number(existing.id) : null,
            action: existing ? 'update' : 'create',
            guideCode: data.guideCode,
            name: data.name,
            phone: data.phone,
            personId: pre.personId ?? null,
            userId: pre.userId ?? null,
            identityId: pre.identityId ?? null,
            mergedTo: null,
          });
          if (existing) updateCount++;
          else createCount++;
          continue;
        }

        let guideId: number;
        let existingPersonId: number | null = null;
        try {
          if (existing) {
            const patch: any = {
              name: data.name,
              phone: data.phone,
              dealerId: data.dealerId,
              dealerName: data.dealerName,
              brandId: data.brandId,
              brandName: data.brandName,
              status: data.status,
            };
            await this.userGuideEntity.update(existing.id, patch);
            guideId = Number(existing.id);
            existingPersonId = existing.personId ?? null;
            updateCount++;
          } else {
            const saved = await this.userGuideEntity.save(data);
            guideId = Number(saved.id);
            existingPersonId = saved.personId ?? null;
            createCount++;
          }
        } catch (e: any) {
          fail(row.rowNo, data.name, data.phone, e?.message || '美导保存失败');
          continue;
        }

        const link = await this.personIdentityService.ensurePersonAndAccount({
          phone: data.phone,
          name: data.name,
          identity: { ...identity, sourceId: guideId },
          dealerName: data.dealerName,
          isImport: 1,
        });
        if (link.conflict) {
          fail(
            row.rowNo,
            data.name,
            data.phone,
            `人员/账号冲突（${link.reason}），未自动合并`,
            { mergedTo: link.mergedTo ?? null }
          );
          continue;
        }
        if (
          link.personId &&
          (!existingPersonId || Number(existingPersonId) <= 0)
        ) {
          try {
            await this.userGuideEntity.update(guideId, {
              personId: link.personId,
            });
          } catch {
            // 回填 personId 失败不阻断导入结果
          }
        }
        // 同步预建员工端可关联账号(失败静默,登录时会兜底;禁用行由供给侧 status 过滤跳过)
        await this.staffProvisionService.tryProvision(data.phone);
        successList.push({
          row: row.rowNo,
          id: guideId,
          action: existing ? 'update' : 'create',
          guideCode: data.guideCode,
          name: data.name,
          phone: data.phone,
          personId: link.personId ?? null,
          userId: link.userId ?? null,
          identityId: link.identityId ?? null,
          mergedTo: null,
        });
      }

      return {
        successCount: createCount,
        updatedCount: updateCount,
        totalSuccess: successList.length,
        failCount: failList.length,
        failList,
        successList,
        dryRun,
      };
    }

    return {
      successCount: 0,
      updatedCount: 0,
      totalSuccess: 0,
      failCount: failList.length,
      failList,
      successList: [],
      dryRun,
    };
  }

  /**
   * 生成不与库内及本批次重复的美导编号
   */
  private async generateUniqueGuideCode(
    usedCodes: Set<string>
  ): Promise<string> {
    for (let i = 0; i < 5; i++) {
      const code = this.generateGuideCode();
      if (usedCodes.has(code)) {
        continue;
      }
      const exist = await this.userGuideEntity.findOneBy({ guideCode: code });
      if (!exist) {
        return code;
      }
    }
    // 随机 5 次仍冲突（概率极低）时，用时间戳片段兜底保证本批次唯一
    return (
      this.generateGuideCode() + Date.now().toString(36).toUpperCase()
    ).slice(0, 12);
  }

  async getPerformanceRank(params: any) {
    const { start, end, page = 1, pageSize = 10 } = params;
    const query = this.userGuidePerformanceRecordEntity
      .createQueryBuilder('record')
      .select('record.guideId', 'guideId')
      .addSelect('COUNT(record.guideId)', 'scanCount')
      .where('record.status = :status', { status: 1 });

    // 如果传了 start 和 end 才加时间条件
    if (start && end) {
      query.andWhere('record.createTime BETWEEN :start AND :end', {
        start,
        end,
      });
    }

    return await query
      .groupBy('record.guideId')
      .orderBy('scanCount', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getRawMany();
  }
}
