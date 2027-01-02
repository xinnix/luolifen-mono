import { Init, Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Repository } from 'typeorm';
import { UserInfoEntity } from '../entity/info';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { UserWxEntity } from '../entity/wx';
import { UserExpertEntity } from '../entity/expert';
import { UserExpertStoreHistoryEntity } from '../entity/expert_store_history';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { BaseSysUserService } from '../../base/service/sys/user';
import { BasePersonService } from '../../base/service/person';
import { UserGuideEntity } from '../entity/guide';
import { StaffProvisionService } from '../../staff/service/provision';
import { StaffScopeService } from '../../staff/service/scope';
import {
  PersonIdentityService,
  UserIdentityInput,
  normalizeIdentityPhone,
} from '../../base/service/person_identity';

/** 在职美容师禁止调整门店的统一提示 */
const STORE_IMMUTABLE_MSG =
  '在职美容师不能调整门店，请先办理离职，再入职时选择新门店';

/** 门店归属变更历史动作 */
type StoreHistoryAction = 'INIT' | 'OFFBOARD_MIGRATE' | 'REHIRE';
/**
 * 描述
 */
@Provide()
export class UserExpertService extends BaseService {
  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @InjectEntityModel(UserWxEntity)
  userWxEntity: Repository<UserWxEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(UserExpertStoreHistoryEntity)
  expertStoreHistoryEntity: Repository<UserExpertStoreHistoryEntity>;

  @InjectEntityModel(UserGuideEntity)
  userGuideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @Inject()
  ctx;

  @Inject()
  staffProvisionService: StaffProvisionService;

  @Inject()
  staffScopeService: StaffScopeService;

  @Inject()
  personIdentityService: PersonIdentityService;

  @Inject()
  basePersonService: BasePersonService;

  @Inject()
  baseSysUserService: BaseSysUserService;

  private toPositiveId(value: any): number | null {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : null;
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
   * 入参是否包含与现值不同的门店相关字段（dealerId/storeId/storeName/dealerName）
   */
  private hasStoreFieldDiff(expert: UserExpertEntity, param: any): boolean {
    if (!param || typeof param !== 'object' || Array.isArray(param)) {
      return false;
    }
    for (const key of ['dealerId', 'storeId']) {
      if (param[key] !== undefined) {
        const nextVal = this.toPositiveId(param[key]) || 0;
        const curVal = this.toPositiveId(expert[key]) || 0;
        if (nextVal !== curVal) {
          return true;
        }
      }
    }
    for (const key of ['storeName', 'dealerName']) {
      if (param[key] !== undefined) {
        if (String(param[key] ?? '') !== String(expert[key] ?? '')) {
          return true;
        }
      }
    }
    return false;
  }

  /**
   * 从入参/现值的 storeId、dealerId 中解析目标门店 id：
   * 优先取相对现值发生变化的 storeId，其次变化的 dealerId，最后回退现有值。
   */
  private pickTargetStoreId(
    expert: UserExpertEntity,
    param: any
  ): number | null {
    const ps = this.toPositiveId(param?.storeId);
    const pd = this.toPositiveId(param?.dealerId);
    const es = this.toPositiveId(expert.storeId);
    const ed = this.toPositiveId(expert.dealerId);
    if (ps && ps !== es) return ps;
    if (pd && pd !== ed) return pd;
    return ps || pd || es || ed || null;
  }

  /**
   * 校验目标门店：须存在，且为门店（isStore=1）或口径同 migrate 的 level>=2
   */
  private async findTargetStore(targetId: number): Promise<DealerDealerEntity> {
    const target = await this.dealerDealerEntity.findOne({
      where: { id: targetId },
    });
    if (!target) {
      throw new CoolCommException('目标门店不存在');
    }
    if (Number(target.isStore) !== 1 && Number(target.level) < 2) {
      throw new CoolCommException('目标必须是门店');
    }
    return target;
  }

  /**
   * 按目标门店统一推导美容师门店相关字段（口径同 migrate）
   */
  private async buildStoreFields(target: DealerDealerEntity) {
    const parent = target.parentId
      ? await this.dealerDealerEntity.findOne({
          where: { id: target.parentId },
        })
      : null;
    return {
      dealerId: target.id,
      storeId: Number(target.isStore) === 1 ? target.id : null,
      storeName: target.name + '-' + target.dealerCode,
      dealerName: parent
        ? parent.name + '-' + parent.dealerCode
        : target.name + '-' + target.dealerCode,
      area: [target.province, target.city, target.district]
        .filter(Boolean)
        .join('/'),
      address: target.address,
    };
  }

  /**
   * 解析当前操作人（员工端取绑定的管理员，管理端取自身，口径同 add 的 operatorId）
   */
  private async resolveOperator(): Promise<{
    operatorId: string | null;
    operatorName: string | null;
  }> {
    const staff = this.ctx?.staff;
    const admin = this.ctx?.admin;
    const id =
      this.toPositiveId(staff?.adminId) || this.toPositiveId(admin?.userId);
    if (!id) {
      return { operatorId: null, operatorName: null };
    }
    let name = staff?.adminName || admin?.name || admin?.username || null;
    if (!name) {
      try {
        const row = await this.baseSysUserEntity.findOne({
          where: { id },
          select: ['id', 'name', 'username'],
        });
        name = row?.name || row?.username || null;
      } catch (_) {
        // 操作人姓名查询失败不影响历史写入
      }
    }
    return { operatorId: String(id), operatorName: name };
  }

  /**
   * 写入门店归属变更历史；同店（dealerId 与 storeId 均未变）不写，写失败不阻断主流程
   */
  private async recordStoreHistory(
    expertId: number,
    action: StoreHistoryAction,
    from: { dealerId?: any; storeId?: any; storeName?: any } | null,
    to: { dealerId?: any; storeId?: any; storeName?: any }
  ): Promise<void> {
    const fromDealerId = this.toPositiveId(from?.dealerId);
    const fromStoreId = this.toPositiveId(from?.storeId);
    const toDealerId = this.toPositiveId(to?.dealerId);
    const toStoreId = this.toPositiveId(to?.storeId);
    if (
      action !== 'INIT' &&
      fromDealerId === toDealerId &&
      fromStoreId === toStoreId
    ) {
      return;
    }
    try {
      const operator = await this.resolveOperator();
      await this.expertStoreHistoryEntity.save({
        expertId: Number(expertId),
        fromDealerId,
        fromStoreId,
        fromStoreName: from?.storeName ?? null,
        toDealerId,
        toStoreId,
        toStoreName: to?.storeName ?? null,
        action,
        operatorId: operator.operatorId,
        operatorName: operator.operatorName,
        createdAt: new Date(),
      });
    } catch (err: any) {
      console.warn(
        `[美容师门店历史] 写入失败 expert=${expertId}: ${err?.message || err}`
      );
    }
  }

  /**
   * 美容师离职（status 1→0）统一停用链路：
   * - 行有 personId：走 BasePersonService.setPersonStatus(personId, 0)
   *   （停用 admin/staff、user_expert 并发送 staff.deactivated）；
   * - 否则对 adminUserId 关联的 admin/staff 停用并发送 staff.deactivated；
   * - 找不到关联时仅保留 user_expert.status 更新，不报错。
   */
  private async deactivateOnLeave(expert: UserExpertEntity): Promise<void> {
    const personId = this.toPositiveId(expert.personId);
    const adminUserId = this.toPositiveId(expert.adminUserId);
    try {
      if (personId) {
        await this.basePersonService.setPersonStatus(personId, 0);
        return;
      }
      if (adminUserId) {
        await this.baseSysUserService.deactivateByAdminId(adminUserId);
      }
    } catch (err: any) {
      console.warn(
        `[美容师离职] 停用链路执行失败 expert=${expert.id}: ${
          err?.message || err
        }`
      );
    }
  }

  /**
   * 查询美容师门店归属变更历史（按 createdAt 倒序）
   */
  async storeHistory(param: any) {
    const expertId = this.toPositiveId(param?.expertId);
    if (!expertId) {
      throw new CoolCommException('缺少美容师ID');
    }
    return this.expertStoreHistoryEntity.find({
      where: { expertId },
      order: { createdAt: 'DESC', id: 'DESC' },
    });
  }

  async add(param) {
    //判断是 param 是数据还是单条数据
    if (Array.isArray(param)) {
      // 数组批量已收口到导入接口（行级校验 + 失败清单），避免无校验直插撞唯一索引
      throw new CoolCommException('批量导入请使用 Excel 导入功能');
    }
    const {
      name,
      phone,
      dealerId: inputDealerId,
      storeId: inputStoreId,
    } = param;
    // 操作人：员工取绑定的管理员ID，管理员取自身ID；ctx.admin 仅在管理后台请求中存在
    const operatorId = this.ctx.staff?.adminId || this.ctx.admin?.userId;
    if (!operatorId) {
      throw new CoolCommException('缺少门店信息,请先绑定经销商管理员');
    }
    const operator = await this.baseSysUserEntity.findOne({
      where: {
        id: operatorId,
      },
    });

    // 确定 dealerId (关键修改)
    let dealerId: number;
    if (inputDealerId) {
      dealerId = inputDealerId; // 管理员传入的门店ID
    } else if (operator?.dealerId) {
      dealerId = operator.dealerId; // 经销商操作者的门店ID
    } else {
      throw new CoolCommException('缺少门店信息,请选择门店');
    }

    const isGuide = await this.userGuideEntity.findOne({
      where: {
        phone,
      },
    });
    if (isGuide) {
      throw new CoolCommException('该手机号已绑定美导，该用户只能拥有一种身份');
    }

    const isExist = await this.userExpertEntity.findOne({
      where: {
        phone,
      },
    });
    if (isExist) {
      throw new CoolCommException('该手机号已被绑定美容师，请联系管理员');
    }

    // 查询门店信息
    const dealer = await this.dealerDealerEntity.findOne({
      where: {
        id: dealerId,
      },
    });
    if (!dealer) {
      throw new CoolCommException('门店不存在');
    }

    const parentDealer = await this.dealerDealerEntity.findOne({
      where: {
        id: dealer?.parentId,
      },
    });
    const expert = await this.userExpertEntity.save({
      name,
      phone,
      dealerId: dealer.id,
      // 归属门店:表单显式指认优先(必须是门店 isStore=1);
      // 未指认时随新增门店写入;存量行由回填 SQL 兜底
      storeId: await this.resolveStoreId(inputStoreId, dealer),
      // 字段可能为空,拼接前过滤,避免写出 "undefined" 字面量
      area: [dealer.province, dealer.city, dealer.district]
        .filter(Boolean)
        .join('/'),
      address: dealer.address,
      salerCode: this.generateSalerCode(),
      // 上级门店与 dealerCode 都可能缺失,任一缺失就降级,避免 "undefined-undefined"
      dealerName:
        parentDealer?.name && parentDealer?.dealerCode
          ? `${parentDealer.name}-${parentDealer.dealerCode}`
          : parentDealer?.name || '',
      storeName: dealer.dealerCode
        ? `${dealer.name}-${dealer.dealerCode}`
        : dealer.name,
      createType: '人工录入',
      createBy: operator?.name || '管理员',
      status: 1,
    });
    this.coolEventManager.emit('expert.add', expert);
    // 记录初始门店归属
    await this.recordStoreHistory(expert.id, 'INIT', null, {
      dealerId: expert.dealerId,
      storeId: expert.storeId,
      storeName: expert.storeName,
    });
    // 同步预建员工端可关联账号(失败静默,登录时会兜底)
    await this.staffProvisionService.tryProvision(phone);
    return expert;
  }

  /**
   * 归属门店(storeId)解析:显式指认优先且必须是门店(isStore=1);
   * 未指认时,新增所属 dealer 本身是门店则随写,否则留空(归属未确认)
   */
  private async resolveStoreId(
    inputStoreId: number | undefined,
    dealer: DealerDealerEntity
  ): Promise<number | null> {
    if (inputStoreId) {
      const store = await this.dealerDealerEntity.findOneBy({
        id: inputStoreId,
      });
      if (!store || store.isStore !== 1) {
        throw new CoolCommException('归属门店必须是门店(isStore=1)');
      }
      return store.id;
    }
    return dealer.isStore === 1 ? dealer.id : null;
  }

  async page(query: any, option?: any, connectionName?: any) {
    const result = await super.page(query, option, connectionName);
    const list = result?.list || [];
    if (list.length > 0) {
      const ids = list.map((item: any) => Number(item.id)).filter(Boolean);
      if (ids.length > 0) {
        // 查所有 identity=expert 且指向这些美容师的微信用户账号，用于展示微信关联状态
        const bound = await this.userInfoEntity
          .createQueryBuilder('ui')
          .select('ui.identityId', 'identityId')
          .addSelect('ui.id', 'boundUserId')
          .addSelect('ui.nickName', 'nickName')
          .where('ui.identity = :identity', { identity: 'expert' })
          .andWhere('ui.identityId IN (:...ids)', { ids })
          .getRawMany();
        const map = new Map<number, any>();
        for (const row of bound) {
          const expertId = Number(row.identityId);
          if (!map.has(expertId)) map.set(expertId, row);
        }
        list.forEach((item: any) => {
          const b = map.get(Number(item.id));
          item.boundUserId = b ? Number(b.boundUserId) : null;
          item.boundUserNickName = b?.nickName || null;
        });
        // 关联管理员账号展示(自动供给/人工指认/回填 SQL 的结果)
        const adminIds = list
          .map((item: any) => Number(item.adminUserId))
          .filter(Boolean);
        if (adminIds.length > 0) {
          const admins = await this.baseSysUserEntity.find({
            where: { id: In(adminIds) },
            select: ['id', 'username', 'name', 'phone'],
          });
          const adminMap = new Map(admins.map(a => [a.id, a] as [number, any]));
          list.forEach((item: any) => {
            const a = adminMap.get(Number(item.adminUserId));
            item.adminUsername = a?.username || null;
            item.adminName = a?.name || null;
          });
        }
        // 归属门店名(按 storeId 反查 dealer;null 表示归属未确认,列上显示待指认)
        const storeIds = [
          ...new Set(
            list.map(item => Number(item.storeId)).filter(id => id > 0)
          ),
        ];
        if (storeIds.length > 0) {
          const stores = await this.dealerDealerEntity.find({
            where: { id: In(storeIds) },
            select: ['id', 'name', 'dealerCode'],
          });
          const storeMap = new Map(stores.map(s => [s.id, s] as [number, any]));
          list.forEach((item: any) => {
            const s = storeMap.get(Number(item.storeId));
            item.storeTitle = s
              ? s.dealerCode
                ? `${s.name}-${s.dealerCode}`
                : s.name
              : null;
          });
        }
      }
    }
    return result;
  }

  /**
   * 后台人工指认关联管理员账号(优先于自动供给与回填 SQL)
   * 校验管理员手机号与美容师档案一致,防错绑;变更后清范围解析缓存即时生效
   */
  async bindAdminUser(id: number, adminUserId: number) {
    const expertId = this.requirePositiveId(id, '美容师ID');
    const targetAdminId = this.requirePositiveId(adminUserId, '管理员账号ID');
    const expert = await this.userExpertEntity.findOneBy({ id: expertId });
    if (!expert) {
      throw new CoolCommException('美容师不存在');
    }
    const admin = await this.baseSysUserEntity.findOneBy({
      id: targetAdminId,
      isDeleted: 0,
    });
    if (!admin) {
      throw new CoolCommException('管理员账号不存在');
    }
    if ((admin.phone || '') !== (expert.phone || '')) {
      throw new CoolCommException('该账号手机号与美容师档案不一致，不能指认');
    }
    await this.userExpertEntity.update(expertId, {
      adminUserId: targetAdminId,
    });
    // 60s TTL 短缓存,全清代价可接受,保证指认即时生效
    this.staffScopeService.clearCache();
  }

  /**
   * 解除关联(adminUserId 置 0,与回填 SQL「空值或 0 可回填」口径一致)
   */
  async unbindAdminUser(id: number) {
    const expertId = this.requirePositiveId(id, '美容师ID');
    const expert = await this.userExpertEntity.findOneBy({ id: expertId });
    if (!expert) {
      throw new CoolCommException('美容师不存在');
    }
    await this.userExpertEntity.update(expertId, { adminUserId: 0 });
    this.staffScopeService.clearCache();
  }

  /**
   * 指认弹窗数据:同手机号的启用管理员账号(脱敏,标记当前已关联)
   */
  async bindCandidates(id: number) {
    const expertId = this.requirePositiveId(id, '美容师ID');
    const expert = await this.userExpertEntity.findOneBy({ id: expertId });
    if (!expert?.phone) {
      return [];
    }
    const list = await this.baseSysUserEntity.find({
      where: { phone: expert.phone, isDeleted: 0, status: 1 },
      order: { id: 'ASC' },
    });
    return list.map(a => ({
      id: a.id,
      username: a.username,
      name: a.name || a.nickName,
      dealerName: a.dealerName,
      bound: Number(expert.adminUserId) === a.id,
    }));
  }

  generateSalerCode() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  }

  /**
   * 批量导入美容师（后台 Excel 导入，逐行校验，行级失败收集）
   * - 行内校验：姓名/手机号必填、手机号格式、批内手机号/编号重复；
   * - 所属门店校验：须为"门店名称-门店编号"（编号本身含"-"，如 D-HuB-012，
   *   故不做 split 解析，用 CONCAT(name,'-',dealerCode) 整串精确反查，该组合库内唯一）；
   *   匹配到门店后据此回填 dealerId/dealerName/area/address（口径同 add/migrate）；
   * - 库内校验：按 salerCode 命中已有美容师则更新（白名单字段，保留 adminUserId/personId 等），
   *   未命中时仅拦截「手机号已绑定同表其他美容师」；与美导不再互斥（同一手机号可兼任多身份，
   *   共用 base_person + 统一账号）；人员主档冲突（同号异名/多人员）拦截进 failList 并带
   *   mergedTo，不自动合并；
   * - 统一身份：通过 PersonIdentityService 解析/创建人员主档与统一账号，写 EXPERT 身份行
   *   （sourceTable=user_expert），并保留 staffProvisionService.tryProvision；
   * - dryRun：只做校验与人员/账号冲突预检返回 successList/failList，不写档案/账号/身份；
   * - 编号为空自动生成（salerCode 有唯一索引，多行空串会撞 ER_DUP_ENTRY 变 500）；
   * - 通过的行入库，失败的行连同原因返回 failList（含 personId/userId/identityId/mergedTo），
   *   由前端汇总导出失败清单 Excel。
   * rowNo 由前端按 Excel 行号传入（首行为表头），用于失败清单定位。
   */
  async importExperts(param: { list?: any[]; dryRun?: boolean }) {
    const list = param?.list;
    if (!Array.isArray(list) || list.length === 0) {
      throw new CoolCommException('没有要导入的数据');
    }
    const dryRun = param?.dryRun === true;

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
      const salerCode = String(item?.salerCode ?? '').trim();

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
      if (salerCode && seenCodes.has(salerCode)) {
        fail(rowNo, name, phone, `编号与第${seenCodes.get(salerCode)}行重复`);
        return;
      }
      seenPhones.set(phone, rowNo);
      if (salerCode) {
        seenCodes.set(salerCode, rowNo);
      }

      rows.push({
        rowNo,
        data: {
          openid: String(item?.openid ?? '').trim(),
          salerCode,
          name,
          nickName: String(item?.nickName ?? '').trim(),
          phone,
          area: String(item?.area ?? '').trim(),
          address: String(item?.address ?? '').trim(),
          dealerName: String(item?.dealerName ?? '').trim(),
          storeName: String(item?.storeName ?? '').trim(),
          status: Number(item?.status) === 1 ? 1 : 0,
          applyTime: String(item?.applyTime ?? '').trim(),
          auditTime: String(item?.auditTime ?? '').trim(),
          // 数字兜底，防 NaN 进 SQL（如积分列为空时 parseInt 产生 NaN）
          points: Number.isFinite(Number(item?.points))
            ? Number(item?.points)
            : 0,
          money: Number.isFinite(Number(item?.money)) ? Number(item?.money) : 0,
          createType: String(item?.createType ?? '').trim() || '导入',
          createBy: String(item?.createBy ?? '').trim() || '系统导入',
        },
      });
    });

    // ===== 所属门店匹配：格式须为"门店名称-门店编号"，据此定位并回填经销商 =====
    if (rows.length > 0) {
      const storeNames = [
        ...new Set(rows.map(r => r.data.storeName).filter(Boolean)),
      ];
      const matched = storeNames.length
        ? await this.dealerDealerEntity
            .createQueryBuilder('d')
            .select('d.id', 'id')
            .addSelect('d.name', 'name')
            .addSelect('d.dealerCode', 'dealerCode')
            .addSelect('d.parentId', 'parentId')
            .addSelect('d.province', 'province')
            .addSelect('d.city', 'city')
            .addSelect('d.district', 'district')
            .addSelect('d.address', 'address')
            .addSelect('d.level', 'level')
            .addSelect('d.isStore', 'isStore')
            .where("CONCAT(d.name, '-', d.dealerCode) IN (:...storeNames)", {
              storeNames,
            })
            .getRawMany()
        : [];
      const dealerMap = new Map<string, any>();
      for (const d of matched) {
        dealerMap.set(d.name + '-' + d.dealerCode, d);
      }
      // 上级经销商批量查（dealerName 冗余字段口径同 add/migrate）
      const parentIds = [
        ...new Set(matched.map(d => Number(d.parentId)).filter(Boolean)),
      ];
      const parents = parentIds.length
        ? await this.dealerDealerEntity.find({
            where: { id: In(parentIds) },
            select: ['id', 'name', 'dealerCode'],
          })
        : [];
      const parentMap = new Map(
        parents.map(p => [Number(p.id), p] as [number, any])
      );

      const storeValidRows: { rowNo: number; data: any }[] = [];
      for (const row of rows) {
        const storeName = row.data.storeName;
        if (!storeName) {
          fail(row.rowNo, row.data.name, row.data.phone, '所属门店不能为空');
          continue;
        }
        if (!storeName.includes('-')) {
          fail(
            row.rowNo,
            row.data.name,
            row.data.phone,
            `所属门店格式不正确（${storeName}），须为"门店名称-门店编号"，如"美诺-D-HuB-012"`
          );
          continue;
        }
        const dealer = dealerMap.get(storeName);
        if (!dealer) {
          fail(
            row.rowNo,
            row.data.name,
            row.data.phone,
            `所属门店"${storeName}"未匹配到门店，请核对门店名称与编号`
          );
          continue;
        }
        // 美容师必须归属门店，口径同 migrate
        if (Number(dealer.isStore) !== 1 && Number(dealer.level) < 2) {
          fail(
            row.rowNo,
            row.data.name,
            row.data.phone,
            `所属门店"${storeName}"不是门店`
          );
          continue;
        }
        // 以门店信息为准回填（Excel 里手工填的经销商/地区/地址不作为依据）
        const parent = parentMap.get(Number(dealer.parentId));
        row.data.dealerId = dealer.id;
        // 归属门店随导入写入(仅 isStore=1;level 兜底放行的非门店行不写)
        row.data.storeId = Number(dealer.isStore) === 1 ? dealer.id : null;
        row.data.dealerName = parent
          ? parent.name + '-' + parent.dealerCode
          : dealer.name + '-' + dealer.dealerCode;
        row.data.area = [dealer.province, dealer.city, dealer.district]
          .filter(Boolean)
          .join('/');
        row.data.address = dealer.address || '';
        storeValidRows.push(row);
      }
      rows.length = 0;
      rows.push(...storeValidRows);
    }

    // ===== 库内批量查重 → 按 salerCode upsert / 冲突拦截（一次批量查询，避免逐行查库） =====
    // 去掉 expert↔guide 手机号互斥：同一手机号可同时是美容师与美导（一人一账号）。
    const validRows: {
      rowNo: number;
      data: any;
      existing: UserExpertEntity | null;
    }[] = [];
    if (rows.length > 0) {
      const phones = rows.map(r => r.data.phone);
      const codes = rows.map(r => r.data.salerCode).filter(Boolean);
      const [existExperts, existByCodes] = await Promise.all([
        this.userExpertEntity.find({
          where: { phone: In(phones) },
        }),
        codes.length
          ? this.userExpertEntity.find({
              where: { salerCode: In(codes) },
            })
          : Promise.resolve([] as UserExpertEntity[]),
      ]);
      const phoneOwners = new Map<string, UserExpertEntity[]>();
      for (const e of existExperts) {
        const key = String(e.phone ?? '');
        if (!phoneOwners.has(key)) phoneOwners.set(key, []);
        phoneOwners.get(key).push(e);
      }
      const existByCode = new Map(
        existByCodes.map(e => [e.salerCode, e] as [string, UserExpertEntity])
      );

      for (const row of rows) {
        const byCode = row.data.salerCode
          ? existByCode.get(row.data.salerCode)
          : null;
        const owners = phoneOwners.get(row.data.phone) || [];
        if (byCode) {
          // 按编号命中 → 更新白名单字段；手机号不能占用同表另一条美容师
          const other = owners.find(o => Number(o.id) !== Number(byCode.id));
          if (other) {
            fail(
              row.rowNo,
              row.data.name,
              row.data.phone,
              `该手机号已绑定其他美容师（编号 ${other.salerCode || '-'}），不能重复绑定`
            );
            continue;
          }
          validRows.push({ rowNo: row.rowNo, data: row.data, existing: byCode });
        } else {
          if (owners.length > 0) {
            fail(
              row.rowNo,
              row.data.name,
              row.data.phone,
              row.data.salerCode
                ? `该手机号已绑定其他美容师（编号 ${
                    owners[0].salerCode || '-'
                  }），不能重复绑定`
                : '手机号已存在（美容师），不能通过导入调整归属门店'
            );
            continue;
          }
          validRows.push({ rowNo: row.rowNo, data: row.data, existing: null });
        }
      }

      // ===== 落库：按 salerCode upsert + 统一人员/账号/EXPERT 身份 =====
      let roleId: number | null = null;
      try {
        if (!dryRun && this.staffProvisionService?.ensureRoles) {
          const roleMap = await this.staffProvisionService.ensureRoles();
          roleId = roleMap.get('self_expert') ?? null;
        } else if (this.personIdentityService?.findRoleId) {
          roleId = await this.personIdentityService.findRoleId({
            name: 'self_expert',
          });
        }
      } catch {
        roleId = null;
      }

      const successList: any[] = [];
      let createCount = 0;
      let updateCount = 0;
      const usedCodes = new Set<string>(seenCodes.keys());
      for (const row of validRows) {
        const { data, existing } = row;
        if (!data.salerCode && !existing) {
          // 编号为空自动生成（防多行空串撞 salerCode 唯一索引）
          data.salerCode = await this.generateUniqueSalerCode(usedCodes);
          usedCodes.add(data.salerCode);
        } else if (data.salerCode) {
          usedCodes.add(data.salerCode);
        }

        const identity: UserIdentityInput = {
          identityType: 'EXPERT',
          roleId,
          dealerId: Number(data.dealerId) || 0,
          brandId: 0,
          sourceTable: 'user_expert',
          sourceId: existing ? Number(existing.id) : 0,
          label: '美容师',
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
            salerCode: data.salerCode,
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

        let expertId: number;
        let existingPersonId: number | null = null;
        try {
          if (existing) {
            // 在职美容师门店不可变（离职→再入职才能改店）；离职态/本次转为离职允许改店并记历史
            if (
              Number(existing.status) === 1 &&
              Number(data.status) === 1 &&
              this.hasStoreFieldDiff(existing, data)
            ) {
              fail(row.rowNo, data.name, data.phone, STORE_IMMUTABLE_MSG);
              continue;
            }
            // 按编号命中 → 仅更新白名单字段，保留 adminUserId/personId 等
            const patch: any = {
              name: data.name,
              phone: data.phone,
              dealerId: data.dealerId,
              dealerName: data.dealerName,
              storeId: data.storeId,
              storeName: data.storeName,
              area: data.area,
              address: data.address,
              status: data.status,
            };
            await this.userExpertEntity.update(existing.id, patch);
            expertId = Number(existing.id);
            existingPersonId = existing.personId ?? null;
            if (this.hasStoreFieldDiff(existing, data)) {
              await this.recordStoreHistory(expertId, 'OFFBOARD_MIGRATE', existing, {
                dealerId: data.dealerId,
                storeId: data.storeId,
                storeName: data.storeName,
              });
            }
            updateCount++;
          } else {
            const saved = await this.userExpertEntity.save(data);
            expertId = Number(saved.id);
            existingPersonId = saved.personId ?? null;
            // 记录初始门店归属
            await this.recordStoreHistory(saved.id, 'INIT', null, {
              dealerId: saved.dealerId,
              storeId: saved.storeId,
              storeName: saved.storeName,
            });
            createCount++;
          }
        } catch (e: any) {
          fail(
            row.rowNo,
            data.name,
            data.phone,
            e?.message || '美容师保存失败'
          );
          continue;
        }

        const link = await this.personIdentityService.ensurePersonAndAccount({
          phone: data.phone,
          name: data.name,
          identity: { ...identity, sourceId: expertId },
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
            await this.userExpertEntity.update(expertId, {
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
          id: expertId,
          action: existing ? 'update' : 'create',
          salerCode: data.salerCode,
          name: data.name,
          phone: data.phone,
          personId: link.personId ?? null,
          userId: link.userId ?? null,
          identityId: link.identityId ?? null,
          mergedTo: null,
        });
      }

      return {
        successCount: successList.length,
        createCount,
        updateCount,
        failCount: failList.length,
        failList,
        successList,
        dryRun,
      };
    }

    return {
      successCount: 0,
      createCount: 0,
      updateCount: 0,
      failCount: failList.length,
      failList,
      successList: [],
      dryRun,
    };
  }

  /**
   * 生成不与库内及本批次重复的美容师编号
   */
  private async generateUniqueSalerCode(
    usedCodes: Set<string>
  ): Promise<string> {
    for (let i = 0; i < 5; i++) {
      const code = this.generateSalerCode();
      if (usedCodes.has(code)) {
        continue;
      }
      const exist = await this.userExpertEntity.findOneBy({ salerCode: code });
      if (!exist) {
        return code;
      }
    }
    // 随机 5 次仍冲突（概率极低）时，用时间戳片段兜底保证本批次唯一
    return (
      this.generateSalerCode() + Date.now().toString(36).toUpperCase()
    ).slice(0, 12);
  }

  async update(param: any): Promise<void> {
    const single = param && typeof param === 'object' && !Array.isArray(param);
    // id 存在时必须是正整数：非法值（如 "abc"/NaN）直接报业务错误，禁止把 NaN 带进查询
    let expertId: number | null = null;
    if (
      single &&
      param.id !== undefined &&
      param.id !== null &&
      param.id !== ''
    ) {
      expertId = this.requirePositiveId(param.id, '美容师ID');
    }
    const expert = expertId
      ? await this.userExpertEntity.findOneBy({ id: expertId })
      : null;
    if (expertId) {
      param.id = expertId;
    }

    let historyPlan: {
      action: 'REHIRE' | 'OFFBOARD_MIGRATE';
      from: { dealerId: any; storeId: any; storeName: any };
      to: { dealerId: any; storeId: any; storeName: any };
    } | null = null;
    let shouldDeactivate = false;

    if (expert) {
      const currentStatus = Number(expert.status);
      const nextStatus =
        param.status !== undefined ? Number(param.status) : currentStatus;
      const storeDiff = this.hasStoreFieldDiff(expert, param);

      if (currentStatus === 1) {
        // 在职：任何门店字段变更都拒绝（即使同一请求顺带把 status 改成 0）
        if (storeDiff) {
          throw new CoolCommException(STORE_IMMUTABLE_MSG);
        }
        // 在职 → 离职/停用：主更新后走统一停用链路
        if (nextStatus === 0) {
          shouldDeactivate = true;
        }
      } else if (nextStatus === 1) {
        // 再入职（0→1）：校验门店并统一重算门店字段
        const targetId = this.pickTargetStoreId(expert, param);
        if (!targetId) {
          throw new CoolCommException('再入职必须选择归属门店');
        }
        const target = await this.findTargetStore(targetId);
        const fields = await this.buildStoreFields(target);
        Object.assign(param, fields);
        historyPlan = {
          action: 'REHIRE',
          from: {
            dealerId: expert.dealerId ?? null,
            storeId: expert.storeId ?? null,
            storeName: expert.storeName ?? null,
          },
          to: {
            dealerId: fields.dealerId,
            storeId: fields.storeId,
            storeName: fields.storeName,
          },
        };
      } else if (storeDiff) {
        // 离职/停用态下调整门店：统一重算门店字段并记 OFFBOARD_MIGRATE
        const targetId = this.pickTargetStoreId(expert, param);
        if (!targetId) {
          throw new CoolCommException('目标门店不存在');
        }
        const target = await this.findTargetStore(targetId);
        const fields = await this.buildStoreFields(target);
        Object.assign(param, fields);
        historyPlan = {
          action: 'OFFBOARD_MIGRATE',
          from: {
            dealerId: expert.dealerId ?? null,
            storeId: expert.storeId ?? null,
            storeName: expert.storeName ?? null,
          },
          to: {
            dealerId: fields.dealerId,
            storeId: fields.storeId,
            storeName: fields.storeName,
          },
        };
      }
    }

    // 在变更状态时要同步更新用户的角色
    const user = await this.userInfoEntity.findOne({
      where: {
        identityId: param.id,
      },
    });
    if (user && param.status !== undefined) {
      user.identity = param.status === 1 ? 'expert' : 'user';
      await this.userInfoEntity.save(user);
    }

    const result = await super.update(param);

    if (expert && historyPlan) {
      await this.recordStoreHistory(
        expert.id,
        historyPlan.action,
        historyPlan.from,
        historyPlan.to
      );
    }
    if (expert && shouldDeactivate) {
      await this.deactivateOnLeave(expert);
    }
    return result;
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
   * 迁移美容师到目标门店
   * @param param { id 美容师ID, toDealerId 目标门店ID }
   */
  async migrate(param: any) {
    const { id, toDealerId } = param || {};
    if (
      id === undefined ||
      id === null ||
      id === '' ||
      toDealerId === undefined ||
      toDealerId === null ||
      toDealerId === ''
    ) {
      throw new CoolCommException('缺少必要参数');
    }
    const expertId = this.requirePositiveId(id, '美容师ID');
    const targetDealerId = this.requirePositiveId(toDealerId, '目标门店ID');
    const expert = await this.userExpertEntity.findOne({
      where: {
        id: expertId,
      },
    });
    if (!expert) {
      throw new CoolCommException('美容师不存在');
    }
    // 在职美容师禁止调整门店（唯一变更路径：离职 → 再入职）
    if (Number(expert.status) === 1) {
      throw new CoolCommException(STORE_IMMUTABLE_MSG);
    }
    if (Number(expert.dealerId) === targetDealerId) {
      throw new CoolCommException('目标门店与原门店相同，无需迁移');
    }
    const target = await this.findTargetStore(targetDealerId);
    const fields = await this.buildStoreFields(target);
    await this.userExpertEntity.update(expert.id, fields);
    await this.recordStoreHistory(
      expert.id,
      'OFFBOARD_MIGRATE',
      {
        dealerId: expert.dealerId ?? null,
        storeId: expert.storeId ?? null,
        storeName: expert.storeName ?? null,
      },
      {
        dealerId: fields.dealerId,
        storeId: fields.storeId,
        storeName: fields.storeName,
      }
    );
    return this.userExpertEntity.findOne({
      where: {
        id: expert.id,
      },
    });
  }

  /**
   * 描述
   */
  async register(
    userId: number,
    appId: string,
    registerCode: string,
    realName: string
  ) {
    //找到这个邀请码的经销商
    const dealer = await this.dealerDealerEntity.findOne({
      where: {
        registerCode: registerCode.toUpperCase(),
      },
    });
    if (!dealer) {
      throw new CoolCommException('邀请码不存在');
    }
    const user = await this.userInfoEntity.findOne({
      where: {
        id: userId,
      },
    });
    if (!user) {
      throw new CoolCommException('用户不存在');
    }
    user.realName = realName;
    await this.userInfoEntity.save(user);

    const userWx = await this.userWxEntity.findOne({
      where: {
        unionid: user.unionid,
        appId: appId,
      },
    });
    if (!userWx) {
      throw new CoolCommException('用户不存在');
    }
    userWx.identity = 1;
    userWx.dealerId = dealer.id;
    userWx.dealerName = dealer.name;
    await this.userWxEntity.save(userWx);

    return userWx;
  }
}
