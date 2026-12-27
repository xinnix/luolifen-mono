import { Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';
import { UserExpertEntity } from '../../../user/entity/expert';
import { ProductProductEntity } from '../../../product/entity/product';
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
    return {
      items: rows.map(row => this.mapDealer(row)),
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
    return {
      items: rows.map(row => this.mapExpert(row)),
      hasMore,
    };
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

  private mapDealer(row: DealerDealerEntity): DealerDict {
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
      updateTime: row.updateTime as unknown as string,
    };
  }

  private mapExpert(row: UserExpertEntity): ExpertDict {
    return {
      externalId: row.id,
      salerCode: row.salerCode ?? null,
      name: row.name ?? '',
      phone: row.phone ?? null,
      dealerExternalId: row.dealerId ?? null,
      storeName: row.storeName ?? null,
      ...(row.personId ? { personExtId: Number(row.personId) } : {}),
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
