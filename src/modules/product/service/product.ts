import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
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
    // 处理标签关联
    if (data.tagIds && data.tagIds.length > 0) {
      const tags = await this.productTagService.getByIds(data.tagIds);
      data.tags = tags.map((tag: any) => tag.name);
      // 增加标签热度
      await this.productTagService.increaseHeat({ tagIds: data.tagIds });
    }

    const product = await this.productProductEntity.save(data);

    //创建积分规则
    await this.productPointEntity.insert({
      productId: product.id,
      brandId: product.brandId,
      point: 0,
      salePoint: 0,
      status: 1,
    });
    return product;
  }

  async update(data: any) {
    // 处理标签关联
    if (data.tagIds && data.tagIds.length > 0) {
      const tags = await this.productTagService.getByIds(data.tagIds);
      data.tags = tags.map((tag: any) => tag.name);
      // 增加标签热度
      await this.productTagService.increaseHeat({ tagIds: data.tagIds });
    } else {
      data.tags = [];
    }

    return await this.productProductEntity.save(data);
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
}
