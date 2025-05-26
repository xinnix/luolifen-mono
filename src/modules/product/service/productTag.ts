import { Provide, Inject } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, In } from 'typeorm';
import { ProductTagEntity } from '../entity/productTag';
import { Context } from '@midwayjs/koa';

/**
 * 产品标签服务
 */
@Provide()
export class ProductTagService extends BaseService {
  @InjectEntityModel(ProductTagEntity)
  productTagEntity: Repository<ProductTagEntity>;

  @Inject()
  ctx: Context;

  /**
   * 新增标签
   */
  async add(param: any) {
    // 检查标签名称是否已存在
    const existingTag = await this.productTagEntity.findOne({
      where: { name: param.name },
    });

    if (existingTag) {
      throw new Error('标签名称已存在');
    }

    const tag = new ProductTagEntity();
    tag.name = param.name;
    tag.heat = param.heat || 0;
    tag.status = param.status || 1;

    return await this.productTagEntity.save(tag);
  }

  /**
   * 获取标签列表
   */
  async list() {
    return await this.productTagEntity.find({
      where: { status: 1 },
      order: { heat: 'DESC', createTime: 'DESC' },
    });
  }

  /**
   * 增加标签热度
   */
  async increaseHeat(param: { tagIds: number[] }) {
    if (param.tagIds && param.tagIds.length > 0) {
      await this.productTagEntity
        .createQueryBuilder()
        .update()
        .set({ heat: () => 'heat + 1' })
        .where({ id: In(param.tagIds) })
        .execute();
    }
  }

  /**
   * 根据ID获取标签列表
   */
  async getByIds(tagIds: number[]) {
    if (!tagIds || tagIds.length === 0) {
      return [];
    }

    return await this.productTagEntity.find({
      where: { id: In(tagIds) },
    });
  }
}
