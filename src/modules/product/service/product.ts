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
    data.buyPoint = Math.floor(data.price * 0.01) || 1;
    data.salePoint = Math.floor(data.price * 0.01) || 1;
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
        status: 1,
        brandId: data.brandId,
        brandName: data.brandName,
        buyPoint: Math.floor(item['售价']) || 1,
        salePoint: Math.floor(item['售价']) || 1,
      };
    });
    try {
      await this.productProductEntity.save(products);
    } catch (e) {
      throw new CoolCommException('导入失败，有商品编码已存在');
    }
  }
}
