import { Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ItemCodeCodeEntity } from '../entity/code';
import axios from 'axios';
import { ProductProductEntity } from '../../product/entity/product';
import { MockProductionDataDTO } from '../controller/admin/code';
import { CodeRelationItemDTO, CodeRelationRequestDTO } from '../dto/code';
import * as moment from 'moment';

/**
 * 码信息
 */
@Provide()
export class ItemCodeCodeService extends BaseService {
  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  async getInfoByCode(code: string) {
    if (code) {
      const codeInfo = await this.itemCodeCodeEntity.findOne({
        where: { codeValue: code },
      });

      if (!codeInfo) {
        throw new CoolCommException('未找到该码信息');
      }

      // 获取关联的产品信息
      let productInfo = null;
      if (codeInfo.productId) {
        productInfo = await this.productProductEntity.findOne({
          where: { id: codeInfo.productId },
        });
      }

      return {
        ...codeInfo,
        codeType: codeInfo.type,
        productName: productInfo?.name,
        spec: productInfo?.spec,
        batchNo: productInfo?.batchNo,
      };
    }
  }

  /**
   * 获取未使用的码
   * @param count 需要的数量
   * @param type 码类型 product-产品码 box-箱码
   */
  public async getUnusedCodes(
    count: number,
    productNo: string
  ): Promise<string[]> {
    // 先找到产品码
    const product = await this.productProductEntity.findOne({
      where: {
        productno: productNo,
      },
    });
    if (!product) {
      throw new CoolCommException('未找到该产品');
    }

    const codes = await this.itemCodeCodeEntity.find({
      where: {
        brandId: product.brandId,
        status: 0, // 未使用状态
      },
      select: ['codeValue'],
      take: count,
    });

    return codes.map(code => code.codeValue);
  }
}
