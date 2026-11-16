import { Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { InventoryTransferEntity } from '../entity/transfer';

/**
 * 退货统计服务(各级经销商退到总部)
 *
 * 口径:退到总部(toDealerId = 1)的退货单(type = 1)。
 * 默认只计已完成(status = 1,货已确认入总部库);可筛选查看流转中(0)/
 * 已撤销(3),'all' 表示除暂存(2)外的全部状态。
 * 注意两点(实测存量踩坑,见 outboundStats 同款注释):
 * 1. 已撤销的快捷退货单 transferConfirmTime 不会清空(revokeQuickReturn
 *    只更新 status/revoke 三字段),因此不能用 transferConfirmTime IS NOT NULL
 *    代替按状态过滤"已到总部";
 * 2. 撤销单/暂存单的 transferStartTime 不会置空,必须显式按状态排除。
 *
 * 货品明细存于 productStats JSON(无独立明细表),MySQL JSON_TABLE 无法对
 * 动态 key 的对象展开,故采用"SQL 筛选命中单 → JS 展开 productStats →
 * 内存分页/聚合"(与 outboundStats 同款)。当前量级下毫秒级;若未来单量
 * 达到数万级,应改为后端聚合(汇总表或逐单 JSON 展开 SQL)。
 */
@Provide()
export class InventoryReturnStatsService extends BaseService {
  @InjectEntityModel(InventoryTransferEntity)
  transferEntity: Repository<InventoryTransferEntity>;

  /**
   * 退货统计分页
   * @param params.page 页码
   * @param params.size 每页条数(导出时可传大值一次拉全量)
   * @param params.mode 统计模式 order-按单号和货品计(默认) product-按货品总计
   * @param params.brandId 品牌ID(前端默认选中管理员的第一个可管理品牌)
   * @param params.startTime 退货时间起(YYYY-MM-DD,含当天)
   * @param params.endTime 退货时间止(YYYY-MM-DD,含当天)
   *   时间锚:已完成/已撤销单取货到总部的确认时间 transferConfirmTime;
   *   流转中单无确认时间,回退按出库时间 transferStartTime 筛选与排序
   *   (COALESCE 兜底,否则叠加日期条件会把在途单静默排除)。
   * @param params.catNumber 货号(精确匹配)
   * @param params.transferOrderNumber 退货单号(模糊)
   * @param params.fromDealerCode 退货方编号(模糊)
   * @param params.fromDealerName 退货方名称(模糊)
   * @param params.fromDealerLevel 退货方层级(1-地区 2-门店)
   * @param params.isQuickReturn 退货方式(0-手动退货 1-快捷退货)
   * @param params.status 状态(默认 1-已完成;0-流转中 3-已撤销;'all'-除暂存外全部)
   */
  async page(params: any) {
    const {
      page = 1,
      size = 20,
      mode = 'order',
      brandId,
      startTime,
      endTime,
      catNumber,
      transferOrderNumber,
      fromDealerCode,
      fromDealerName,
      fromDealerLevel,
      isQuickReturn,
      status,
    } = params;

    // 纯日期入参补齐时分秒,保证首尾两天完整计入
    const startAt =
      startTime && startTime.length === 10
        ? `${startTime} 00:00:00`
        : startTime;
    const endAt =
      endTime && endTime.length === 10 ? `${endTime} 23:59:59` : endTime;

    // 状态筛选:白名单内插值(无外部输入拼接,无注入风险),暂存(2)一律排除
    let statusWhere = 'AND a.status = 1';
    if (status === 'all') {
      statusWhere = 'AND a.status IN (0, 1, 3)';
    } else {
      const n = Number(status);
      if (n === 0 || n === 3) {
        statusWhere = `AND a.status = ${n}`;
      }
    }

    // SQL 只负责筛选命中单(动态条件一律 setSql 参数化,禁止字符串拼接)
    const sql = `
      SELECT
        a.id,
        a.transferOrderNumber,
        a.fromDealerId,
        a.fromDealerName,
        f.dealerCode,
        f.level AS fromDealerLevel,
        a.isQuickReturn,
        a.status,
        a.exceptionStatus,
        a.senderName,
        a.transferStartTime,
        a.transferConfirmTime,
        a.brandId,
        a.brandName,
        a.productStats,
        a.remark
      FROM inventory_transfer a
      LEFT JOIN dealer_dealer f ON f.id = a.fromDealerId AND f.isDeleted = 0
      WHERE a.toDealerId = 1
        AND a.type = 1
        AND a.status IN (0, 1, 3)
        AND a.transferStartTime IS NOT NULL
        ${statusWhere}
        ${this.setSql(
          startAt,
          'AND COALESCE(a.transferConfirmTime, a.transferStartTime) >= ?',
          [startAt]
        )}
        ${this.setSql(
          endAt,
          'AND COALESCE(a.transferConfirmTime, a.transferStartTime) <= ?',
          [endAt]
        )}
        ${this.setSql(brandId, 'AND a.brandId = ?', [brandId])}
        ${this.setSql(
          catNumber,
          "AND JSON_SEARCH(a.productStats, 'all', ?, NULL, '$.*.catNumber') IS NOT NULL",
          [catNumber]
        )}
        ${this.setSql(transferOrderNumber, 'AND a.transferOrderNumber LIKE ?', [
          `%${transferOrderNumber}%`,
        ])}
        ${this.setSql(fromDealerCode, 'AND f.dealerCode LIKE ?', [
          `%${fromDealerCode}%`,
        ])}
        ${this.setSql(fromDealerName, 'AND a.fromDealerName LIKE ?', [
          `%${fromDealerName}%`,
        ])}
        ${this.setSql(fromDealerLevel, 'AND f.level = ?', [fromDealerLevel])}
        ${this.setSql(isQuickReturn, 'AND a.isQuickReturn = ?', [
          isQuickReturn,
        ])}
      ORDER BY
        COALESCE(a.transferConfirmTime, a.transferStartTime) DESC,
        a.id DESC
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

      // 单据公共字段(order 模式每行携带)
      const base = {
        transferId: order.id,
        transferOrderNumber: order.transferOrderNumber,
        dealerCode: order.dealerCode || '',
        fromDealerName: order.fromDealerName,
        fromDealerLevel: order.fromDealerLevel ?? null,
        brandName: order.brandName || '',
        isQuickReturn: order.isQuickReturn,
        status: order.status,
        exceptionStatus: order.exceptionStatus,
        senderName: order.senderName,
        transferConfirmTime: order.transferConfirmTime,
        transferStartTime: order.transferStartTime,
        remark: order.remark || '',
      };

      // 无货品明细的单在"按单号和货品计"下仍出一行(数量 0),保证单据可见
      if (stats.length === 0 && mode !== 'product') {
        rows.push({
          ...base,
          catNumber: '',
          productName: '',
          packedBoxCount: 0,
          unpackedProductCount: 0,
          quantity: 0,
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
            ...base,
            catNumber: item?.catNumber ?? '',
            productName: item?.productName ?? '',
            packedBoxCount: item?.packedBoxCount ?? 0,
            unpackedProductCount: item?.unpackedProductCount ?? 0,
            quantity: count,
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
}
