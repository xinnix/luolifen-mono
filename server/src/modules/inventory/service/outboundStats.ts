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
   * @param params.toDealerCode 收货人编号(模糊)
   * @param params.toDealerName 收货人名称(模糊)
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

    // SQL 只负责筛选命中单(动态条件一律 setSql 参数化,禁止字符串拼接)
    // pd:收货经销商的上级(门店 → 地区代理商),仅当收货方为门店时随行带出
    const sql = `
      SELECT
        a.id,
        a.transferOrderNumber,
        a.fromDealerId,
        a.fromDealerName,
        a.toDealerId,
        a.toDealerName,
        d.dealerCode,
        d.province,
        d.level,
        d.isStore,
        pd.name AS parentDealerName,
        a.senderName,
        a.transferStartTime,
        a.productStats
      FROM inventory_transfer a
      LEFT JOIN dealer_dealer d ON d.id = a.toDealerId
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
    // 次序键 id 保证同秒单据排序稳定;展开后 order 模式保持单序
    // nativeQuery 不带第二参时自动消费 setSql 累积的 this.sqlParams(框架既定机制)
    const orders = await this.nativeQuery(sql);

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
