import { Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { InventoryTransferEntity } from '../entity/transfer';

/**
 * 出货统计服务
 *
 * 口径:出货方可选(缺省总部 fromDealerId = 1,传 0 = 全部出货方,
 * 传 >0 = 指定经销商),正常 + 调拨(type IN 0,2),
 * 已发出未撤销(transferStartTime 非空 且 status IN (0,1))。
 * 注意:撤销单与暂存单的 transferStartTime 不会置空(实测存量各有十余条),
 * 因此必须显式按状态排除,不能只靠时间字段判断"已出货"。
 *
 * 货品明细存于 productStats JSON(无独立明细表),MySQL JSON_TABLE 无法对
 * 动态 key 的对象展开,故采用"SQL 筛选命中单 → JS 展开 productStats →
 * 内存分页/聚合"。当前量级(命中单数百条、展开行约数百行)下毫秒级;
 * 若未来单量达到数万级,应改为后端聚合(汇总表或逐单 JSON 展开 SQL)。
 */
@Provide()
export class InventoryOutboundStatsService extends BaseService {
  @InjectEntityModel(InventoryTransferEntity)
  transferEntity: Repository<InventoryTransferEntity>;

  /**
   * 出货统计分页
   * @param params.page 页码
   * @param params.size 每页条数(导出时可传大值一次拉全量)
   * @param params.mode 统计模式 order-按单号和货品计(默认) product-按货品总计
   * @param params.brandId 品牌ID(前端默认选中管理员的第一个可管理品牌)
   * @param params.fromDealerId 出货方经销商ID(缺省 1=总部;0=全部出货方;>0=指定经销商)
   * @param params.startTime 出货时间起(YYYY-MM-DD,含当天)
   * @param params.endTime 出货时间止(YYYY-MM-DD,含当天)
   * @param params.catNumber 货号(精确匹配)
   * @param params.transferOrderNumber 出货单号(模糊)
   * @param params.toDealerCode 收货方编号(模糊)
   * @param params.toDealerName 收货方名称(模糊)
   * @param params.province 收货经销商省份(精确匹配,如"福建省")
   */
  async page(params: any) {
    const {
      page = 1,
      size = 20,
      mode = 'order',
      brandId,
      fromDealerId = 1,
      startTime,
      endTime,
      catNumber,
      transferOrderNumber,
      toDealerCode,
      toDealerName,
      province,
    } = params;

    // 纯日期入参补齐时分秒,保证首尾两天完整计入
    const startAt =
      startTime && startTime.length === 10
        ? `${startTime} 00:00:00`
        : startTime;
    const endAt =
      endTime && endTime.length === 10 ? `${endTime} 23:59:59` : endTime;

    // 出货方口径:缺省(undefined/null)=总部;0=全部出货方;>0=指定经销商
    // 注意 setSql 对 0 也会生成条件(condition === 0),须先归一再用布尔判断跳过 0
    const fromDealer = fromDealerId == null ? 1 : Number(fromDealerId);

    // 筛选命中单(口径与明细导出共用 buildOrderQuery,保证单一来源)
    // nativeQuery 不带第二参时自动消费 setSql 累积的 this.sqlParams(框架既定机制)
    const orders = await this.nativeQuery(
      this.buildOrderQuery({
        fromDealer,
        startAt,
        endAt,
        brandId,
        catNumber,
        transferOrderNumber,
        toDealerCode,
        toDealerName,
        province,
      })
    );

    // JS 展开 productStats:行构造(mode=order)与货号聚合(mode=product)
    const rows: any[] = [];
    const productAgg = new Map<string, any>();
    const catSet = new Set<string>();
    let totalQuantity = 0;

    for (const order of orders) {
      // 防御性守卫:旧单 productStats 可能为 NULL/非对象
      const stats =
        order.productStats && typeof order.productStats === 'object'
          ? Object.values(order.productStats)
          : [];

      // 收货方为门店(isStore=1 或 level=门店)时展示其上级经销商(地区代理商);
      // 非门店(地区/总部)不展示,避免把"总部"当上级带出造成噪音
      const isStoreReceiver =
        Number(order.isStore) === 1 || Number(order.level) === 2;
      const parentDealerName = isStoreReceiver
        ? order.parentDealerName || ''
        : '';

      // 无货品明细的单在"按单号和货品计"下仍出一行(数量 0),保证单据可见
      if (stats.length === 0 && mode !== 'product') {
        rows.push({
          transferId: order.id,
          transferOrderNumber: order.transferOrderNumber,
          fromDealerId: order.fromDealerId,
          fromDealerName: order.fromDealerName || '',
          fromDealerCode: order.fromDealerCode || '',
          dealerCode: order.dealerCode || '',
          toDealerName: order.toDealerName,
          parentDealerName,
          province: order.province || '',
          catNumber: '',
          productName: '',
          packedBoxCount: 0,
          unpackedProductCount: 0,
          quantity: 0,
          transferStartTime: order.transferStartTime,
          senderName: order.senderName,
        });
        continue;
      }

      for (const item of stats as any[]) {
        // 与 SQL 的 JSON_SEARCH 精确匹配对齐:筛选货号时其余货号行不计入
        if (catNumber && String(item?.catNumber ?? '') !== String(catNumber)) {
          continue;
        }

        const count = Number(item?.totalProductCount || 0);
        // 总计口径与列表一致:仅累计通过货号过滤的货品
        totalQuantity += count;
        catSet.add(String(item?.catNumber ?? ''));

        if (mode === 'product') {
          const key = String(item?.catNumber ?? '');
          const agg = productAgg.get(key) || {
            catNumber: item?.catNumber ?? '',
            productName: item?.productName ?? '',
            orderCount: 0,
            quantity: 0,
          };
          agg.orderCount += 1;
          agg.quantity += count;
          productAgg.set(key, agg);
        } else {
          rows.push({
            transferId: order.id,
            transferOrderNumber: order.transferOrderNumber,
            fromDealerId: order.fromDealerId,
            fromDealerName: order.fromDealerName || '',
            fromDealerCode: order.fromDealerCode || '',
            dealerCode: order.dealerCode || '',
            toDealerName: order.toDealerName,
            parentDealerName,
            province: order.province || '',
            catNumber: item?.catNumber ?? '',
            productName: item?.productName ?? '',
            packedBoxCount: item?.packedBoxCount ?? 0,
            unpackedProductCount: item?.unpackedProductCount ?? 0,
            quantity: count,
            transferStartTime: order.transferStartTime,
            senderName: order.senderName,
          });
        }
      }
    }

    // 分页前完成全量排序
    let list: any[];
    let total: number;
    if (mode === 'product') {
      list = [...productAgg.values()].sort(
        (a, b) =>
          b.quantity - a.quantity ||
          String(a.catNumber).localeCompare(String(b.catNumber))
      );
      total = list.length;
    } else {
      list = rows;
      total = rows.length;
    }
    list = list.slice((page - 1) * size, page * size);

    return {
      list,
      pagination: {
        page: Number(page),
        size: Number(size),
        total,
      },
      summary: {
        totalQuantity,
        orderCount: orders.length,
        productKinds: catSet.size,
      },
    };
  }

  /**
   * 构造出货单筛选 SQL(统计分页与明细导出共用,保证口径单一来源)
   * SQL 只负责筛选命中单,动态条件一律 setSql 参数化,禁止字符串拼接;
   * includeScanned 时额外带出扫码明细列(仅明细导出用,统计分页不必加重查询)
   * pd:收货经销商的上级(门店 → 地区代理商),仅当收货方为门店时随行带出
   */
  private buildOrderQuery(
    filter: {
      fromDealer: number;
      startAt?: string;
      endAt?: string;
      brandId?: number;
      catNumber?: string;
      transferOrderNumber?: string;
      toDealerCode?: string;
      toDealerName?: string;
      province?: string;
    },
    includeScanned = false
  ) {
    const {
      fromDealer,
      startAt,
      endAt,
      brandId,
      catNumber,
      transferOrderNumber,
      toDealerCode,
      toDealerName,
      province,
    } = filter;
    return `
      SELECT
        a.id,
        a.transferOrderNumber,
        a.fromDealerId,
        /* 历史单/异常数据可能存在 fromDealerName 为空,用关联经销商名称兜底 */
        COALESCE(NULLIF(a.fromDealerName, ''), fd.name) AS fromDealerName,
        fd.dealerCode AS fromDealerCode,
        a.toDealerId,
        a.toDealerName,
        d.dealerCode,
        d.province,
        d.level,
        d.isStore,
        pd.name AS parentDealerName,
        a.senderName,
        a.transferStartTime,
        a.productStats${includeScanned ? ',\n        a.scannedMetadata' : ''}
      FROM inventory_transfer a
      LEFT JOIN dealer_dealer d ON d.id = a.toDealerId
      LEFT JOIN dealer_dealer fd ON fd.id = a.fromDealerId
      LEFT JOIN dealer_dealer pd ON pd.id = d.parentId
      WHERE a.type IN (0, 2)
        AND a.status IN (0, 1)
        AND a.transferStartTime IS NOT NULL
        ${this.setSql(fromDealer > 0, 'AND a.fromDealerId = ?', [fromDealer])}
        ${this.setSql(startAt, 'AND a.transferStartTime >= ?', [startAt])}
        ${this.setSql(endAt, 'AND a.transferStartTime <= ?', [endAt])}
        ${this.setSql(brandId, 'AND a.brandId = ?', [brandId])}
        ${this.setSql(
          catNumber,
          "AND JSON_SEARCH(a.productStats, 'all', ?, NULL, '$.*.catNumber') IS NOT NULL",
          [catNumber]
        )}
        ${this.setSql(transferOrderNumber, 'AND a.transferOrderNumber LIKE ?', [
          `%${transferOrderNumber}%`,
        ])}
        ${this.setSql(toDealerCode, 'AND d.dealerCode LIKE ?', [
          `%${toDealerCode}%`,
        ])}
        ${this.setSql(toDealerName, 'AND a.toDealerName LIKE ?', [
          `%${toDealerName}%`,
        ])}
        ${this.setSql(province, 'AND d.province = ?', [province])}
      ORDER BY a.transferStartTime DESC, a.id DESC
    `;
  }

  /**
   * 出货明细导出(码级展开)
   * 行粒度:一个整箱一行(箱码,数量 = 箱内件数)、一个散件码一行(产品码,
   * 数量 1);拆箱箱条目(防御分支,真实数据无)展开为箱内每码一行。
   * 筛选口径与 page 完全一致(共用 buildOrderQuery),货号筛选落到码级:
   * 混装单只导出匹配货号的行。导出全部命中单不分页;当前量级
   * (命中单数百、展开行数千)毫秒级,若未来达数万行应改流式/分批导出。
   */
  async exportDetail(params: any) {
    const {
      brandId,
      fromDealerId = 1,
      startTime,
      endTime,
      catNumber,
      transferOrderNumber,
      toDealerCode,
      toDealerName,
      province,
    } = params;

    // 与 page 同款入参归一:纯日期补齐时分秒;出货方缺省总部,0=全部
    const startAt =
      startTime && startTime.length === 10
        ? `${startTime} 00:00:00`
        : startTime;
    const endAt =
      endTime && endTime.length === 10 ? `${endTime} 23:59:59` : endTime;
    const fromDealer = fromDealerId == null ? 1 : Number(fromDealerId);

    const orders = await this.nativeQuery(
      this.buildOrderQuery(
        {
          fromDealer,
          startAt,
          endAt,
          brandId,
          catNumber,
          transferOrderNumber,
          toDealerCode,
          toDealerName,
          province,
        },
        true
      )
    );

    // 货号筛选归一为字符串,落到码级过滤(混装单只导匹配货号的行)
    const catFilter =
      catNumber != null && catNumber !== '' ? String(catNumber) : '';

    const rows: any[] = [];
    for (const order of orders) {
      rows.push(...this.expandOrderDetail(order, catFilter));
    }
    return { list: rows, total: rows.length };
  }

  /**
   * scannedMetadata 归一化:json 列正常为数组;历史脏数据可能为 JSON
   * 字符串或 null(与前端 normalizeScannedMetadata 同口径)
   */
  private normalizeScannedList(raw: any): any[] {
    if (!raw) return [];
    let value = raw;
    if (typeof value === 'string') {
      try {
        value = JSON.parse(value);
      } catch {
        return [];
      }
    }
    return Array.isArray(value)
      ? value.filter((e: any) => e && typeof e === 'object')
      : [];
  }

  /**
   * 单张出货单 → 码级明细行(纯函数)
   * 展开语义对齐前端 flattenTransferGoods(transferForAdmin.vue)与服务端
   * processScannedItems(transfer.ts):
   *  - 整箱(含历史缺 status,「非拆箱即整箱」兜底):箱码一行,数量 = 箱内件数
   *  - 拆箱箱(status/packStatus === 2,防御分支,真实数据无):箱内每码一行
   *    数量 1;箱内码快照为空时退化为箱码一行数量 0,让异常可见
   *  - 散件:产品码一行,数量 1
   *  - 单内按码值去重(箱码级 + 箱内码与散件交叉),跨单不合并
   * catNumber 兜底链:条目 → productStats[productId](旧单扫码条目可能缺货号)
   * catFilter 非空时按行级货号过滤,与 SQL JSON_SEARCH 对 productStats 的
   * 匹配同源,兜底后口径一致;返回空数组表示该单在当前筛选下无可导出行
   */
  private expandOrderDetail(order: any, catFilter: string): any[] {
    // 收货方为门店(isStore=1 或 level=门店)时展示其上级经销商,口径与 page 一致
    const isStoreReceiver =
      Number(order.isStore) === 1 || Number(order.level) === 2;
    const base = {
      transferId: order.id,
      transferOrderNumber: order.transferOrderNumber,
      fromDealerId: order.fromDealerId,
      fromDealerName: order.fromDealerName || '',
      fromDealerCode: order.fromDealerCode || '',
      dealerCode: order.dealerCode || '',
      toDealerName: order.toDealerName,
      parentDealerName: isStoreReceiver ? order.parentDealerName || '' : '',
      province: order.province || '',
      transferStartTime: order.transferStartTime,
      senderName: order.senderName,
    };

    const items = this.normalizeScannedList(order.scannedMetadata);
    // 无扫码明细的单:货号筛选下不出行;否则保留一行数量 0,保证单据可见
    if (items.length === 0) {
      return catFilter
        ? []
        : [
            {
              ...base,
              catNumber: '',
              productName: '',
              codeType: '',
              code: '',
              quantity: 0,
            },
          ];
    }

    const stats =
      order.productStats && typeof order.productStats === 'object'
        ? order.productStats
        : {};
    // 货号/名称兜底:条目 → productStats[productId] → 空串(前端展示 '-')
    const resolve = (item: any) => {
      const stat =
        item?.productId != null ? stats[String(item.productId)] : null;
      return {
        catNumber: String(item?.catNumber || stat?.catNumber || ''),
        productName: String(
          item?.productName || stat?.productName || '未知产品'
        ),
      };
    };

    const rows: any[] = [];
    const seen = new Set<string>(); // 单内按码值去重,跨单不合并
    const push = (code: any, quantity: number, codeType: string, item: any) => {
      const codeText = String(code ?? '');
      if (!codeText || seen.has(codeText)) {
        return;
      }
      seen.add(codeText);
      const { catNumber, productName } = resolve(item);
      // 货号筛选落到码级:非匹配货号的行不导出
      if (catFilter && catNumber !== catFilter) {
        return;
      }
      rows.push({
        ...base,
        catNumber,
        productName,
        codeType,
        code: codeText,
        quantity,
      });
    };

    for (const item of items) {
      const codes: string[] = Array.isArray(item.productCodes)
        ? item.productCodes.filter(Boolean)
        : [];
      // 类型别名兼容:内联扫码写 type,OutboundPanel 早期版本写 codeType
      const kind = item.type || item.codeType;
      const isBox = kind === 'box';
      // 数值化比较 status:Excel 导入散件带字符串脏值 status:'loaded'
      const isUnpacked =
        Number(item.status) === 2 || Number(item.packStatus) === 2;

      if (isBox && isUnpacked) {
        // 拆箱:展开为箱内每码一行;拿不到箱内码时退化成箱码一行数量 0
        if (codes.length === 0) {
          push(item.code, 0, '箱码', item);
        } else {
          for (const pc of codes) {
            push(pc, 1, '产品码', item);
          }
        }
      } else if (isBox) {
        // 整箱:箱码一行
        push(item.code, codes.length, '箱码', item);
      } else {
        // 散件产品码
        push(item.code, 1, '产品码', item);
      }
    }

    return rows;
  }

  /**
   * 省份筛选项:出货方收货经销商的省份去重列表(带出货单数)
   * 与统计口径同源(含出货方条件),保证下拉里只出现真实有数据的省份
   * @param params.brandId 品牌ID(可选,与统计页一致)
   * @param params.fromDealerId 出货方经销商ID(缺省 1=总部;0=全部出货方;>0=指定经销商)
   */
  async provinceOptions(params: any) {
    const { brandId, fromDealerId } = params || {};
    // 与 page 同口径:缺省总部,0=全部,>0=指定
    const fromDealer = fromDealerId == null ? 1 : Number(fromDealerId);

    const sql = `
      SELECT
        d.province,
        COUNT(DISTINCT a.id) AS orderCount
      FROM inventory_transfer a
      LEFT JOIN dealer_dealer d ON d.id = a.toDealerId
      WHERE a.type IN (0, 2)
        AND a.status IN (0, 1)
        AND a.transferStartTime IS NOT NULL
        AND d.province IS NOT NULL
        AND d.province <> ''
        ${this.setSql(fromDealer > 0, 'AND a.fromDealerId = ?', [fromDealer])}
        ${this.setSql(brandId, 'AND a.brandId = ?', [brandId])}
      GROUP BY d.province
      ORDER BY orderCount DESC, d.province ASC
    `;
    const rows = await this.nativeQuery(sql);
    return rows;
  }
}
