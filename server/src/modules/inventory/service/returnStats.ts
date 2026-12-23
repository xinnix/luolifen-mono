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

    // 筛选命中单(口径与明细导出共用 buildOrderQuery,保证单一来源)
    // nativeQuery 不带第二参时自动消费 setSql 累积的 this.sqlParams(框架既定机制)
    const orders = await this.nativeQuery(
      this.buildOrderQuery({
        status,
        startAt,
        endAt,
        brandId,
        catNumber,
        transferOrderNumber,
        fromDealerCode,
        fromDealerName,
        fromDealerLevel,
        isQuickReturn,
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

  /**
   * 构造退货单筛选 SQL(统计分页与明细导出共用,保证口径单一来源)
   * SQL 只负责筛选命中单,动态条件一律 setSql 参数化,禁止字符串拼接;
   * includeScanned 时额外带出扫码明细列(仅明细导出用,统计分页不必加重查询)
   */
  private buildOrderQuery(
    filter: {
      status?: number | string;
      startAt?: string;
      endAt?: string;
      brandId?: number;
      catNumber?: string;
      transferOrderNumber?: string;
      fromDealerCode?: string;
      fromDealerName?: string;
      fromDealerLevel?: number;
      isQuickReturn?: number;
    },
    includeScanned = false
  ) {
    const {
      status,
      startAt,
      endAt,
      brandId,
      catNumber,
      transferOrderNumber,
      fromDealerCode,
      fromDealerName,
      fromDealerLevel,
      isQuickReturn,
    } = filter;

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

    return `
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
        a.remark${includeScanned ? ',\n        a.scannedMetadata' : ''}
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
  }

  /**
   * 退货明细导出(码级展开)
   * 行粒度:一个整箱一行(箱码,数量 = 箱内件数)、一个散件码一行(产品码,
   * 数量 1);拆箱箱条目(防御分支,真实数据无)展开为箱内每码一行。
   * 筛选口径与 page 完全一致(共用 buildOrderQuery),货号筛选落到码级:
   * 混装单只导出匹配货号的行。导出全部命中单不分页;当前量级
   * (命中单数百、展开行数千)毫秒级,若未来达数万行应改流式/分批导出。
   */
  async exportDetail(params: any) {
    const {
      startTime,
      endTime,
      brandId,
      catNumber,
      transferOrderNumber,
      fromDealerCode,
      fromDealerName,
      fromDealerLevel,
      isQuickReturn,
      status,
    } = params;

    // 与 page 同款入参归一:纯日期补齐时分秒
    const startAt =
      startTime && startTime.length === 10
        ? `${startTime} 00:00:00`
        : startTime;
    const endAt =
      endTime && endTime.length === 10 ? `${endTime} 23:59:59` : endTime;

    const orders = await this.nativeQuery(
      this.buildOrderQuery(
        {
          status,
          startAt,
          endAt,
          brandId,
          catNumber,
          transferOrderNumber,
          fromDealerCode,
          fromDealerName,
          fromDealerLevel,
          isQuickReturn,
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
   * 字符串或 null(与 outboundStats 同口径)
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
   * 单张退货单 → 码级明细行(纯函数,展开语义与 outboundStats.expandOrderDetail 一致)
   *  - 整箱(含历史缺 status,「非拆箱即整箱」兜底):箱码一行,数量 = 箱内件数
   *  - 拆箱箱(status/packStatus === 2,防御分支,真实数据无):箱内每码一行
   *    数量 1;箱内码快照为空时退化为箱码一行数量 0,让异常可见
   *  - 散件:产品码一行,数量 1
   *  - 单内按码值去重(箱码级 + 箱内码与散件交叉),跨单不合并
   *  - 无扫码明细的单:货号筛选下不出行;否则保留一行数量 0,保证单据可见
   */
  private expandOrderDetail(order: any, catFilter: string): any[] {
    const base = {
      transferId: order.id,
      transferOrderNumber: order.transferOrderNumber,
      dealerCode: order.dealerCode || '',
      fromDealerName: order.fromDealerName || '',
      fromDealerLevel: order.fromDealerLevel ?? null,
      brandName: order.brandName || '',
      isQuickReturn: order.isQuickReturn,
      status: order.status,
      transferConfirmTime: order.transferConfirmTime,
      transferStartTime: order.transferStartTime,
      senderName: order.senderName,
    };

    const items = this.normalizeScannedList(order.scannedMetadata);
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
        if (codes.length === 0) {
          push(item.code, 0, '箱码', item);
        } else {
          for (const pc of codes) {
            push(pc, 1, '产品码', item);
          }
        }
      } else if (isBox) {
        push(item.code, codes.length, '箱码', item);
      } else {
        push(item.code, 1, '产品码', item);
      }
    }

    return rows;
  }
}
