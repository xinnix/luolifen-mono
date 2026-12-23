import { Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Repository } from 'typeorm';
import { ProductProductEntity } from '../entity/product';
import { ProductPointEntity } from '../entity/point';
import { ItemCodeCodeEntity } from '../../itemcode/entity/code';
import { ItemCodeBatchEntity } from '../../itemcode/entity/batch';
import { ItemCodePackLogEntity } from '../../itemcode/entity/packlog';
import { ItemCodeProductBatchEntity } from '../../itemcode/entity/productbatch';
import { ItemCodeVerifyFlowEntity } from '../../itemcode/entity/verify_flow';
import { ItemCodeVerifyLogEntity } from '../../itemcode/entity/verifylog';
import { InventoryStockEntity } from '../../inventory/entity/stock';
import { InventoryAdjustEntity } from '../../inventory/entity/adjust';
import { InventorySoldRecordsEntity } from '../../inventory/entity/soldRecords';
import { InventoryReturnRecordsEntity } from '../../inventory/entity/returnRecords';
import { UserGuidePerformanceRecordEntity } from '../../user/entity/guidePerformanceRecord';
import { ProductTagService } from './productTag';

/**
 * 产品信息
 */
@Provide()
export class ProductProductService extends BaseService {
  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  @InjectEntityModel(ProductPointEntity)
  productPointEntity: Repository<ProductPointEntity>;

  @Inject()
  productTagService: ProductTagService;

  /**
   * 归一化货号：去除首尾空白（空格、制表符、换行、全角空格等）
   */
  private normalizeCatNumber(value: any): string {
    if (value === undefined || value === null) return '';
    return String(value).trim();
  }

  /**
   * 校验货号：非空 + 同品牌内不与已有产品重复（trim 后按字符串相等比较）
   * @param catNumber 已归一化的货号
   * @param brandId 品牌ID（同品牌唯一；跨品牌允许同货号）
   * @param excludeIds 更新场景需要排除的自身产品 ID
   */
  private async assertCatNumberValid(
    catNumber: string,
    brandId: any,
    excludeIds: number[] = []
  ) {
    if (!catNumber) {
      throw new CoolCommException('货号不能为空');
    }
    const brandIdNum = Number(brandId);
    if (!brandId || !Number.isFinite(brandIdNum) || brandIdNum <= 0) {
      throw new CoolCommException('品牌不能为空');
    }
    const existing = await this.productProductEntity.findOne({
      where: { catNumber, brandId: brandIdNum },
    });
    if (existing && !excludeIds.includes(Number(existing.id))) {
      throw new CoolCommException(
        `当前品牌下货号「${catNumber}」已存在（产品ID：${existing.id}，产品名称：${existing.name}），不能重复创建`
      );
    }
  }

  async add(data: any) {
    const list = Array.isArray(data) ? data : [data];
    // 批次内与库内双向查重（按 品牌ID + 货号）
    const seen = new Set<string>();
    for (const item of list) {
      item.catNumber = this.normalizeCatNumber(item.catNumber);
      const key = `${Number(item.brandId)}::${item.catNumber}`;
      if (seen.has(key)) {
        throw new CoolCommException(
          `货号「${item.catNumber}」在提交的数据中重复`
        );
      }
      await this.assertCatNumberValid(item.catNumber, item.brandId);
      seen.add(key);
    }

    const product = await this.productProductEntity.save(data);

    // //创建积分规则
    // await this.productPointEntity.insert({
    //   productId: product.id,
    //   brandId: product.brandId,
    //   point: Math.floor(product.price * 0.01) || 1,
    //   salePoint: Math.floor(product.price * 0.01) || 1,
    //   status: 1,
    // });
    return product;
  }

  async update(param: any) {
    const list = Array.isArray(param) ? param : [param];
    for (const item of list) {
      if (item.catNumber !== undefined || item.brandId !== undefined) {
        const id = Number(item.id) || 0;
        const current = id
          ? await this.productProductEntity.findOne({ where: { id } })
          : null;
        const catNumber = this.normalizeCatNumber(
          item.catNumber !== undefined ? item.catNumber : current?.catNumber
        );
        const brandId =
          item.brandId !== undefined ? item.brandId : current?.brandId;
        // 货号和品牌均未变化时不查重，避免历史重复数据仅改其他字段时被拦截
        const changed =
          !current ||
          this.normalizeCatNumber(current.catNumber) !== catNumber ||
          Number(current.brandId) !== Number(brandId);
        if (item.catNumber !== undefined) item.catNumber = catNumber;
        if (changed) {
          await this.assertCatNumberValid(catNumber, brandId, id ? [id] : []);
        }
      }
    }
    return super.update(param);
  }

  /**
   * 删除校验：存在任何业务关联数据的产品禁止物理删除
   * （码信息、库存、调拨、收箱、验真、销售、业绩等均依赖产品表回查产品信息，
   *  产品被删除后会产生孤儿数据/无法显示产品信息），提示用户改为下架。
   */
  async delete(ids: any) {
    const idList = (Array.isArray(ids) ? ids : [ids])
      .map(Number)
      .filter(Boolean);
    if (idList.length === 0) {
      return;
    }

    const manager = this.productProductEntity.manager;
    const repoCount = (entity: any) =>
      manager.getRepository(entity).count({
        where: { productId: In(idList) },
      });

    // 有实体类的关联表：按 productId 统计
    const entityChecks: Array<{ label: string; entity: any }> = [
      { label: '产品码', entity: ItemCodeCodeEntity },
      { label: '码生成批次', entity: ItemCodeBatchEntity },
      { label: '产品批次', entity: ItemCodeProductBatchEntity },
      { label: '收箱日志', entity: ItemCodePackLogEntity },
      { label: '验真流水', entity: ItemCodeVerifyFlowEntity },
      { label: '验真记录', entity: ItemCodeVerifyLogEntity },
      { label: '库存记录', entity: InventoryStockEntity },
      { label: '库存调整记录', entity: InventoryAdjustEntity },
      { label: '售出记录', entity: InventorySoldRecordsEntity },
      { label: '退货记录', entity: InventoryReturnRecordsEntity },
      { label: '美导业绩记录', entity: UserGuidePerformanceRecordEntity },
      { label: '积分规则', entity: ProductPointEntity },
    ];

    const records: Array<{ label: string; count: number }> = [];
    for (const item of entityChecks) {
      const count = await repoCount(item.entity);
      if (count > 0) records.push({ label: item.label, count });
    }

    // 无实体类的历史表：参数化统计，表不存在时忽略
    const legacyTables: Array<[string, string]> = [
      ['库存流水', 'inventory_stock_log'],
      ['销售记录', 'inventory_sale_records'],
      ['积分记录', 'points_record'],
      ['积分订单', 'points_order'],
      ['积分产品关联', 'points_product_points'],
    ];
    const idPlaceholders = idList.map(() => '?').join(',');
    for (const [label, table] of legacyTables) {
      try {
        const rows = await manager.query(
          `SELECT COUNT(*) AS n FROM \`${table}\` WHERE productId IN (${idPlaceholders})`,
          idList
        );
        const count = Number(rows?.[0]?.n || 0);
        if (count > 0) records.push({ label, count });
      } catch (e) {
        // 表不存在（不同环境差异）则跳过
      }
    }

    // 转运单：scannedMetadata 明细中的 productId 或 productStats 的统计键
    try {
      const strPlaceholders = idList.map(() => '?').join(',');
      const rows = await manager.query(
        `SELECT COUNT(DISTINCT t.id) AS n
         FROM inventory_transfer t
         WHERE JSON_OVERLAPS(
                 JSON_EXTRACT(t.scannedMetadata, '$[*].productId'),
                 JSON_ARRAY(${idPlaceholders})
               )
            OR JSON_OVERLAPS(
                 JSON_KEYS(COALESCE(t.productStats, JSON_OBJECT())),
                 JSON_ARRAY(${strPlaceholders})
               )`,
        [...idList, ...idList.map(String)]
      );
      const count = Number(rows?.[0]?.n || 0);
      if (count > 0) records.push({ label: '转运单', count });
    } catch (e) {
      // 忽略：不影响主流程
    }

    if (records.length > 0) {
      const detail = records
        .map(item => `${item.label} ${item.count} 条`)
        .join('、');
      throw new CoolCommException(
        `所选产品存在关联数据（${detail}），无法删除，请改为下架`
      );
    }

    return super.delete(ids);
  }

  async info(id: any) {
    const product = await this.productProductEntity.findOne({
      where: { id: Number(id) },
    });

    if (product && product.tags) {
      // 如果tags是数组，直接返回；如果是字符串，尝试解析
      if (typeof product.tags === 'string') {
        try {
          product.tags = JSON.parse(product.tags);
        } catch (e) {
          product.tags = [];
        }
      }
    }

    return product;
  }

  /**
   * 归一化"是否电商产品"的值，兼容 Excel 中以数字、字符串、布尔等不同形式填写的值
   * 1/'1'/'是'/true → 1，0/'0'/'否'/false/空 → 0
   */
  private normalizeIsEcommerce(value: any): number {
    if (value === undefined || value === null || value === '') return 0;
    if (typeof value === 'number') return value === 0 ? 0 : 1;
    if (typeof value === 'boolean') return value ? 1 : 0;
    const s = String(value).trim().toLowerCase();
    if (['1', '0', 'true', 'false', '是', '否', 'yes', 'no', 'y', 'n'].includes(s)) {
      return ['1', 'true', '是', 'yes', 'y'].includes(s) ? 1 : 0;
    }
    // 其他任意非空值视为"是"(1)
    return 1;
  }

  async import(data: any) {
    const brandId = Number(data.brandId);
    if (!data.brandId || !Number.isFinite(brandId) || brandId <= 0) {
      throw new CoolCommException('品牌不能为空');
    }
    const products = data.list.map((item: any) => {
      return {
        name: item['产品名称'],
        price: item['售价'] * 100,
        // 货号去除首尾空白/空行，避免带空格录入
        catNumber: this.normalizeCatNumber(item['商品编码']),
        productno: item['产品条码'],
        buyPoint: item['购买积分'] || 0,
        salePoint: item['销售积分'] || 0,
        // 归一化为 0/1，兼容表格中填数字或字符串的情况
        isEcommerce: this.normalizeIsEcommerce(item['是否电商产品']),
        status: 1,
        brandId,
        brandName: data.brandName,
      };
    });

    const successList: any[] = [];
    const failList: { row: number; name: string; catNumber: string; reason: string }[] = [];
    const seenCatNumbers = new Set<string>();
    // 新增条数 / 覆盖条数
    let addCount = 0;
    let updateCount = 0;

    for (let i = 0; i < products.length; i++) {
      const p = products[i];
      const rowNumber = i + 2; // Excel 第1行是表头，数据从第2行开始

      // 0. 货号不能为空（避免空货号误匹配历史空货号产品）
      if (!p.catNumber) {
        failList.push({
          row: rowNumber,
          name: p.name,
          catNumber: p.catNumber,
          reason: '货号不能为空',
        });
        continue;
      }

      // 1. 检查导入批次内重复（同一文件中重复，无法判定以哪行覆盖，按失败处理）
      if (seenCatNumbers.has(p.catNumber)) {
        failList.push({
          row: rowNumber,
          name: p.name,
          catNumber: p.catNumber,
          reason: '导入文件中存在重复的货号',
        });
        continue;
      }

      // 2. 检查当前品牌下数据库中是否已存在该货号（跨品牌同货号允许）
      const existing = await this.productProductEntity.findOne({
        where: { catNumber: p.catNumber, brandId },
      });

      if (existing) {
        // 已存在 → 覆盖：保留已有 id 及未由 Excel 提供的字段（如 status、主图、详情图等），
        // 仅更新导入列对应的字段内容
        try {
          await this.productProductEntity.save({
            ...existing,
            name: p.name,
            price: p.price,
            productno: p.productno,
            buyPoint: p.buyPoint,
            salePoint: p.salePoint,
            isEcommerce: p.isEcommerce,
            brandId: p.brandId,
            brandName: p.brandName,
          });
          seenCatNumbers.add(p.catNumber);
          updateCount++;
          successList.push(p);
        } catch (e: any) {
          failList.push({
            row: rowNumber,
            name: p.name,
            catNumber: p.catNumber,
            reason: '覆盖失败：' + (e.message || '保存失败'),
          });
        }
        continue;
      }

      // 3. 不存在 → 新增产品
      try {
        await this.productProductEntity.save(p);
        seenCatNumbers.add(p.catNumber);
        addCount++;
        successList.push(p);
      } catch (e: any) {
        failList.push({
          row: rowNumber,
          name: p.name,
          catNumber: p.catNumber,
          reason: e.message || '保存失败',
        });
      }
    }

    return {
      successCount: successList.length,
      addCount,
      updateCount,
      failCount: failList.length,
      failList,
    };
  }
}
