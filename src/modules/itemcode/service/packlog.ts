import { Init, Provide, Inject, App } from '@midwayjs/core';
import {
  BaseService,
  CoolCommException,
  CoolTransaction,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, DataSource, In, QueryRunner } from 'typeorm';
import { ItemCodeCodeEntity } from '../entity/code';
import { ItemCodePackLogEntity } from '../entity/packlog';
import { InventoryStockService } from '../../inventory/service/stock';
import { Application } from '@midwayjs/koa';
import { BrandBrandEntity } from '../../brand/entity/brand';
import { ProductProductEntity } from '../../product/entity/product';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
/**
 * 包装记录服务
 */
@Provide()
export class ItemCodePackLogService extends BaseService {
  @InjectEntityModel(ItemCodePackLogEntity)
  itemCodePackLogEntity: Repository<ItemCodePackLogEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(BrandBrandEntity)
  brandBrandEntity: Repository<BrandBrandEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @Inject()
  inventoryStockService: InventoryStockService;

  @App()
  app: Application;

  /**
   * 第二步：确认封箱信息并执行绑定
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async confirmPackLog(
    params: {
      ids: number[];
      confirmerId: number;
      confirmerName: string;
    },
    queryRunner?: QueryRunner
  ) {
    const { ids, confirmerId, confirmerName } = params;

    // 获取待确认的封箱信息
    const packlogList = await queryRunner.manager.find(ItemCodePackLogEntity, {
      where: {
        id: In(ids),
        status: 0, // 只处理待确认的记录
      },
    });

    if (!packlogList || packlogList.length === 0) {
      throw new CoolCommException('没有找到待确认的记录');
    }

    // 收集库存更新信息
    const stockUpdates = new Map<number, number>();
    const dealerId = 1;
    const dealer = await this.dealerDealerEntity.findOne({
      where: { id: dealerId },
    });

    for (const packlog of packlogList) {
      // 1. 创建或更新箱码
      // let boxCodeEntity = await queryRunner.manager.findOne(
      //   ItemCodeCodeEntity,
      //   {
      //     where: {
      //       codeValue: packlog.boxCode,
      //       type: 'box', // 箱码类型
      //     },
      //   }
      // );

      // if (!boxCodeEntity) {
      //   boxCodeEntity = new ItemCodeCodeEntity();
      //   boxCodeEntity.codeValue = packlog.boxCode;
      //   boxCodeEntity.type = 'box';
      //   boxCodeEntity.status = 1;
      //   boxCodeEntity.brandId = packlog.brandId;
      //   boxCodeEntity.productId = packlog.productId;
      //   boxCodeEntity.productQuantity = packlog.productQuantity;
      //   boxCodeEntity.inboundDealerId = 1;
      //   boxCodeEntity.inboundDealerName = '总部';
      //   boxCodeEntity.inboundTime = packlog.packTime; // 使用封箱时间作为箱码入库时间
      //   boxCodeEntity.batchId = -1;
      //   await queryRunner.manager.save(boxCodeEntity);
      // }

      // 2. 逐个更新产品码状态和信息
      for (const productCodeValue of packlog.productCodes) {
        await queryRunner.manager
          .createQueryBuilder()
          .update(ItemCodeCodeEntity)
          .set({
            status: 1, // 已打包
            productId: packlog.productId,
            relatedBoxCode: packlog.boxCode,
            currentDealerId: dealer.id,
            currentDealerName: dealer.name,
            productName: packlog.productName,
            brandName: packlog.brandName,
            catNumber: packlog.catNumber,
            // inboundTime: new Date(),
            metadata: JSON.stringify({
              // 直接使用 JSON 字符串
              warehouseNo: packlog.warehouseNo,
              storageNo: packlog.storageNo,
              packTime: packlog.packTime,
              boxCode: packlog.boxCode,
            }),
          })
          .where('codeValue = :codeValue AND type = :type', {
            codeValue: productCodeValue,
            type: 'product',
          })
          .execute();
      }

      // 3. 累计库存更新信息
      const currentQuantity = stockUpdates.get(packlog.productId) || 0;
      stockUpdates.set(
        packlog.productId,
        currentQuantity + packlog.productQuantity
      );

      // 4. 更新封箱信息状态
      await queryRunner.manager.update(
        ItemCodePackLogEntity,
        { id: packlog.id },
        {
          status: 1,
          confirmerId,
          confirmerName,
          confirmTime: new Date(),
          currentDealerId: dealer.id,
          currentDealerName: dealer.name,
          packStatus: 1,
        }
      );
    }

    // 5. 批量更新库存 (移到循环外，确保所有产品码更新完再更新库存)
    for (const [productId, quantity] of stockUpdates.entries()) {
      await this.inventoryStockService.updateProductStock({
        dealerId: 1, // 总部经销商ID
        productId,
        count: quantity,
      });
    }

    return {
      code: 0,
      message: '确认成功',
    };
  }

  /**
   * 根据箱码获取箱内产品列表
   */
  async getInfoByBoxCode(params: { boxCode: string }) {
    const { boxCode } = params;
    const boxCodeEntity = await this.itemCodePackLogEntity.findOne({
      where: {
        boxCode,
      },
    });

    if (!boxCodeEntity) {
      return null;
    }

    // 获取该箱码对应的品牌和产品
    const brand = await this.brandBrandEntity.findOne({
      where: {
        id: boxCodeEntity.brandId,
      },
    });

    const product = await this.productProductEntity.findOne({
      where: {
        id: boxCodeEntity.productId,
      },
    });

    return {
      ...boxCodeEntity,
      brandName: brand?.name,
      productName: product?.name,
      catNumber: product?.catNumber,
    };
  }
}
