import { Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ProductProductEntity } from '../entity/product';
import { ProductPointEntity } from '../entity/point';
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

  async import(data: any) {
    const products = data.list.map((item: any) => {
      return {
        name: item['产品名称'],
        price: item['售价'] * 100,
        catNumber: item['商品编码'],
        productno: item['产品条码'],
        buyPoint: item['购买积分'] || 0,
        salePoint: item['销售积分'] || 0,
        status: 1,
        brandId: data.brandId,
        brandName: data.brandName,
      };
    });

    const successList: any[] = [];
    const failList: { row: number; name: string; catNumber: string; reason: string }[] = [];
    const seenCatNumbers = new Set<string>();

    for (let i = 0; i < products.length; i++) {
      const p = products[i];
      const rowNumber = i + 2; // Excel 第1行是表头，数据从第2行开始

      // 1. 检查导入批次内重复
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
        failList.push({
          row: rowNumber,
          name: p.name,
          catNumber: p.catNumber,
          reason: '货号已存在于系统中',
        });
        continue;
      }

      // 3. 保存产品
      try {
        await this.productProductEntity.save(p);
        seenCatNumbers.add(p.catNumber);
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
      failCount: failList.length,
      failList,
    };
  }
}
