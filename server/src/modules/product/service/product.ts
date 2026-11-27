import { Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Repository } from 'typeorm';
import { ProductProductEntity } from '../entity/product';
import { ProductPointEntity } from '../entity/point';
import { ItemCodeCodeEntity } from '../../itemcode/entity/code';
import { InventoryStockEntity } from '../../inventory/entity/stock';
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

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(InventoryStockEntity)
  inventoryStockEntity: Repository<InventoryStockEntity>;

  @Inject()
  productTagService: ProductTagService;

  async add(data: any) {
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

  /**
   * 删除校验：已有产品码或库存记录关联的产品禁止物理删除
   * （码信息、库存均依赖产品表回查产品名称，产品被删除后扫码不显示产品信息）
   */
  async delete(ids: any) {
    const idList = (Array.isArray(ids) ? ids : [ids])
      .map(Number)
      .filter(Boolean);
    if (idList.length === 0) {
      return;
    }

    const codeCount = await this.itemCodeCodeEntity.count({
      where: { productId: In(idList) },
    });
    if (codeCount > 0) {
      throw new CoolCommException(
        `已有 ${codeCount} 个产品码关联所选产品，无法删除，请改为下架`
      );
    }

    const stockCount = await this.inventoryStockEntity.count({
      where: { productId: In(idList) },
    });
    if (stockCount > 0) {
      throw new CoolCommException(
        `已有 ${stockCount} 条库存记录关联所选产品，无法删除，请改为下架`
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
    const products = data.list.map((item: any) => {
      return {
        name: item['产品名称'],
        price: item['售价'] * 100,
        catNumber: item['商品编码'],
        productno: item['产品条码'],
        buyPoint: item['购买积分'] || 0,
        salePoint: item['销售积分'] || 0,
        // 归一化为 0/1，兼容表格中填数字或字符串的情况
        isEcommerce: this.normalizeIsEcommerce(item['是否电商产品']),
        status: 1,
        brandId: data.brandId,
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

      // 2. 检查数据库中是否已存在该货号
      const existing = await this.productProductEntity.findOne({
        where: { catNumber: p.catNumber },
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
