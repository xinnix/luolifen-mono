import { Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { ItemCodeCodeEntity } from '../entity/code';
import { ProductProductEntity } from '../../product/entity/product';
import {
  BatchCheckRequestDTO,
  BatchCheckResponseDTO,
  BatchCheckResultItemDTO,
} from '../dto/code';
import { ItemCodePackLogEntity } from '../entity/packlog';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
/**
 * 码信息
 */
@Provide()
export class ItemCodeCodeService extends BaseService {
  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  @InjectEntityModel(ItemCodePackLogEntity)
  itemCodePacklogEntity: Repository<ItemCodePackLogEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  async getInfoByCode(code: string, source?: string, operatorId?: number) {
    if (code) {
      let codeInfo = await this.itemCodeCodeEntity.findOne({
        where: { codeValue: code },
      });

      if (!codeInfo) {
        // 这里已经判断没拿到码的信息，再判断这个码是否是米多码从而去创建
        if (source === 'miduo') {
          codeInfo = await this.itemCodeCodeEntity.save({
            codeValue: code,
            type: 'product',
            source: 'miduo',
            status: 1,
            productId: null,
            batchId: null,
            transferStatus: 0,
            currentDealerId: null,
            currentDealerName: null,
            brandId: null,
          });
          if (operatorId) {
            const user = await this.baseSysUserEntity.findOne({
              where: { id: operatorId },
            });
            if (user) {
              codeInfo.currentDealerId = user.dealerId;
              codeInfo.currentDealerName = user.dealerName;
              await this.itemCodeCodeEntity.save(codeInfo);
            }
          }
          return codeInfo;
        } else {
          throw new CoolCommException('未找到该码信息');
        }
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
        catNumber: productInfo?.catNumber,
        spec: productInfo?.spec,
        batchNo: productInfo?.batchNo,
      };
    }
  }

  /**
   * 生成米多码（8位数字）
   * @param count 生成数量
   */
  private generateMiduoCodes(count: number): string[] {
    const codes: string[] = [];
    for (let i = 0; i < count; i++) {
      // 生成8位随机数字
      const code = Math.floor(10000000 + Math.random() * 90000000).toString();
      codes.push(code);
    }
    return codes;
  }

  /**
   * 获取未使用的码
   * @param count 需要的数量
   * @param type 码类型 product-产品码 box-箱码
   */
  public async getUnusedCodes(
    count: number,
    productNo: string,
    excludeCodes?: string[]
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
        codeValue: Not(In(excludeCodes || [])),
      },
      select: ['codeValue'],
      take: count,
    });

    let resultCodes = codes.map(code => code.codeValue);

    // 在模拟环境中，混入一些米多码以测试兼容性
    // 米多码是8位数字，模拟老系统生成的产品码
    if (
      process.env.NODE_ENV === 'development' ||
      process.env.NODE_ENV === 'local'
    ) {
      const miduoRatio = 0.2; // 20%的米多码混入比例
      const miduoCount = Math.floor(count * miduoRatio);

      if (miduoCount > 0) {
        const miduoCodes = this.generateMiduoCodes(miduoCount);
        // 将米多码插入到结果中，模拟真实场景中的混合
        for (let i = 0; i < miduoCount; i++) {
          const insertIndex = Math.floor(
            Math.random() * (resultCodes.length + 1)
          );
          resultCodes.splice(insertIndex, 0, miduoCodes[i]);
        }

        // 确保总数不超过请求的数量
        resultCodes = resultCodes.slice(0, count);

        console.log(
          `在获取未使用码时混入了 ${miduoCount} 个米多码，总计 ${resultCodes.length} 个码`
        );
      }
    }

    return resultCodes;
  }

  /**
   * 批量校验码的有效性和补全信息
   * @param params 批量校验请求参数
   */
  async batchCheckCodes(
    params: BatchCheckRequestDTO
  ): Promise<BatchCheckResponseDTO> {
    const { codes } = params;
    if (!codes || !Array.isArray(codes) || codes.length === 0) {
      return { validCodes: [], invalidCodes: [] };
    }

    // 去重
    const uniqueCodes = Array.from(
      new Set(codes.map(c => c.trim()).filter(Boolean))
    );

    const validCodes: BatchCheckResultItemDTO[] = [];
    const invalidCodes: BatchCheckResultItemDTO[] = [];

    // 分离箱码和产品码
    const boxCodes = uniqueCodes.filter(code => code.startsWith('X'));
    const productCodes = uniqueCodes.filter(code => !code.startsWith('X'));

    // 查询箱码信息
    if (boxCodes.length > 0) {
      const boxEntities = await this.itemCodePacklogEntity.find({
        where: { boxCode: In(boxCodes) },
      });
      const boxMap = new Map(boxEntities.map(e => [e.boxCode, e]));

      for (const code of boxCodes) {
        const entity = boxMap.get(code);
        if (!entity) {
          invalidCodes.push({ code, reason: '箱码不存在' });
          continue;
        }

        // 箱码状态校验
        if (entity.status === 0) {
          invalidCodes.push({ code, reason: '该箱码未确认入库' });
          continue;
        }
        if (entity.status === 2) {
          invalidCodes.push({ code, reason: '该箱码已取消入库' });
          continue;
        }
        if (entity.packStatus === 2) {
          invalidCodes.push({ code, reason: '该箱码已拆箱' });
          continue;
        }
        if (entity.transferStatus === 1) {
          invalidCodes.push({ code, reason: '该箱码正在流转中' });
          continue;
        }

        validCodes.push({
          code: entity.boxCode,
          type: 'box',
          productName: entity.productName,
          status: entity.packStatus,
          productCodes: entity.productCodes,
          productQuantity: entity.productQuantity,
          brandName: entity.brandName,
          currentDealerName: entity.currentDealerName,
        });
      }
    }

    // 查询产品码信息
    if (productCodes.length > 0) {
      const codeEntities = await this.itemCodeCodeEntity.find({
        where: { codeValue: In(productCodes) },
      });
      const codeMap = new Map(codeEntities.map(e => [e.codeValue, e]));

      for (const code of productCodes) {
        const entity = codeMap.get(code);
        if (!entity) {
          invalidCodes.push({ code, reason: '产品码不存在' });
          continue;
        }

        // 产品码状态校验
        if (entity.isSold) {
          invalidCodes.push({ code, reason: '已售出' });
          continue;
        }
        if (entity.transferStatus === 1) {
          invalidCodes.push({ code, reason: '流转中' });
          continue;
        }

        validCodes.push({
          code: entity.codeValue,
          type: 'product',
          productName: entity.productName,
          status: entity.status,
        });
      }
    }

    return { validCodes, invalidCodes };
  }
}
