import { Inject, Config, Provide } from '@midwayjs/core';
import {
  BaseService,
  CoolCommException,
  CoolTransaction,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import {
  Repository,
  DataSource,
  EntityManager,
  QueryRunner,
  In,
} from 'typeorm';
import axios from 'axios';
import { DealerDealerEntity } from '../entity/dealer';
import { BrandBrandEntity } from '../../brand/entity/brand';
import { BaseSysUserService } from '../../base/service/sys/user';
import { BaseSysRoleService } from '../../base/service/sys/role';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { UserGuideEntity } from '../../user/entity/guide';
import { UserExpertEntity } from '../../user/entity/expert';
import { UserExpertService } from '../../user/service/expert';
import { UserGuideService } from '../../user/service/guide';
import {
  PersonIdentityService,
  UserIdentityInput,
  buildIdentityLabel,
  normalizeIdentityPhone,
} from '../../base/service/person_identity';

/** 导入行管理账号 / 身份绑定结果（随成功/失败行返回，供前端与人工核对） */
export interface DealerAdminIdentityResult {
  personId: number | null;
  userId: number | null;
  identityId: number | null;
  mergedTo: number | null;
}

/** 带 mergedTo 的业务冲突错误（import 逐行捕获后落入 failList） */
function conflictError(message: string, mergedTo?: number | null): Error {
  const err: any = new Error(message);
  err.mergedTo = mergedTo ?? null;
  return err;
}

/**
 * 取品牌 ids 首个数字品牌 id（brandIds 可能为数组或逗号字符串）
 */
function firstBrandIdOf(brandIds: any): number {
  const list = Array.isArray(brandIds)
    ? brandIds.map(String)
    : String(brandIds ?? '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
  for (const v of list) {
    const n = parseInt(v, 10);
    if (Number.isFinite(n) && n > 0) {
      return n;
    }
  }
  return 0;
}

/** 经销商最大层级：0 总部 / 1 地区 / 2 门店 */
const MAX_DEALER_LEVEL = 2;

/** 判断是否为数据库唯一键冲突（MySQL ER_DUP_ENTRY / errno 1062） */
function isDuplicateEntryError(error: any): boolean {
  return (
    error?.errno === 1062 ||
    error?.code === 'ER_DUP_ENTRY' ||
    /Duplicate entry/i.test(error?.message || '')
  );
}

/**
 * 经销商
 */
@Provide()
export class DealerDealerService extends BaseService {
  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(BrandBrandEntity)
  brandBrandEntity: Repository<BrandBrandEntity>;

  @InjectEntityModel(UserGuideEntity)
  userGuideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;

  @Inject()
  baseSysUserService: BaseSysUserService;

  @Inject()
  baseSysRoleService: BaseSysRoleService;

  @Inject()
  userExpertService: UserExpertService;

  @Inject()
  userGuideService: UserGuideService;

  @Inject()
  personIdentityService: PersonIdentityService;

  @Config('module.dealer.amap')
  amapConfig: { webKey?: string };

  /**
   * 重写 list：在框架返回结果后附加 childrenCount（子节点数）
   * 框架的 list() 丢弃 extend 中的 addSelect，故走完原逻辑再批量补一次
   */
  async list(query?: any, option?: any, connectionName?: string) {
    const result = await super.list(query, option, connectionName);
    if (!result || result.length === 0) return result;

    const ids = result.map((item: any) => item.id).filter(Boolean);
    if (ids.length === 0) return result;

    const countQuery = this.dealerDealerEntity
      .createQueryBuilder('child')
      .select('child.parentId', 'parentId')
      .addSelect('COUNT(*)', 'total')
      .addSelect('SUM(CASE WHEN child.status = 1 THEN 1 ELSE 0 END)', 'active')
      .where('child.parentId IN (:...ids)', { ids })
      .andWhere('child.isDeleted = 0');
    // 子节点计数也考虑品牌筛选（与主查询一致）
    const countBrandId = Number(query?.brandId);
    if (Number.isFinite(countBrandId) && countBrandId > 0) {
      countQuery.andWhere(`FIND_IN_SET(${countBrandId}, child.brandIds)`);
    }
    if (query?.status !== undefined && query.status !== '') {
      countQuery.andWhere('child.status = :status', { status: query.status });
    }
    const counts = await countQuery.groupBy('child.parentId').getRawMany();

    const activeMap = new Map(
      counts.map((c: any) => [Number(c.parentId), Number(c.active)])
    );
    const totalMap = new Map(
      counts.map((c: any) => [Number(c.parentId), Number(c.total)])
    );
    result.forEach((item: any) => {
      item.childrenActive = activeMap.get(item.id) || 0;
      item.childrenTotal = totalMap.get(item.id) || 0;
    });
    return result;
  }

  /**
   * 根据 brandIds 解析品牌代码前缀（如 "G"）
   * 取第一个品牌的 codePrefix 用作管理账号用户名前缀；解析不到时返回 ''，
   * 调用方可据此回退为纯电话用户名。
   * brandIds 可能为逗号分隔字符串或数组。
   */
  private async resolveBrandCode(brandIds: any): Promise<string> {
    let ids: string[] = [];
    if (Array.isArray(brandIds)) {
      ids = brandIds.map(String);
    } else if (brandIds) {
      ids = String(brandIds)
        .split(',')
        .map(id => id.trim())
        .filter(Boolean);
    }
    const firstId = ids[0];
    if (!firstId) return '';
    const brand = await this.brandBrandEntity.findOne({
      where: { id: Number(firstId), isDeleted: 0 },
    });
    return brand?.codePrefix || '';
  }

  /**
   * 解析经销商/门店管理账号的最终用户名
   * 导入指定的管理员用户名（adminUsername）优先——多个经销商/门店共用
   * 同一手机号时，靠该列显式区分各管理账号；未指定时走手机号/品牌前缀规则
   */
  private async resolveDealerUsername(data: any): Promise<string> {
    const adminUsername = String(data.adminUsername || '').trim();
    if (adminUsername) {
      // 直通指定用户名同样必须查占用（此前零检查，是重名账号的直接入口）。
      // 刻意用列默认排序规则（ai_ci，不区分大小写）比对，连「大小写变体」一并拦截——
      // 2026-09-29 生产事故即操作员照抄既有账号改小写前缀（S18192756855 / s18192756855 视觉同名）。
      // 生成器路径的经销商大写/门店小写前缀对属刻意设计，不经此口，不受影响
      const exists = await this.baseSysUserEntity
        .createQueryBuilder('user')
        .where('user.username = :username', { username: adminUsername })
        .andWhere('user.isDeleted = 0')
        .getOne();
      if (exists) {
        throw new CoolCommException(
          `管理账号 "${adminUsername}" 已存在，请更换用户名或留空由系统生成`
        );
      }
      return adminUsername;
    }
    return this.buildDealerUsername(
      data.brandIds,
      data.phone,
      data.lowerPrefix
    );
  }

  /**
   * 生成经销商/门店管理账号的用户名
   * 优先使用纯手机号；仅当手机号已被占用（存在未删除的同名账号）时，
   * 才追加品牌代码前缀区分——经销商用大写前缀、门店用小写前缀（lowerPrefix）。
   * 无品牌代码且手机号被占用时仍返回手机号，
   * 由创建方（baseSysUserService.add）抛「账号已经存在」提示。
   */
  private async buildDealerUsername(
    brandIds: any,
    phone: string,
    lowerPrefix?: boolean
  ): Promise<string> {
    // 手机号未被占用 → 直接作为用户名
    // 用户名区分大小写：列排序规则 utf8mb4_0900_ai_ci 不区分，需显式二进制比较
    const exists = await this.baseSysUserEntity
      .createQueryBuilder('user')
      .where('user.username COLLATE utf8mb4_bin = :username', {
        username: phone,
      })
      .andWhere('user.isDeleted = 0')
      .getOne();
    if (!exists) return phone;

    // 手机号已占用 → 加品牌代码前缀（经销商大写 / 门店小写）
    const code = await this.resolveBrandCode(brandIds);
    if (!code) return phone;
    return lowerPrefix
      ? `${code.toLowerCase()}${phone}`
      : `${code}${phone}`;
  }

  /**
   * 归一化坐标为 [纬度, 经度]（纬度在前，与窜货/业绩距离判断代码一致）
   * - 传入合法坐标：兼容数组或逗号字符串（含空白/多余分隔），原样保持顺序，返回两个数字字符串
   *   （Excel 门店导入的「经纬度」列本身即「先纬度后经度」，无需换序）
   * - 传入缺失/无效坐标（含 "0,0" 这类无数据哨兵）：用「省/市/区 + 详细地址」高德地理编码反查，
   *   高德返回 "经度,纬度"，需交换为 [纬度, 经度]
   * - 仍失败或未配置 Web服务 key：返回 null（不抛错，避免整行导入失败；消费方会跳过无坐标门店）
   */
  private async normalizeCoordinates(
    coordinates: any,
    province?: string,
    city?: string,
    district?: string,
    address?: string
  ): Promise<string[] | null> {
    const parsed = this.parseCoordinates(coordinates);
    if (parsed) return parsed;

    // 用地址反查
    const fullAddress = [province, city, district, address]
      .map(s => (s ? String(s).trim() : ''))
      .filter(Boolean)
      .join('');
    if (!fullAddress) return null;

    const webKey = this.amapConfig?.webKey;
    if (!webKey) return null;

    try {
      const res = await axios.get('https://restapi.amap.com/v3/geocode/geo', {
        params: {
          key: webKey,
          address: fullAddress,
          city: city || '',
        },
        timeout: 5000,
      });
      const data = res.data;
      // 高德返回 location 格式为 "经度,纬度"
      if (
        data &&
        data.status === '1' &&
        data.geocodes &&
        data.geocodes.length > 0
      ) {
        const location: string = data.geocodes[0].location;
        const [lng, lat] = String(location)
          .split(',')
          .map(s => Number(s.trim()));
        if (this.isValidCoord(lng) && this.isValidCoord(lat)) {
          return [String(lat), String(lng)];
        }
      }
    } catch (error) {
      this.baseCtx?.logger.error('门店坐标地址反查失败:', error);
    }
    return null;
  }

  /**
   * 高德逆地理编码：坐标反推结构化地址
   * @param lat 纬度（库内 coordinates 第一位）
   * @param lng 经度（库内 coordinates 第二位）
   * @returns 高德 formattedAddress；未配置 key / 请求失败 / 无结果均返回 null
   * 注意：高德接口 location 参数为「经度,纬度」顺序，与库内存储相反
   */
  private async reverseGeocode(
    lat: number,
    lng: number
  ): Promise<string | null> {
    const webKey = this.amapConfig?.webKey;
    if (!webKey) return null;
    try {
      const res = await axios.get('https://restapi.amap.com/v3/geocode/regeo', {
        params: { key: webKey, location: `${lng},${lat}` },
        timeout: 5000,
      });
      const data = res.data;
      // 高德 v3 REST 返回下划线 formatted_address（JS SDK 才是驼峰），两者兼容
      const formatted =
        data &&
        data.status === '1' &&
        data.regeocode &&
        (data.regeocode.formatted_address || data.regeocode.formattedAddress);
      if (formatted) {
        const addr = String(formatted).trim();
        return addr || null;
      }
    } catch (error) {
      this.baseCtx?.logger.error('逆地理编码失败:', error);
    }
    return null;
  }

  /**
   * 解析传入坐标字符串/数组为合法的 [纬度, 经度] 数组；无效返回 null
   * "0,0" 视为无数据，返回 null 以触发地址反查
   */
  private parseCoordinates(coordinates: any): string[] | null {
    if (coordinates === null || coordinates === undefined) return null;
    let parts: string[] = [];
    if (Array.isArray(coordinates)) {
      parts = coordinates.map(c => String(c));
    } else if (typeof coordinates === 'string') {
      parts = coordinates.trim().split(/[,，]/);
    } else {
      return null;
    }
    const nums = parts.map(s => Number(s.trim())).filter(n => !isNaN(n));
    if (nums.length < 2) return null;
    const lat = nums[0];
    const lng = nums[1];
    // "0,0" 或非法范围视为无效
    if (!this.isValidCoord(lat) || !this.isValidCoord(lng)) return null;
    if (lat === 0 && lng === 0) return null;
    return [String(lat), String(lng)];
  }

  private isValidCoord(n: number): boolean {
    return isFinite(n) && Math.abs(n) <= 180;
  }

  /**
   * 重写新增逻辑
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async add(param: any, queryRunner?: QueryRunner): Promise<Object> {
    // 1. 根据 parentId 自动计算 level
    let level = 0;
    if (param.parentId) {
      const parent = await queryRunner.manager.findOne(DealerDealerEntity, {
        where: { id: param.parentId },
      });
      if (parent) {
        level = parent.level + 1;
      }
    }
    // 经销商最多三级
    if (level > MAX_DEALER_LEVEL) {
      throw new CoolCommException(
        '新增失败：该上级下层级将超过三级，经销商最多三级（总部/地区/门店）'
      );
    }

    // 2. 校验经销商编号唯一，重复时给出业务提示（数据库唯一索引兜底并发场景）
    if (param.dealerCode) {
      const dup = await queryRunner.manager.findOne(DealerDealerEntity, {
        where: { dealerCode: param.dealerCode, isDeleted: 0 },
      });
      if (dup) {
        throw new CoolCommException(
          `新增失败：经销商编号 "${param.dealerCode}" 已存在（${dup.name}），请更换编号`
        );
      }
    }

    // 3. 生成管理账号用户名（导入 Excel 指定优先，未指定走手机号/品牌前缀规则；
    // 前缀大小写按实体类型：经销商大写、门店小写）
    // 用户名查重放在建经销商之前：冲突时直接报错，不产生任何写入
    const username = await this.resolveDealerUsername({
      ...param,
      lowerPrefix: param.isStore === 1,
    });

    // 4. 创建经销商
    const dealer = new DealerDealerEntity();
    dealer.name = param.name;
    dealer.level = level; // 自动计算
    dealer.status = param.status || 1;
    dealer.contact = param.contact;
    dealer.province = param.province;
    dealer.city = param.city;
    dealer.district = param.district;
    dealer.address = param.address;
    dealer.coordinates = await this.normalizeCoordinates(
      param.coordinates,
      param.province,
      param.city,
      param.district,
      param.address
    );
    dealer.phone = param.phone;
    dealer.parentId = param.parentId;
    dealer.brandIds = param.brandIds;
    dealer.isStore = param.isStore || 0; // 从前端获取，不再自动推断
    dealer.isImport = param.isImport || 0;
    dealer.isCoManaged = param.isCoManaged || 0;
    dealer.isStrategicStore = param.isStrategicStore || 0;
    dealer.isChainStore = param.isChainStore || 0;
    dealer.chainStoreName = param.chainStoreName;
    dealer.dealerCode = param.dealerCode;
    dealer.registerCode = await this.generateUniqueRegisterCode();
    let dealerInfo: DealerDealerEntity;
    try {
      dealerInfo = await queryRunner.manager.save(DealerDealerEntity, dealer);
    } catch (error: any) {
      // 并发新增同编号时预检可能漏过，由唯一索引兜底，转为业务提示
      if (isDuplicateEntryError(error)) {
        throw new CoolCommException(
          `新增失败：经销商编号 "${param.dealerCode}" 已存在，请更换编号`
        );
      }
      throw error;
    }

    // 5. 创建用户（经销商已落库，显式绑定 dealerId/dealerName；
    // 账号创建在事务外，若失败事务回滚经销商，不会残留悬空账号）
    const userId = await this.baseSysUserService.add({
      username,
      password: param.phone.substring(5),
      name: param.contact,
      nickName: param.contact,
      phone: param.phone,
      isImport: param.isImport || 0,
      departmentId: 1,
      dealerId: dealerInfo.id,
      dealerName: dealerInfo.name,
      brandIds: param.brandIds,
      status: 1,
    });

    // 6. 根据 isStore 分配角色
    let role = await this.baseSysRoleService.getRoleByLabel('dealer_op');
    if (dealer.isStore === 1) {
      role = await this.baseSysRoleService.getRoleByLabel('store_manager');
    }

    await this.baseSysUserService.updateUserRole({
      id: userId,
      roleIdList: [role.id],
    });

    return { success: true, dealerId: dealerInfo.id };
  }

  async update(param): Promise<void> {
    const { id, ...rest } = param;

    // 1. 校验经销商编号唯一（排除自身），重复时给出业务提示；
    //    放在最前，避免编号校验失败时 level 连锁更新已部分生效
    if (rest.dealerCode) {
      const dup = await this.dealerDealerEntity.findOne({
        where: { dealerCode: rest.dealerCode, isDeleted: 0 },
      });
      if (dup && dup.id !== Number(id)) {
        throw new CoolCommException(
          `修改失败：经销商编号 "${rest.dealerCode}" 已存在（${dup.name}），请更换编号`
        );
      }
    }

    // 2. 判断上级是否真的发生变化，避免误触发 level 连锁重算
    //    前端编辑表单（旧 upsert）会连同 parentId 一起提交，根节点时为 null；
    //    若沿用 "rest.parentId !== undefined" 判断，会把"根节点保持 null"误判为
    //    "升为根节点"，从而执行 cascadeLevelUp 把整棵子树的 level 全部减 1（数据灾难）。
    //    故先读取当前记录，仅在 parentId 实际变化时才重算 level。
    const current = await this.dealerDealerEntity.findOne({ where: { id } });
    const currentParentId = current?.parentId ?? null;
    // rest.parentId 未提交时视为保持不变
    const newParentId =
      rest.parentId === undefined ? currentParentId : rest.parentId || null;

    if (newParentId !== currentParentId) {
      let level = 0;
      if (newParentId) {
        const parent = await this.dealerDealerEntity.findOne({
          where: { id: newParentId },
        });
        if (parent) {
          level = parent.level + 1;
        }
      }

      // 校验自身：经销商最多三级（0 总部 / 1 地区 / 2 门店）
      if (level > MAX_DEALER_LEVEL) {
        throw new CoolCommException(
          '调整失败：该上级下层级将超过三级，经销商最多三级（总部/地区/门店）'
        );
      }

      // 先更新自身的 level
      await this.dealerDealerEntity.update(id, { level });

      // 连锁更新子孙 level（最多 cascade 2 层）
      if (level === 0) {
        // 升为 root 时，所有子孙的 level 同步减 1（提升一级）
        await this.cascadeLevelUp(id);
      } else {
        // 普通上级变更时，重新计算层层下推
        await this.cascadeLevelDown(level, id);
      }
    }

    // 3. 过滤非数据库字段并更新 dealer 信息
    const { longitude, latitude, createTime, ...validFields } = rest;
    try {
      await this.dealerDealerEntity.update(id, {
        ...validFields,
        updateTime: new Date(),
        brandIds:
          typeof rest.brandIds === 'string'
            ? rest.brandIds.split(',')
            : rest.brandIds,
      });
    } catch (error: any) {
      // 并发修改同编号时预检可能漏过，由唯一索引兜底，转为业务提示
      if (isDuplicateEntryError(error)) {
        throw new CoolCommException(
          `修改失败：经销商编号 "${rest.dealerCode}" 已存在，请更换编号`
        );
      }
      throw error;
    }

    // 4. 如果禁用经销商，级联禁用所有子孙经销商及其关联用户账号
    if (rest.status === 0) {
      const descendantIds = await this.getChildrenDealers(id);
      if (descendantIds.length > 0) {
        // 级联禁用子孙经销商
        await this.dealerDealerEntity.update(descendantIds, { status: 0 });

        // 禁用关联的用户账号
        const dealers = await this.dealerDealerEntity.find({
          where: { id: In(descendantIds) },
        });
        for (const dealer of dealers) {
          const users = await this.baseSysUserEntity.find({
            where: { dealerId: dealer.id, isDeleted: 0 },
          });
          for (const user of users) {
            await this.baseSysUserService.update({ id: user.id, status: 0 });
          }
        }
      }
    }
  }

  /**
   * cascading level -- 提升一层（level 统一减 1）
   */
  private async cascadeLevelUp(parentId: number) {
    const children = await this.dealerDealerEntity.find({
      where: { parentId, isDeleted: 0 },
    });
    for (const child of children) {
      const newLevel = Math.max(0, child.level - 1);
      if (newLevel !== child.level) {
        await this.dealerDealerEntity.update(child.id, { level: newLevel });
        if (newLevel < MAX_DEALER_LEVEL) {
          await this.cascadeLevelUp(child.id);
        }
      }
    }
  }

  /**
   * cascading level -- 逐层递推
   */
  private async cascadeLevelDown(parentLevel: number, parentId: number) {
    const children = await this.dealerDealerEntity.find({
      where: { parentId, isDeleted: 0 },
    });
    for (const child of children) {
      const newLevel = Math.min(parentLevel + 1, MAX_DEALER_LEVEL);
      if (newLevel !== child.level) {
        await this.dealerDealerEntity.update(child.id, { level: newLevel });
        if (newLevel < MAX_DEALER_LEVEL) {
          await this.cascadeLevelDown(newLevel, child.id);
        }
      }
    }
  }

  /**
   * 删除经销商
   */
  async delete(ids: any): Promise<void> {
    const idArr = ids;
    let allIds: number[] = [...idArr];

    for (const id of idArr) {
      const descendantIds = await this.getChildrenDealers(id);
      allIds = allIds.concat(descendantIds);
    }

    allIds = [...new Set(allIds)];

    // 逻辑删除：将 isDeleted 标记为 1，同时清空 dealerCode 释放唯一索引，
    // 以便后续导入可复用该编号（dealerCode 为 nullable，多个 NULL 不冲突）
    await this.dealerDealerEntity.update(allIds, {
      isDeleted: 1,
      dealerCode: null,
    });

    // 同时禁用关联的用户账号（通过 dealerId 查找用户记录，再通过 id 更新）
    const dealers = await this.dealerDealerEntity.find({
      where: { id: In(allIds) },
    });
    for (const dealer of dealers) {
      const users = await this.baseSysUserEntity.find({
        where: { dealerId: dealer.id, isDeleted: 0 },
      });
      for (const user of users) {
        await this.baseSysUserService.update({ id: user.id, status: 0 });
      }
    }
  }

  /**
   * 生成唯一注册码
   */
  async generateUniqueRegisterCode(): Promise<string> {
    let code: string;
    let exists = true;

    while (exists) {
      code = this.generateRandomCode(6);
      const existing = await this.dealerDealerEntity.findOne({
        where: { registerCode: code },
      });
      exists = !!existing;
    }

    return code;
  }

  private generateRandomCode(length: number): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  /**
   * 获取经销商的所有子孙经销商
   */
  async getChildrenDealers(dealerId: number) {
    const result: any[] = [];
    const findChildren = async (parentId: number) => {
      const children = await this.dealerDealerEntity.find({
        where: { parentId, isDeleted: 0 },
      });
      for (const child of children) {
        result.push(child.id);
        await findChildren(child.id);
      }
    };
    await findChildren(dealerId);
    return result;
  }

  /**
   * 按勾选节点一次性导出整棵子树（dealerForAdmin 按勾选导出专用）
   *
   * 背景：前端原实现逐层 BFS 调 list({parentId}) 展开勾选节点的下级，
   * 全选时请求数等于树中全部非末端节点数（数百次），且每次 list 都附带
   * childrenTotal 聚合查询，白白放大后端压力；改为后端一次返回导出集。
   *
   * 实现：一次查全量未删除经销商（当前规模千级，单条 SQL 毫秒级），
   * 内存建 parentId→children 映射后从勾选 id 收集后代。
   * 若未来量级到数万行以上，再考虑递归 CTE（需先确认 MySQL ≥ 8.0）。
   *
   * 口径（与表格/原前端 BFS 保持一致）：
   * - brandId/status 过滤：节点不匹配则连同其子树一起不导出（等价于
   *   list 接口 WHERE 过滤后 BFS 自然止步的行为）
   * - excludeIds：前端「已加载但未勾选」的行 = 用户明确取消，连同子树剪掉；
   *   「已加载」状态只有前端知道，故必须由前端传入
   * - isStore=1 为门店末端，不再向下收集
   * - 多个勾选祖先的公共后代只导出一次（seen 去重）
   */
  async exportSubTree(param: {
    ids: number[];
    excludeIds?: number[];
    brandId?: number | string;
    status?: number | string;
  }) {
    // 勾选行 id：过滤非法值，防止脏参数
    const seedIds = (param.ids || [])
      .map((id) => Number(id))
      .filter((id) => Number.isInteger(id) && id > 0);
    if (seedIds.length === 0) return [];

    const excludeSet = new Set(
      (param.excludeIds || [])
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0)
    );

    // brandId/status 归一化：空值视为未筛选
    const brandId = Number(param.brandId);
    const status =
      param.status !== undefined && param.status !== null && param.status !== ''
        ? Number(param.status)
        : undefined;

    // 一次拉全量（不做列裁剪：导出列与实体字段基本重合，裁剪易漏字段）
    const all = await this.dealerDealerEntity
      .createQueryBuilder('a')
      .where('a.isDeleted = 0')
      .getMany();

    const byId = new Map(all.map((r) => [r.id, r]));
    // parentId → 直接子行（按 id 升序，与 list 接口 addOrderBy id asc 同序）
    const childrenMap = new Map<number, any[]>();
    for (const r of all) {
      if (r.parentId == null) continue;
      if (!childrenMap.has(r.parentId)) childrenMap.set(r.parentId, []);
      childrenMap.get(r.parentId).push(r);
    }
    for (const kids of childrenMap.values()) {
      kids.sort((x, y) => x.id - y.id);
    }

    // 可见性：等价于 list 接口的 WHERE（brandId 用 FIND_IN_SET 语义；
    // brandIds 为 simple-array，实体读出可能是 string[]，也可能是逗号串）
    const isVisible = (r: any) => {
      if (status !== undefined && r.status !== status) return false;
      if (Number.isFinite(brandId) && brandId > 0) {
        const brandIdList = Array.isArray(r.brandIds)
          ? r.brandIds
          : String(r.brandIds || '').split(',');
        if (!brandIdList.map((s) => s.trim()).includes(String(brandId))) {
          return false;
        }
      }
      return true;
    };

    const result: any[] = [];
    const seen = new Set<number>();

    // 收集 dealerId 的可见后代（exclude 剪枝、可见性过滤、门店不展开）
    const collectChildren = (dealerId: number) => {
      for (const child of childrenMap.get(dealerId) || []) {
        if (seen.has(child.id)) continue;
        if (excludeSet.has(child.id)) continue;
        if (!isVisible(child)) continue;
        seen.add(child.id);
        result.push(child);
        if (child.isStore !== 1) collectChildren(child.id);
      }
    };

    for (const id of seedIds) {
      const row = byId.get(id);
      // 勾选行可能刚被他人删除，静默跳过；已加载但被取消的行不会出现在 ids 里，
      // 这里对 excludeSet 的判断仅作防御
      if (!row || seen.has(id) || excludeSet.has(id)) continue;
      seen.add(id);
      result.push(row);
      if (row.isStore !== 1) collectChildren(id);
    }

    // 补 parentName：父节点不在导出集内（如仅勾选深层节点）也能正确显示上级
    for (const r of result) {
      r.parentName = r.parentId ? byId.get(r.parentId)?.name || '' : '';
    }
    return result;
  }

  /**
   * 统计数据
   */
  async stats(params: { brandId?: number; status?: number; keyWord?: string }) {
    // 一级经销商：isStore = 0 且 level = 1（排除总部 level=0 及其他层级，避免总部被误计入"一级经销商"）
    // 门店：isStore = 1（level 2）
    const counts = await Promise.all([
      // 一级经销商统计
      this.buildStatsQuery(params)
        .andWhere('a.isStore = 0')
        .andWhere('a.level = 1')
        .getRawOne(),
      // 门店统计
      this.buildStatsQuery(params).andWhere('a.isStore = 1').getRawOne(),
    ]);

    return {
      dealers: Number(counts[0]?.total || 0),
      dealersActive: Number(counts[0]?.active || 0),
      stores: Number(counts[1]?.total || 0),
      storesActive: Number(counts[1]?.active || 0),
    };
  }

  /** 构建统计公共查询（含品牌/关键字筛选） */
  private buildStatsQuery(params: { brandId?: number; keyWord?: string }) {
    const query = this.dealerDealerEntity
      .createQueryBuilder('a')
      .select('COUNT(*)', 'total')
      .addSelect('SUM(CASE WHEN a.status = 1 THEN 1 ELSE 0 END)', 'active')
      .where('a.isDeleted = 0');

    if (params.brandId) {
      query.andWhere(`FIND_IN_SET(${params.brandId}, a.brandIds)`);
    }
    if (params.keyWord) {
      // 与 listQueryOp.keyWordLikeFields 同口径：名称/编号/联系人手机号
      query.andWhere(
        '(a.name LIKE :keyWord OR a.dealerCode LIKE :keyWord OR a.phone LIKE :keyWord)',
        {
          keyWord: `%${params.keyWord}%`,
        }
      );
    }
    return query;
  }

  /**
   * 关键字检索当前经销商下的所有下级经销商（含门店，跨层级）。
   * 用于发货/调拨面板的收货方检索：可选范围与懒加载树一致，但结果平铺返回（非树结构）。
   * 命中条件：name / dealerCode 模糊匹配，品牌命中（FIND_IN_SET），状态启用，未删除。
   */
  async search(param: {
    keyWord?: string;
    brandId?: number;
    parentId: number;
  }) {
    const keyWord = (param.keyWord || '').trim();
    if (!keyWord || !param.parentId) return [];

    // 收集以 parentId 为根的子树（不含根本身，发货方不能发给自己）
    const descendantIds = await this.getChildrenDealers(param.parentId);
    if (descendantIds.length === 0) return [];

    const qb = this.dealerDealerEntity
      .createQueryBuilder('a')
      .where('a.isDeleted = 0')
      .andWhere('a.status = 1')
      .andWhere('a.id IN (:...ids)', { ids: descendantIds })
      .andWhere('(a.name LIKE :keyWord OR a.dealerCode LIKE :keyWord)', {
        keyWord: `%${keyWord}%`,
      });

    const brandId = Number(param.brandId);
    if (Number.isFinite(brandId) && brandId > 0) {
      qb.andWhere(`FIND_IN_SET(${brandId}, a.brandIds)`);
    }

    qb.orderBy('a.level', 'ASC').addOrderBy('a.id', 'ASC');
    return qb.getMany();
  }

  /**
   * 批量导入
   *
   * 参考产品导入的覆盖逻辑：以编号（dealerCode）作为唯一标识，
   * - 缺少编号 → 判定为失败（经销商和门店都必须有编号，给出提示）
   * - 导入批次内出现重复编号 → 判定为失败（无法确定以哪行覆盖）
   * - 数据库中已存在该编号 → 覆盖（保留已有 id 及未由 Excel 提供的字段，仅更新导入列字段）
   * - 不存在 → 新增
   */
  async import(param: any) {
    const { data, type } = param;
    const dryRun = param?.dryRun === true;
    const successList: any[] = [];
    const failList: {
      row: number;
      name: string;
      dealerCode: string;
      reason: string;
      personId?: number | null;
      userId?: number | null;
      identityId?: number | null;
      mergedTo?: number | null;
    }[] = [];
    const seenCodes = new Set<string>();
    // 新增条数 / 覆盖条数
    let addCount = 0;
    let updateCount = 0;

    // 需要清洗前后空白字符（含制表符）的字符串列：
    // Excel 源文件可能带入 \t 等空白（如省份列 "\t宁夏回族自治区"），
    // 不清洗会导致编辑页 cl-distpicker 按名称精确匹配失败、省市区回显为空
    const trimKeys = [
      'name',
      'dealerCode',
      'parentDealerCode',
      'province',
      'city',
      'district',
      'address',
      'contact',
      'phone',
      'coordinates',
      'chainStoreName',
      // 导入指定的管理员用户名（空值=走手机号/品牌前缀规则）
      'adminUsername',
    ];

    for (let i = 0; i < data.length; i++) {
      const item = data[i];
      const rowNumber = i + 1;

      // 0. 清洗字符串字段的前后空白字符，再进入校验（编号带空白也能正确匹配覆盖）
      for (const key of trimKeys) {
        if (typeof item[key] === 'string') {
          item[key] = item[key].trim();
        }
      }

      // 1. 每个经销商/门店都必须有编号；无编号的行无法匹配覆盖，按失败处理并给出提示
      if (!item.dealerCode) {
        failList.push({
          row: rowNumber,
          name: item.name || '',
          dealerCode: '',
          reason: '缺少编号，经销商和门店都必须填写编号',
        });
        continue;
      }

      // 2. 检查导入批次内重复（同一文件中重复，无法判定以哪行覆盖，按失败处理）
      if (seenCodes.has(item.dealerCode)) {
        failList.push({
          row: rowNumber,
          name: item.name || '',
          dealerCode: item.dealerCode,
          reason: '导入文件中存在重复的编号',
        });
        continue;
      }

      try {
        // 3. 检查数据库中是否已存在该编号
        const existing = await this.dealerDealerEntity.findOne({
          where: { dealerCode: item.dealerCode, isDeleted: 0 },
        });

        let link: DealerAdminIdentityResult | null = null;
        if (existing) {
          // 已存在 → 覆盖：保留已有 id 及未由 Excel 提供的字段（如 registerCode、salesArea 等），
          // 仅更新导入列对应的字段内容，并同步管理员身份行（改派时停用旧身份）
          if (type === 'dealer') {
            link = await this.overwriteDealer(item, existing, dryRun);
          } else {
            link = await this.overwriteStore(item, existing, dryRun);
          }
          seenCodes.add(item.dealerCode);
          updateCount++;
        } else {
          // 4. 不存在 → 新增
          if (type === 'dealer') {
            link = await this.addDealer(item, dryRun);
          } else {
            link = await this.addStore(item, dryRun);
          }
          seenCodes.add(item.dealerCode);
          addCount++;
        }
        // 每行返回人员/账号/身份结果（冲突时 mergedTo 指向候选人员主档，不自动合并）
        successList.push({
          ...item,
          personId: link?.personId ?? null,
          userId: link?.userId ?? null,
          identityId: link?.identityId ?? null,
          mergedTo: link?.mergedTo ?? null,
        });
      } catch (error: any) {
        failList.push({
          row: rowNumber,
          name: item.name || '',
          dealerCode: item.dealerCode || '',
          reason: error.message || '未知错误',
          personId: null,
          userId: null,
          identityId: null,
          mergedTo: error?.mergedTo ?? null,
        });
      }
    }

    return {
      successCount: successList.length,
      addCount,
      updateCount,
      failCount: failList.length,
      failList,
      successList,
      dryRun,
    };
  }

  /**
   * 覆盖单个经销商：保持已有 id 及未由 Excel 提供的字段，仅更新导入列对应字段；
   * 同步管理员人员/账号/身份行（手机号或 adminUsername 改派时旧身份停用）。
   */
  private async overwriteDealer(
    data: any,
    existing: DealerDealerEntity,
    dryRun = false
  ): Promise<DealerAdminIdentityResult | null> {
    // 上级：按 parentDealerCode 解析（与新增逻辑一致，未指定时保持不变）
    let parentId: number = existing.parentId ?? 1;
    if (data.parentDealerCode) {
      const parent = await this.dealerDealerEntity.findOne({
        where: { dealerCode: data.parentDealerCode, isDeleted: 0 },
      });
      if (parent) {
        parentId = parent.id;
      } else {
        throw new Error(`未找到上级经销商编号："${data.parentDealerCode}"`);
      }
    }

    const brandIds = Array.isArray(data.brandIds)
      ? data.brandIds.join(',')
      : data.brandIds || existing.brandIds || '';

    const coordinates = await this.normalizeCoordinates(
      data.coordinates,
      data.province,
      data.city,
      data.district,
      data.address
    );

    const merged: any = {
      ...existing,
      name: data.name ?? existing.name,
      level: data.level ?? existing.level ?? 1,
      isStore: data.isStore ?? existing.isStore ?? 0,
      status: data.status !== undefined ? data.status : existing.status,
      contact: data.contact ?? existing.contact,
      phone: data.phone ?? existing.phone,
      address: data.address ?? existing.address,
      province: data.province ?? existing.province,
      city: data.city ?? existing.city,
      district: data.district ?? existing.district,
      // 无法解析新坐标时保留已有坐标，避免覆盖清空
      coordinates: coordinates || existing.coordinates,
      parentId,
      brandIds,
      isCoManaged: data.isCoManaged ?? existing.isCoManaged,
      isStrategicStore: data.isStrategicStore ?? existing.isStrategicStore,
      isChainStore: data.isChainStore ?? existing.isChainStore,
      chainStoreName: data.chainStoreName ?? existing.chainStoreName,
      isImport: 1,
    };
    if (!dryRun) {
      await this.dealerDealerEntity.save(merged);
    }
    return this.syncDealerAdminIdentity(
      merged,
      {
        ...data,
        phone: merged.phone,
        contact: merged.contact,
        adminUsername: data.adminUsername,
      },
      {
        isStore: Number(merged.isStore) === 1,
        brandIds: String(brandIds || ''),
        dryRun,
      }
    );
  }

  /**
   * 覆盖单个门店：保持已有 id 及未由 Excel 提供的字段，仅更新导入列对应字段；
   * 同步门店管理员人员/账号/身份行（手机号或 adminUsername 改派时旧身份停用）。
   */
  private async overwriteStore(
    data: any,
    existing: DealerDealerEntity,
    dryRun = false
  ): Promise<DealerAdminIdentityResult | null> {
    // 上级：按 parentDealerCode 解析（与新增逻辑一致，未指定时保持不变）
    let parentId: number | undefined = existing.parentId;
    if (data.parentDealerCode) {
      const parent = await this.dealerDealerEntity.findOne({
        where: { dealerCode: data.parentDealerCode, isDeleted: 0 },
      });
      if (parent) {
        parentId = parent.id;
      } else {
        throw new Error(`未找到上级编号："${data.parentDealerCode}"`);
      }
    }

    const brandIds = Array.isArray(data.brandIds)
      ? data.brandIds.join(',')
      : data.brandIds || existing.brandIds || '';

    const coordinates = await this.normalizeCoordinates(
      data.coordinates,
      data.province,
      data.city,
      data.district,
      data.address
    );

    const merged: any = {
      ...existing,
      name: data.name ?? existing.name,
      level: data.level ?? existing.level ?? 2,
      isStore: data.isStore ?? existing.isStore ?? 1,
      status: data.status !== undefined ? data.status : existing.status,
      contact: data.contact ?? existing.contact,
      phone: data.phone ?? existing.phone,
      address: data.address ?? existing.address,
      province: data.province ?? existing.province,
      city: data.city ?? existing.city,
      district: data.district ?? existing.district,
      // 无法解析新坐标时保留已有坐标，避免覆盖清空
      coordinates: coordinates || existing.coordinates,
      parentId,
      brandIds,
      isCoManaged: data.isCoManaged ?? existing.isCoManaged,
      isStrategicStore: data.isStrategicStore ?? existing.isStrategicStore,
      isChainStore: data.isChainStore ?? existing.isChainStore,
      chainStoreName: data.chainStoreName ?? existing.chainStoreName,
      isImport: 1,
    };
    if (!dryRun) {
      await this.dealerDealerEntity.save(merged);
    }
    return this.syncDealerAdminIdentity(
      merged,
      {
        ...data,
        phone: merged.phone,
        contact: merged.contact,
        adminUsername: data.adminUsername,
      },
      {
        isStore: Number(merged.isStore) === 1,
        brandIds: String(brandIds || ''),
        dryRun,
      }
    );
  }

  /**
   * 导入单个经销商（走统一人员账号/身份服务，不再直接建重复 base_sys_user）
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  private async addDealer(
    data: any,
    dryRun = false,
    queryRunner?: QueryRunner
  ): Promise<DealerAdminIdentityResult | null> {
    // 自动查找或创建上级
    let parentId = 1; // 默认挂载到总部

    if (data.parentDealerCode) {
      const parentDealer = await this.dealerDealerEntity.findOne({
        where: { dealerCode: data.parentDealerCode, isDeleted: 0 },
      });
      if (parentDealer) {
        parentId = parentDealer.id;
      } else {
        throw new Error(`未找到上级经销商编号："${data.parentDealerCode}"`);
      }
    }

    if (
      !normalizeIdentityPhone(data.phone) &&
      !String(data.adminUsername || '').trim()
    ) {
      throw new Error('缺少手机号，无法创建管理账号');
    }

    // 校验经销商编号唯一（并发由唯一索引兜底）
    if (data.dealerCode) {
      const dup = await this.dealerDealerEntity.findOne({
        where: { dealerCode: data.dealerCode, isDeleted: 0 },
      });
      if (dup) {
        throw new Error(
          `经销商编号 "${data.dealerCode}" 已存在（${dup.name}），请更换编号`
        );
      }
    }

    const brandIds = Array.isArray(data.brandIds)
      ? data.brandIds.join(',')
      : data.brandIds || '';

    const dealer = new DealerDealerEntity();
    dealer.name = data.name;
    dealer.level = 1;
    dealer.status = data.status ?? 1;
    dealer.contact = data.contact;
    dealer.province = data.province;
    dealer.city = data.city;
    dealer.district = data.district;
    dealer.address = data.address;
    dealer.coordinates = await this.normalizeCoordinates(
      data.coordinates,
      data.province,
      data.city,
      data.district,
      data.address
    );
    dealer.phone = data.phone;
    dealer.parentId = parentId;
    dealer.brandIds = brandIds;
    dealer.isStore = data.isStore ?? 0;
    dealer.isImport = 1;
    dealer.isCoManaged = data.isCoManaged || 0;
    dealer.isStrategicStore = data.isStrategicStore || 0;
    dealer.isChainStore = data.isChainStore || 0;
    dealer.chainStoreName = data.chainStoreName;
    dealer.dealerCode = data.dealerCode;
    dealer.registerCode = await this.generateUniqueRegisterCode();
    dealer.isDeleted = 0;

    let dealerInfo: DealerDealerEntity = dealer;
    if (!dryRun) {
      try {
        dealerInfo = queryRunner?.manager
          ? await queryRunner.manager.save(DealerDealerEntity, dealer)
          : await this.dealerDealerEntity.save(dealer as any);
      } catch (error: any) {
        if (isDuplicateEntryError(error)) {
          throw new Error(
            `经销商编号 "${data.dealerCode}" 已存在，请更换编号`
          );
        }
        throw error;
      }
    }

    return this.syncDealerAdminIdentity(
      dealerInfo,
      data,
      { isStore: Number(dealerInfo.isStore) === 1, brandIds, dryRun }
    );
  }

  /**
   * 导入单个门店（走统一人员账号/身份服务，不再直接建重复 base_sys_user）
   * 事务保护：先落门店再绑账号/身份（显式绑定 dealerId），身份冲突失败时门店回滚，
   * 避免中途失败残留「挂总部默认值」或悬空的管理账号。
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  private async addStore(
    data: any,
    dryRun = false,
    queryRunner?: QueryRunner
  ): Promise<DealerAdminIdentityResult | null> {
    // 查找上级（按编号）
    let parentId: number | undefined;
    if (data.parentDealerCode) {
      const parent = await this.dealerDealerEntity.findOne({
        where: { dealerCode: data.parentDealerCode, isDeleted: 0 },
      });
      if (parent) {
        parentId = parent.id;
      } else {
        throw new Error(`未找到上级编号："${data.parentDealerCode}"`);
      }
    }

    if (
      !normalizeIdentityPhone(data.phone) &&
      !String(data.adminUsername || '').trim()
    ) {
      throw new Error('缺少手机号，无法创建管理账号');
    }

    // 校验门店编号唯一（并发由唯一索引兜底）
    if (data.dealerCode) {
      const dup = await this.dealerDealerEntity.findOne({
        where: { dealerCode: data.dealerCode, isDeleted: 0 },
      });
      if (dup) {
        throw new Error(`门店编号 "${data.dealerCode}" 已存在（${dup.name}），请更换编号`);
      }
    }

    const brandIds = Array.isArray(data.brandIds)
      ? data.brandIds.join(',')
      : data.brandIds || '';

    // 创建门店
    const store = new DealerDealerEntity();
    store.name = data.name;
    store.level = 2;
    store.status = data.status || 1;
    store.contact = data.contact;
    store.phone = data.phone;
    store.address = data.address;
    store.province = data.province;
    store.city = data.city;
    store.district = data.district;
    store.coordinates = await this.normalizeCoordinates(
      data.coordinates,
      data.province,
      data.city,
      data.district,
      data.address
    );
    store.parentId = parentId;
    store.brandIds = brandIds;
    store.isStore = 1;
    store.isImport = 1;
    store.isCoManaged = data.isCoManaged || 0;
    store.isStrategicStore = data.isStrategicStore || 0;
    store.isChainStore = data.isChainStore || 0;
    store.chainStoreName = data.chainStoreName;
    store.dealerCode = data.dealerCode;
    store.registerCode = await this.generateUniqueRegisterCode();
    store.isDeleted = 0;

    let storeInfo: DealerDealerEntity = store;
    if (!dryRun) {
      try {
        storeInfo = queryRunner?.manager
          ? await queryRunner.manager.save(DealerDealerEntity, store)
          : await this.dealerDealerEntity.save(store as any);
      } catch (error: any) {
        if (isDuplicateEntryError(error)) {
          throw new Error(`门店编号 "${data.dealerCode}" 已存在，请更换编号`);
        }
        throw error;
      }
    }

    return this.syncDealerAdminIdentity(
      storeInfo,
      data,
      { isStore: true, brandIds, dryRun }
    );
  }

  /**
   * 按用户名查未删除账号（优先走列排序规则 ai_ci，与 resolveDealerUsername 口径一致）
   */
  private async findSysUserByUsername(
    username: string
  ): Promise<BaseSysUserEntity | null> {
    const repo: any = this.baseSysUserEntity;
    if (typeof repo.createQueryBuilder === 'function') {
      return (
        (await repo
          .createQueryBuilder('user')
          .where('user.username = :username', { username })
          .andWhere('user.isDeleted = 0')
          .getOne()) || null
      );
    }
    const rows = (await repo.find({ where: {} })) || [];
    return (
      rows.find(
        (u: any) =>
          Number(u.isDeleted) !== 1 &&
          String(u.username ?? '').toLowerCase() === username.toLowerCase()
      ) || null
    );
  }

  /**
   * 同步经销商/门店管理员的人员主档 → 统一账号 → 业务身份行。
   *
   * - 有手机号：走 ensurePersonAndAccount（person → 统一账号 → DEALER/STORE 身份）；
   * - 指定 adminUsername：用户名已存在 → 绑定到该人员（已属其他 person / 手机号不一致
   *   → 冲突不合并，抛带 mergedTo 的错误），不存在 → 用该用户名建号；
   * - 无手机号且无指定用户名：返回 null（无账号可同步，仅更新经销商行）。
   */
  private async syncDealerAdminIdentity(
    dealer: DealerDealerEntity,
    data: any,
    opts: { isStore: boolean; brandIds: string; dryRun?: boolean }
  ): Promise<DealerAdminIdentityResult | null> {
    const dryRun = !!opts.dryRun;
    const identityType = opts.isStore ? 'STORE' : 'DEALER';
    const roleLabel = opts.isStore ? 'store_manager' : 'dealer_op';
    const roleName = opts.isStore ? '店长' : '经销商管理员';
    const role = await this.baseSysRoleService.getRoleByLabel(roleLabel);
    const roleId = role?.id ? Number(role.id) : null;
    const phone = normalizeIdentityPhone(data.phone);
    const name = String(data.contact || data.name || '').trim();
    const adminUsername = String(data.adminUsername || '').trim();
    const brandIds = opts.brandIds || '';
    const dealerId = dealer?.id ? Number(dealer.id) : 0;
    const identity: UserIdentityInput = {
      identityType,
      roleId,
      dealerId,
      brandId: firstBrandIdOf(brandIds),
      brandIds,
      sourceTable: 'dealer_dealer',
      sourceId: dealerId,
      label: buildIdentityLabel(dealer?.name || data.name || '', roleName),
    };

    if (!phone && !adminUsername) {
      return null;
    }

    // 1) 指定 adminUsername：已存在账号 → 绑定到该人员（属于不同 person 记冲突不合并）
    if (adminUsername) {
      const existUser = await this.findSysUserByUsername(adminUsername);
      if (existUser) {
        let personId: number | null =
          existUser.personId && Number(existUser.personId) > 0
            ? Number(existUser.personId)
            : null;
        if (phone) {
          // 先 dry-run 解析人员冲突，避免冲突行留下孤儿人员主档（不自动合并）
          const pre = await this.personIdentityService.ensurePersonByPhone(
            phone,
            name,
            { sourceTable: 'dealer_dealer', sourceId: dealerId, dryRun: true }
          );
          if (pre.conflict) {
            const mergedTo =
              (pre.candidates || []).find((c: any) => c?.id != null)?.id ??
              null;
            throw conflictError(
              `管理账号 "${adminUsername}" 对应手机号 ${phone} 人员主档冲突（${pre.reason}），未自动合并`,
              mergedTo
            );
          }
          if (personId && personId !== pre.personId) {
            throw conflictError(
              `管理账号 "${adminUsername}" 已归属其他人员（person#${personId}），与手机号 ${phone} 的人员不一致，未自动合并`,
              personId
            );
          }
          if (!personId) {
            const existPhone = normalizeIdentityPhone(existUser.phone);
            if (existPhone && existPhone !== phone) {
              throw conflictError(
                `管理账号 "${adminUsername}" 已绑定其他手机号，未自动合并`,
                null
              );
            }
          }
          let resolvedPersonId = pre.personId ?? null;
          if (!resolvedPersonId && !dryRun) {
            const real = await this.personIdentityService.ensurePersonByPhone(
              phone,
              name,
              { sourceTable: 'dealer_dealer', sourceId: dealerId }
            );
            if (real.conflict) {
              const mergedTo =
                (real.candidates || []).find((c: any) => c?.id != null)?.id ??
                null;
              throw conflictError(
                `管理账号 "${adminUsername}" 对应手机号 ${phone} 人员主档冲突（${real.reason}），未自动合并`,
                mergedTo
              );
            }
            resolvedPersonId = real.personId ?? null;
          }
          if (!personId) {
            personId = resolvedPersonId;
            if (!dryRun && personId) {
              try {
                await this.baseSysUserEntity.update(
                  { id: existUser.id },
                  { personId, updateTime: new Date() }
                );
              } catch (e: any) {
                this.baseCtx?.logger?.warn?.(
                  `回填 base_sys_user#${existUser.id} personId=${personId} 失败: ${
                    e?.message || e
                  }`
                );
              }
            }
          }
        }
        const identityRes = await this.personIdentityService.upsertIdentity(
          existUser.id,
          identity,
          { dryRun }
        );
        if (identityRes.conflict) {
          throw conflictError(`写入管理身份失败（${identityRes.reason}）`, null);
        }
        return {
          personId,
          userId: Number(existUser.id),
          identityId: identityRes.identityId ?? null,
          mergedTo: null,
        };
      }
      // 用户名不存在：有手机号走统一建号（显式用户名）；无手机号走旧用户名规则兜底
      if (phone) {
        const res = await this.personIdentityService.ensurePersonAndAccount({
          phone,
          name,
          identity,
          username: adminUsername,
          dealerName: dealer?.name || data.name || '',
          isImport: 1,
          dryRun,
        });
        if (res.conflict) {
          throw conflictError(
            `管理账号 "${adminUsername}" 绑定失败（${res.reason}），未自动合并`,
            res.mergedTo
          );
        }
        return {
          personId: res.personId ?? null,
          userId: res.userId ?? null,
          identityId: res.identityId ?? null,
          mergedTo: null,
        };
      }
      return this.createLegacyDealerAdmin(
        dealer,
        data,
        identity,
        roleId,
        adminUsername,
        brandIds,
        dryRun
      );
    }

    // 2) 未指定 adminUsername：按手机号建/找人员与统一账号
    const res = await this.personIdentityService.ensurePersonAndAccount({
      phone,
      name,
      identity,
      dealerName: dealer?.name || data.name || '',
      isImport: 1,
      dryRun,
    });
    if (res.conflict) {
      throw conflictError(
        `手机号 ${phone} 人员/账号冲突（${res.reason}），未自动合并`,
        res.mergedTo
      );
    }
    return {
      personId: res.personId ?? null,
      userId: res.userId ?? null,
      identityId: res.identityId ?? null,
      mergedTo: null,
    };
  }

  /**
   * 无手机号行兜底：沿用旧用户名规则（指定用户名/品牌前缀）创建管理账号并保留旧角色分配，
   * 同时写入业务身份行（无人员主档）。
   */
  private async createLegacyDealerAdmin(
    dealer: DealerDealerEntity,
    data: any,
    identity: UserIdentityInput,
    roleId: number | null,
    username: string,
    brandIds: string,
    dryRun: boolean
  ): Promise<DealerAdminIdentityResult> {
    const exists = await this.findSysUserByUsername(username);
    if (exists) {
      throw conflictError(
        `管理账号 "${username}" 已存在，请更换用户名或留空由系统生成`,
        null
      );
    }
    if (dryRun) {
      return { personId: null, userId: null, identityId: null, mergedTo: null };
    }
    const userId = await this.baseSysUserService.add({
      username,
      password: '',
      name: data.contact || data.name,
      nickName: data.contact || data.name,
      phone: '',
      isImport: 1,
      departmentId: 1,
      dealerId: dealer.id,
      dealerName: dealer.name,
      brandIds,
      status: 1,
      roleIdList: roleId ? [roleId] : undefined,
    });
    const identityRes = await this.personIdentityService.upsertIdentity(
      userId,
      identity
    );
    if (identityRes.conflict) {
      throw conflictError(`写入管理身份失败（${identityRes.reason}）`, null);
    }
    return {
      personId: null,
      userId,
      identityId: identityRes.identityId ?? null,
      mergedTo: null,
    };
  }

  /**
   * 补全缺失坐标的经销商/门店
   *
   * 背景：门店导入的「缺失坐标时按地址反查」机制上线前导入的历史数据没有坐标，
   * 本方法批量补齐：处理「未删除且坐标为空」的全部经销商/门店（含区域经销商），
   * 已有坐标一律不动。
   * 坐标解析复用导入的 normalizeCoordinates —— 传入空坐标即触发
   * 「省/市/区 + 详细地址」高德地理编码反查。
   *
   * 注意：高德 Web服务 key 约 3 QPS，逐条间隔 350ms，记录较多时本接口同步执行耗时较长。
   */
  async fillMissingCoordinates() {
    if (!this.amapConfig?.webKey) {
      throw new CoolCommException(
        '未配置高德 Web服务 key（module.dealer.amap.webKey），无法进行地址反查'
      );
    }

    // 缺失口径：NULL / 空串 / "0,0"（与 parseCoordinates 的无效判定一致）
    const stores = await this.dealerDealerEntity
      .createQueryBuilder('a')
      .where('a.isDeleted = 0')
      .andWhere(
        "(a.coordinates IS NULL OR a.coordinates = '' OR REPLACE(a.coordinates, ' ', '') = '0,0')"
      )
      .getMany();

    const failList: { id: number; name: string; reason: string }[] = [];
    let successCount = 0;

    for (let i = 0; i < stores.length; i++) {
      const store = stores[i];
      const coordinates = await this.normalizeCoordinates(
        null,
        store.province,
        store.city,
        store.district,
        store.address
      );
      if (coordinates) {
        await this.dealerDealerEntity.update({ id: store.id }, { coordinates });
        successCount++;
      } else {
        failList.push({
          id: store.id,
          name: store.name,
          reason: '地址反查失败，请检查该记录的省/市/区/地址是否完整',
        });
      }
      // 高德地理编码约 3 QPS，逐条间隔避免限流（最后一条不用等）
      if (i < stores.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 350));
      }
    }

    return {
      total: stores.length,
      successCount,
      failCount: failList.length,
      failList,
    };
  }

  /**
   * 补全缺失地址的经销商/门店
   *
   * 与 fillMissingCoordinates 互补：一个补坐标（正向地理编码），一个补地址（逆向）。
   * 口径：未删除、address 为 NULL/空串、coordinates 为有效坐标（非空非"0,0"），
   * 按坐标调高德逆地理编码反推地址写入 address。已有地址一律不动。
   * 注意：高德 Web服务 key 约 3 QPS，逐条间隔 350ms，记录较多时同步执行耗时较长。
   */
  async fillMissingAddresses() {
    if (!this.amapConfig?.webKey) {
      throw new CoolCommException(
        '未配置高德 Web服务 key（module.dealer.amap.webKey），无法进行坐标反推地址'
      );
    }

    const rows = await this.dealerDealerEntity
      .createQueryBuilder('a')
      .where('a.isDeleted = 0')
      .andWhere("(a.address IS NULL OR a.address = '')")
      .andWhere("a.coordinates IS NOT NULL AND a.coordinates != ''")
      .andWhere("REPLACE(a.coordinates, ' ', '') != '0,0'")
      .getMany();

    const failList: { id: number; name: string; reason: string }[] = [];
    let successCount = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      // 库内坐标为 [纬度, 经度]，先解析校验，无效直接记失败（不耗高德调用）
      const parsed = this.parseCoordinates(row.coordinates);
      if (!parsed) {
        failList.push({
          id: row.id,
          name: row.name,
          reason: '坐标格式无效，无法反推地址',
        });
        continue;
      }
      const address = await this.reverseGeocode(
        Number(parsed[0]),
        Number(parsed[1])
      );
      if (address) {
        // 只写 address（detailAddress 已废弃，不再写入）
        await this.dealerDealerEntity.update({ id: row.id }, { address });
        successCount++;
      } else {
        failList.push({
          id: row.id,
          name: row.name,
          reason: '逆地理编码失败，请检查坐标是否有效',
        });
      }
      // 仅在下一次循环会真正调用高德时限流等待（最后一条或解析失败跳过的不空等）
      const hasNextCall = rows
        .slice(i + 1)
        .some(r => this.parseCoordinates(r.coordinates));
      if (hasNextCall) {
        await new Promise(resolve => setTimeout(resolve, 350));
      }
    }

    return {
      total: rows.length,
      successCount,
      failCount: failList.length,
      failList,
    };
  }

  /**
   * 规范化管理账号用户名 —— 分析（只读）
   * 规则与 buildDealerUsername 一致：用户名优先纯手机号，手机号被占用才加品牌前缀。
   * 扫描 dealerId 非空且用户名为「品牌 codePrefix + 手机号」格式的账号：
   * - toRestore : 手机号用户名未被占用 → 可恢复为纯手机号
   * - conflict  : 手机号用户名已被占用（含同手机号多个前缀账号只留 id 最小者）→ 保持不动
   * - badPhone  : phone 为空或非 11 位数字，无法判定 → 报告不动
   * - outOfScope: dealerId 为空但呈前缀格式的账号（不在范围，报告不动）
   * manager 可传事务内 EntityManager，保证分析与执行同一快照。
   * 注意：账号实体含密码字段，返回值必须经 toSafeUser 挑选字段。
   */
  private async analyzeDealerUsernames(manager: EntityManager) {
    const toSafeUser = (u: BaseSysUserEntity) => ({
      id: u.id,
      username: u.username,
      phone: u.phone,
      name: u.name,
      nickName: u.nickName,
      dealerId: u.dealerId,
      dealerName: u.dealerName,
    });

    // 品牌代码前缀集合
    const brands = await manager.find(BrandBrandEntity, {
      where: { isDeleted: 0 },
    });
    const prefixes = brands
      .map(b => b.codePrefix)
      .filter(p => !!p && String(p).length > 0);

    // 判定「品牌前缀 + 11 位手机号」格式
    // 前缀大小写都认：经销商/历史账号为大写前缀，门店账号为小写前缀（buildDealerUsername）
    const isPhone = (s: string) => !!s && /^\d{11}$/.test(s);
    const matchPrefixed = (username: string, phone: string) =>
      isPhone(phone) &&
      prefixes.some(
        p =>
          username === `${p}${phone}` ||
          username === `${String(p).toLowerCase()}${phone}`
      );

    // 全量未删除账号（占用判定须包含非 dealer 账号）
    const allUsers = await manager.find(BaseSysUserEntity, {
      where: { isDeleted: 0 },
    });

    // username -> 占用者 id 列表
    const ownersByUsername = new Map<string, number[]>();
    for (const u of allUsers) {
      if (!ownersByUsername.has(u.username)) {
        ownersByUsername.set(u.username, []);
      }
      ownersByUsername.get(u.username).push(u.id);
    }

    // dealer 账号按手机号分组（同手机号多个前缀账号只允许 id 最小者占用纯手机号）
    const byPhone = new Map<string, BaseSysUserEntity[]>();
    const badPhone: BaseSysUserEntity[] = [];
    let skippedCount = 0;
    for (const u of allUsers) {
      if (u.dealerId === null || u.dealerId === undefined) continue;
      if (!matchPrefixed(u.username, u.phone)) {
        if (!isPhone(u.phone || '')) {
          badPhone.push(u);
        } else {
          skippedCount++;
        }
        continue;
      }
      if (!byPhone.has(u.phone)) byPhone.set(u.phone, []);
      byPhone.get(u.phone).push(u);
    }

    const toRestore: BaseSysUserEntity[] = [];
    const conflict: BaseSysUserEntity[] = [];
    for (const group of byPhone.values()) {
      group.sort((a, b) => a.id - b.id);
      for (let i = 0; i < group.length; i++) {
        const u = group[i];
        const occupied = (ownersByUsername.get(u.phone) || []).some(
          id => id !== u.id
        );
        if (occupied || i > 0) {
          conflict.push(u);
        } else {
          toRestore.push(u);
        }
      }
    }

    // 范围外：dealerId 为空但呈前缀格式（不在处理范围，仅报告）
    const outOfScope = allUsers.filter(
      u =>
        (u.dealerId === null || u.dealerId === undefined) &&
        matchPrefixed(u.username, u.phone)
    );

    return {
      toRestore,
      conflict,
      badPhone,
      outOfScope,
      skippedCount,
      toSafeUser,
    };
  }

  /**
   * 规范化管理账号用户名 —— 预览（只读，供管理端按钮确认）
   */
  async usernameNormalizePreview() {
    const {
      toRestore,
      conflict,
      badPhone,
      outOfScope,
      skippedCount,
      toSafeUser,
    } = await this.analyzeDealerUsernames(this.dealerDealerEntity.manager);
    return {
      restoreCount: toRestore.length,
      conflictCount: conflict.length,
      badPhoneCount: badPhone.length,
      outOfScopeCount: outOfScope.length,
      skippedCount,
      toRestore: toRestore.map(toSafeUser),
      conflict: conflict.map(toSafeUser),
      badPhone: badPhone.map(toSafeUser),
      outOfScope: outOfScope.map(toSafeUser),
    };
  }

  /**
   * 规范化管理账号用户名 —— 执行（事务）
   * 事务内重新分析（不依赖预览时点数据），逐条复查目标用户名占用后改名，
   * 把历史「品牌前缀+手机号」账号恢复为纯手机号。返回逐条执行结果。
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async usernameNormalizeExecute(_param: any, queryRunner?: QueryRunner) {
    const manager = queryRunner.manager;
    const { toRestore, conflict, badPhone, outOfScope, toSafeUser } =
      await this.analyzeDealerUsernames(manager);

    const updatedList: any[] = [];
    const skipList: any[] = [];

    for (const u of toRestore) {
      // 复查：手机号用户名是否已被其他未删除账号新占用
      const dup = await manager.findOne(BaseSysUserEntity, {
        where: { username: u.phone, isDeleted: 0 },
      });
      if (dup && dup.id !== u.id) {
        skipList.push({
          ...toSafeUser(u),
          reason: '手机号用户名已被其他账号占用',
        });
        continue;
      }
      // 条件更新：username 未被并发修改才命中
      const ret = await manager.update(
        BaseSysUserEntity,
        { id: u.id, username: u.username },
        { username: u.phone, updateTime: new Date() }
      );
      if (ret.affected === 1) {
        updatedList.push(toSafeUser(u));
      } else {
        skipList.push({ ...toSafeUser(u), reason: '用户名已变化，跳过' });
      }
    }

    return {
      updateCount: updatedList.length,
      skipCount: skipList.length,
      conflictCount: conflict.length,
      badPhoneCount: badPhone.length,
      outOfScopeCount: outOfScope.length,
      updatedList,
      skipList,
    };
  }

  /**
   * 门店账号前缀小写化 —— 分析（预览/执行共用）
   * 扫描 dealerId 非空、所属经销商为门店（isStore=1）且用户名为
   * 「大写品牌前缀 + 11 位手机号」格式的管理账号，目标用户名为小写前缀：
   * - toLower  : 小写目标用户名未被其他账号占用（区分大小写精确比较）→ 可改名
   * - conflict : 小写目标用户名已被其他账号占用 → 保持不动
   * - badPhone : 用户名呈大写前缀格式但手机号部分非 11 位数字 → 报告不动
   * manager 可传事务内 EntityManager，保证分析与执行同一快照。
   * 注意：账号实体含密码字段，返回值必须经 toSafeUser 挑选字段。
   */
  private async analyzeStorePrefixedUsernames(manager: EntityManager) {
    const toSafeUser = (u: BaseSysUserEntity) => ({
      id: u.id,
      username: u.username,
      phone: u.phone,
      name: u.name,
      nickName: u.nickName,
      dealerId: u.dealerId,
      dealerName: u.dealerName,
    });

    // 门店 id 集合（isStore=1 且未删除）
    const stores = await manager.find(DealerDealerEntity, {
      where: { isStore: 1, isDeleted: 0 },
    });
    const storeIds = new Set(stores.map(d => d.id));

    // 品牌代码前缀：仅取含大写形式的（本就全小写的前缀无可小写化），长前缀优先匹配
    const brands = await manager.find(BrandBrandEntity, {
      where: { isDeleted: 0 },
    });
    const prefixes = brands
      .map(b => String(b.codePrefix || ''))
      .filter(p => p && p !== p.toLowerCase())
      .sort((a, b) => b.length - a.length);

    // 用户名是否为「大写品牌前缀 + 11 位手机号」格式，命中返回前缀与手机号部分
    const matchUpper = (
      username: string
    ): { prefix: string; phone: string } | null => {
      for (const p of prefixes) {
        if (!username.startsWith(p)) continue;
        const rest = username.slice(p.length);
        if (/^\d{11}$/.test(rest)) return { prefix: p, phone: rest };
      }
      return null;
    };

    // 全量未删除账号（占用判定须包含非 dealer 账号），username 精确（区分大小写）占用表
    const allUsers = await manager.find(BaseSysUserEntity, {
      where: { isDeleted: 0 },
    });
    const ownersByUsername = new Map<string, number[]>();
    for (const u of allUsers) {
      if (!ownersByUsername.has(u.username)) {
        ownersByUsername.set(u.username, []);
      }
      ownersByUsername.get(u.username)!.push(u.id);
    }

    // 候选分配：按 id 升序，同一目标用户名只允许最小 id 占用，其余转 conflict
    const toLower: { user: BaseSysUserEntity; target: string }[] = [];
    const conflict: { user: BaseSysUserEntity; target: string }[] = [];
    const badPhone: BaseSysUserEntity[] = [];
    let skippedCount = 0;
    const candidates: { user: BaseSysUserEntity; target: string }[] = [];
    for (const u of allUsers) {
      if (u.dealerId === null || u.dealerId === undefined) continue;
      if (!storeIds.has(u.dealerId)) continue; // 仅门店账号
      const hit = matchUpper(u.username);
      if (hit) {
        candidates.push({
          user: u,
          target: `${hit.prefix.toLowerCase()}${hit.phone}`,
        });
        continue;
      }
      // 未命中大写前缀格式：以任一大写前缀开头但手机号部分非法 → 报告；其余本就合规
      if (prefixes.some(p => u.username.startsWith(p))) {
        badPhone.push(u);
      } else {
        skippedCount++;
      }
    }
    const used = new Set(ownersByUsername.keys());
    for (const c of candidates.sort((a, b) => a.user.id - b.user.id)) {
      if (used.has(c.target)) {
        conflict.push(c);
      } else {
        toLower.push(c);
        used.add(c.target);
      }
    }

    return { toLower, conflict, badPhone, skippedCount, toSafeUser };
  }

  /**
   * 门店账号前缀小写化 —— 预览（只读，供管理端按钮确认）
   */
  async usernameStoreLowerPreview() {
    const { toLower, conflict, badPhone, skippedCount, toSafeUser } =
      await this.analyzeStorePrefixedUsernames(this.dealerDealerEntity.manager);
    return {
      lowerCount: toLower.length,
      conflictCount: conflict.length,
      badPhoneCount: badPhone.length,
      skippedCount,
      toLower: toLower.map(x => ({ ...toSafeUser(x.user), target: x.target })),
      conflict: conflict.map(x => ({ ...toSafeUser(x.user), target: x.target })),
      badPhone: badPhone.map(toSafeUser),
    };
  }

  /**
   * 门店账号前缀小写化 —— 执行（事务）
   * 把历史「大写品牌前缀+手机号」的门店管理账号改为小写前缀。
   * 事务内重新分析（不依赖预览时点数据），逐条复查小写目标用户名占用后改名。
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async usernameStoreLowerExecute(_param: any, queryRunner?: QueryRunner) {
    const manager = queryRunner.manager;
    const { toLower, conflict, badPhone, toSafeUser } =
      await this.analyzeStorePrefixedUsernames(manager);

    const updatedList: any[] = [];
    const skipList: any[] = [];

    for (const { user, target } of toLower) {
      // 复查：小写目标用户名是否已被其他未删除账号新占用（区分大小写比较）
      const dup = await manager
        .createQueryBuilder(BaseSysUserEntity, 'user')
        .where('user.username COLLATE utf8mb4_bin = :username', { username: target })
        .andWhere('user.isDeleted = 0')
        .getOne();
      if (dup && dup.id !== user.id) {
        skipList.push({
          ...toSafeUser(user),
          target,
          reason: '小写用户名已被其他账号占用',
        });
        continue;
      }
      // 条件更新：username 未被并发修改才命中
      const ret = await manager.update(
        BaseSysUserEntity,
        { id: user.id, username: user.username },
        { username: target, updateTime: new Date() }
      );
      if (ret.affected === 1) {
        updatedList.push({ ...toSafeUser(user), target });
      } else {
        skipList.push({ ...toSafeUser(user), target, reason: '用户名已变化，跳过' });
      }
    }

    return {
      updateCount: updatedList.length,
      skipCount: skipList.length,
      conflictCount: conflict.length,
      badPhoneCount: badPhone.length,
      updatedList,
      skipList,
    };
  }
}
