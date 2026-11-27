import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { BrandBrandEntity } from '../entity/brand';
import { BrandConfEntity } from '../entity/conf';
import { ItemCodeBatchService } from '../../itemcode/service/batch';

/**
 * 品牌
 */
@Provide()
export class BrandBrandService extends BaseService {
  @InjectEntityModel(BrandBrandEntity)
  brandBrandEntity: Repository<BrandBrandEntity>;

  @InjectEntityModel(BrandConfEntity)
  brandConfEntity: Repository<BrandConfEntity>;

  @Inject()
  itemCodeBatchService: ItemCodeBatchService;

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

  //验真页品牌墙：启用品牌的 logo 清单（免登录，仅暴露展示字段），按 sortOrder 升序展示
  async listLogos() {
    return await this.brandBrandEntity.find({
      select: ['id', 'name', 'logo'],
      where: { isDeleted: 0, status: 1 },
      order: { sortOrder: 'ASC', id: 'ASC' },
    });
  }

  //根据码值（密文）推断品牌：解密成功说明码格式合法，
  //码值 = 品牌 codePrefix + 序列 + 校验位，按前缀最长匹配启用品牌；
  //解密失败或无匹配品牌时返回 null（前端转用户记忆/手选兜底）
  async findByCode(code: string) {
    if (!code) return null;
    let decryptedCode: string;
    try {
      decryptedCode = this.itemCodeBatchService.decryptCode(code);
    } catch (e) {
      return null;
    }
    if (!decryptedCode) return null;
    //启用品牌量级小，全量取回内存做最长前缀匹配（前缀可能互为前缀，如 L 与 LLF）；
    //按 sortOrder 升序取回，同长前缀并列时取排序靠前的品牌
    const brands = await this.brandBrandEntity.find({
      select: ['id', 'name', 'logo'],
      where: { isDeleted: 0, status: 1 },
      order: { sortOrder: 'ASC', id: 'ASC' },
    });
    const matched = brands
      .filter((b) => b.codePrefix && decryptedCode.startsWith(b.codePrefix))
      .sort((a, b) => b.codePrefix.length - a.codePrefix.length)[0];
    return matched || null;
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
