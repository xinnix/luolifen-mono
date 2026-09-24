import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { BrandBrandEntity } from '../entity/brand';
import { BrandConfEntity } from '../entity/conf';

/**
 * 品牌
 */
@Provide()
export class BrandBrandService extends BaseService {
  @InjectEntityModel(BrandBrandEntity)
  brandBrandEntity: Repository<BrandBrandEntity>;

  @InjectEntityModel(BrandConfEntity)
  brandConfEntity: Repository<BrandConfEntity>;

  /**
   * 新增品牌并自动创建品牌配置
   */
  async add(data: any) {
    // 1. 新增品牌
    const brand = await this.brandBrandEntity.save(data);
    // 2. 新增品牌配置，brandId 绑定新建品牌
    const conf = new BrandConfEntity();
    conf.brandId = brand.id;
    await this.brandConfEntity.save(conf);
    return brand;
  }

  //删除
  async delete(id: number) {
    await this.brandBrandEntity.update(id, { isDeleted: 1 });
    await this.brandConfEntity.update({ brandId: id }, { isDeleted: 1 });
  }

  //根据码值前缀获取品牌
  async findByCodePrefix(codePrefix: string) {
    return await this.brandBrandEntity.findOne({
      where: { codePrefix, isDeleted: 0, status: 1 },
    });
  }

  //验真页品牌墙：启用品牌的 logo 清单（免登录，仅暴露展示字段）
  async listLogos() {
    return await this.brandBrandEntity.find({
      select: ['id', 'name', 'logo'],
      where: { isDeleted: 0, status: 1 },
      order: { id: 'ASC' },
    });
  }

  //根据小程序 appId 获取品牌 id
  async getBrandId(appId: string) {
    const brandConf = await this.brandConfEntity.findOne({
      where: { appId },
    });
    return brandConf?.brandId;
  }

  //根据小程序 appId 获取品牌
  async findByAppId(appId: string) {
    const brandId = await this.getBrandId(appId);
    if (!brandId) return null;
    return await this.brandBrandEntity.findOneBy({ id: brandId });
  }
}
