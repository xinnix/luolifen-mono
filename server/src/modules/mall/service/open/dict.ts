import { Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Repository, SelectQueryBuilder } from 'typeorm';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';
import { UserExpertEntity } from '../../../user/entity/expert';
import { ProductProductEntity } from '../../../product/entity/product';
import { BasePersonIdentityEntity } from '../../../base/entity/person_identity';
import { BaseSysUserEntity } from '../../../base/entity/sys/user';
import { StaffStaffEntity } from '../../../staff/entity/staff';
import { WecomOrgDeptMapEntity } from '../../../wecomorg/entity/dept_map';
import { loadDeptMapForDealers } from '../../../wecomorg/service/dept_map';
import {
  DictQuerySchema,
  DealerDict,
  ExpertDict,
  ProductDict,
} from '../../open_mall_contract';
import { openError, parseOpenInput, OpenCredential } from '../../open_error';

/** dealer.level 的字典文案（与实体 dict: ['总部','地区','门店'] 对齐） */
const DEALER_LEVELS = ['总部', '地区', '门店'];

/** 默认页大小（契约上限 500） */
const DEFAULT_PAGE_SIZE = 200;

/**
 * 商城开放通道字典服务：dealers / experts / products
 * 排序恒为 (updateTime asc, id asc)，游标平手-break，数据范围恒等于凭据品牌
 */
@Provide()
export class MallOpenDictService extends BaseService {
  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  @InjectEntityModel(WecomOrgDeptMapEntity)
  deptMapEntity: Repository<WecomOrgDeptMapEntity>;

  @InjectEntityModel(BasePersonIdentityEntity)
  personIdentityEntity: Repository<BasePersonIdentityEntity>;

  @InjectEntityModel(StaffStaffEntity)
  staffEntity: Repository<StaffStaffEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  adminEntity: Repository<BaseSysUserEntity>;

  /**
   * 解析字典查询参数（GET query 为字符串，先归一再走契约 schema）
   */
  parseDictQuery(query: Record<string, any>) {
    const raw = {
      updatedSince: query.updatedSince || undefined,
      cursorId:
        query.cursorId !== undefined && query.cursorId !== ''
          ? Number(query.cursorId)
          : undefined,
      pageSize:
        query.pageSize !== undefined && query.pageSize !== ''
          ? Number(query.pageSize)
          : undefined,
    };
    return parseOpenInput(DictQuerySchema, raw);
  }

  /**
   * 游标分页通用段：排序恒定 + 平手-break + pageSize+1 探测 hasMore
   */
  private async paginate<T>(
    qb: SelectQueryBuilder<T>,
    updatedSince?: string,
    cursorId?: number,
    pageSize = DEFAULT_PAGE_SIZE
  ): Promise<{ rows: T[]; hasMore: boolean }> {
    if (updatedSince) {
      // 平手-break：updateTime 相同者以 id 兜底推进游标
      qb.andWhere(
        '(a.updateTime > :cursorTime OR (a.updateTime = :cursorTime AND a.id > :cursorId))',
        { cursorTime: updatedSince, cursorId: cursorId ?? 0 }
      );
    }
    qb.orderBy('a.updateTime', 'ASC').addOrderBy('a.id', 'ASC');
    const rows = await qb.take(pageSize + 1).getMany();
    const hasMore = rows.length > pageSize;
    return { rows: rows.slice(0, pageSize), hasMore };
  }

  /**
   * 品牌白名单过滤段（fail-closed）：'*' = 全部品牌不过滤；空集合恒假（不下发任何行）；
   * 否则 FIND_IN_SET OR 组合——列名固定、值全部参数化，无注入面
   */
  private brandFilter(
    qb: SelectQueryBuilder<any>,
    column: string,
    brandIds: string[]
  ): void {
    if (brandIds?.includes('*')) return;
    if (!brandIds || brandIds.length === 0) {
      qb.andWhere('1 = 0');
      return;
    }
    const params: Record<string, string> = {};
    const conds = brandIds.map((b, i) => {
      params[`b${i}`] = b;
      return `FIND_IN_SET(:b${i}, ${column}) > 0`;
    });
    qb.andWhere(`(${conds.join(' OR ')})`, params);
  }

  /**
   * dealers：按凭据品牌集合过滤（dealer.brandIds 为 simple-array，FIND_IN_SET）；
   * 软删行（isDeleted=1）不下发，删除感知靠 mall 侧全量校对 + status 停用
   */
  async dealers(credential: OpenCredential, query: Record<string, any>) {
    const q = this.parseDictQuery(query);
    const qb = this.dealerDealerEntity
      .createQueryBuilder('a')
      .where('a.isDeleted = 0');
    this.brandFilter(qb, 'a.brandIds', credential.brandIds);
    const { rows, hasMore } = await this.paginate(
      qb,
      q.updatedSince,
      q.cursorId,
      q.pageSize
    );
    // 企微部门 id 映射：按本页 dealerId 一次查询，避免 N+1
    const deptMap = this.deptMapEntity
      ? await loadDeptMapForDealers(
          this.deptMapEntity,
          rows.map(row => Number(row.id))
        )
      : new Map<number, number>();
    return {
      items: rows.map(row => this.mapDealer(row, deptMap.get(Number(row.id)))),
      hasMore,
    };
  }

  /**
   * experts：经所属经销商（dealer_dealer.brandIds）间接过滤品牌；
   * 无归属经销商的美容师无法建立品牌归属，不下发
   */
  async experts(credential: OpenCredential, query: Record<string, any>) {
    const q = this.parseDictQuery(query);
    const qb = this.userExpertEntity
      .createQueryBuilder('a')
      .innerJoin(DealerDealerEntity, 'd', 'd.id = a.dealerId')
      .where('d.isDeleted = 0');
    this.brandFilter(qb, 'd.brandIds', credential.brandIds);
    const { rows, hasMore } = await this.paginate(
      qb,
      q.updatedSince,
      q.cursorId,
      q.pageSize
    );
    // 企微 userid：按本页 personId 批量解析（身份键优先，缺失回落员工行/管理员行）
    const wecomMap = await this.loadExpertWecomMap(rows);
    return {
      items: rows.map(row =>
        this.mapExpert(row, wecomMap.get(Number(row.personId)))
      ),
      hasMore,
    };
  }

  /**
   * 解析一组美容师对应 person 的企微 userid：
   * 优先 base_person_identity(identityType=wecom_userid)，
   * 缺失时回落 staff_staff.qywxUserId（id 升序首个非空）→ base_sys_user.qywxUserId
   * （id 升序首个非空）；无 personId 或均无值则不在 map 中（不猜）。
   */
  private async loadExpertWecomMap(
    rows: UserExpertEntity[]
  ): Promise<Map<number, string>> {
    const map = new Map<number, string>();
    const personIds = Array.from(
      new Set(
        rows
          .map(row => Number(row.personId))
          .filter(id => Number.isFinite(id) && id > 0)
      )
    );
    if (personIds.length === 0) return map;

    const [identities, staffs, admins] = await Promise.all([
      this.personIdentityEntity
        ? this.personIdentityEntity.find({
            where: { identityType: 'wecom_userid', personId: In(personIds) },
          })
        : Promise.resolve([]),
      this.staffEntity
        ? this.staffEntity.find({ where: { personId: In(personIds) } })
        : Promise.resolve([]),
      this.adminEntity
        ? this.adminEntity.find({ where: { personId: In(personIds) } })
        : Promise.resolve([]),
    ]);

    const pick = (rows: any[]) => {
      for (const row of [...rows].sort((a, b) => Number(a.id) - Number(b.id))) {
        const value = String(row?.qywxUserId ?? '').trim();
        if (value) return value;
      }
      return '';
    };
    const identityByPerson = new Map<number, string>();
    for (const it of [...(identities as any[])].sort(
      (a, b) => Number(a.id) - Number(b.id)
    )) {
      const pid = Number(it.personId);
      const value = String(it.identityValue ?? '').trim();
      if (pid > 0 && value && !identityByPerson.has(pid)) {
        identityByPerson.set(pid, value);
      }
    }
    const staffByPerson = new Map<number, any[]>();
    for (const s of (staffs as any[]) || []) {
      const pid = Number(s.personId);
      if (!(pid > 0)) continue;
      if (!staffByPerson.has(pid)) staffByPerson.set(pid, []);
      (staffByPerson.get(pid) as any[]).push(s);
    }
    const adminByPerson = new Map<number, any[]>();
    for (const u of (admins as any[]) || []) {
      const pid = Number(u.personId);
      if (!(pid > 0)) continue;
      if (!adminByPerson.has(pid)) adminByPerson.set(pid, []);
      (adminByPerson.get(pid) as any[]).push(u);
    }
    for (const pid of personIds) {
      const value =
        identityByPerson.get(pid) ||
        pick(staffByPerson.get(pid) || []) ||
        pick(adminByPerson.get(pid) || []);
      if (value) map.set(pid, value);
    }
    return map;
  }

  /**
   * products：按产品品牌集合过滤（'*' 全部 / 空恒假 / 白名单 IN）
   */
  async products(credential: OpenCredential, query: Record<string, any>) {
    const q = this.parseDictQuery(query);
    const qb = this.productProductEntity.createQueryBuilder('a');
    if (credential.brandIds?.includes('*')) {
      // 全部品牌：不加过滤
    } else if (!credential.brandIds || credential.brandIds.length === 0) {
      qb.where('1 = 0');
    } else {
      qb.where('a.brandId IN (:...brandIds)', {
        brandIds: credential.brandIds.map(b => Number(b)),
      });
    }
    const { rows, hasMore } = await this.paginate(
      qb,
      q.updatedSince,
      q.cursorId,
      q.pageSize
    );
    return {
      items: rows.map(row => this.mapProduct(row)),
      hasMore,
    };
  }

  // ============================================
  // 契约形状映射
  // ============================================

  /** 坐标 simple-array（[lat, lng]）安全解析为数值 */
  private parseCoord(value?: string): number | null {
    if (value === undefined || value === null || value === '') return null;
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }

  private mapDealer(row: DealerDealerEntity, wecomDeptId?: number): DealerDict {
    const [lat, lng] = row.coordinates || [];
    return {
      externalId: row.id,
      dealerCode: row.dealerCode ?? null,
      name: row.name,
      level: DEALER_LEVELS[row.level] ?? String(row.level ?? ''),
      brandIds: (row.brandIds || [])
        .map(v => Number(v))
        .filter(v => Number.isFinite(v)),
      isStore: row.isStore === 1,
      parentExternalId: row.parentId ?? null,
      phone: row.phone ?? null,
      contact: row.contact ?? null,
      province: row.province ?? null,
      city: row.city ?? null,
      district: row.district ?? null,
      latitude: this.parseCoord(lat),
      longitude: this.parseCoord(lng),
      status: String(row.status),
      ...(Number.isFinite(Number(wecomDeptId)) && Number(wecomDeptId) > 0
        ? { wecomDeptId: String(Number(wecomDeptId)) }
        : {}),
      updateTime: row.updateTime as unknown as string,
    };
  }

  private mapExpert(row: UserExpertEntity, wecomUserid?: string): ExpertDict {
    return {
      externalId: row.id,
      salerCode: row.salerCode ?? null,
      name: row.name ?? '',
      phone: row.phone ?? null,
      dealerExternalId: row.dealerId ?? null,
      storeName: row.storeName ?? null,
      ...(row.personId ? { personExtId: Number(row.personId) } : {}),
      ...(wecomUserid ? { wecomUserid } : {}),
      status: String(row.status ?? 0),
      updateTime: row.updateTime as unknown as string,
    };
  }

  private mapProduct(row: ProductProductEntity): ProductDict {
    return {
      externalId: row.id,
      catNumber: row.catNumber ?? null,
      productno: row.productno ?? null,
      name: row.name,
      brandId: row.brandId,
      brandName: row.brandName ?? null,
      status: String(row.status),
      price: row.price ?? 0,
      buyPoint: row.buyPoint ?? 0,
      salePoint: row.salePoint ?? 0,
      isEcommerce: row.isEcommerce === 1,
      mainImage: row.mainImage ?? null,
      updateTime: row.updateTime as unknown as string,
    };
  }
}
