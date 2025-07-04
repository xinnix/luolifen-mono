import { Inject, Provide, Logger } from '@midwayjs/core';
import { BaseService, CoolEventManager } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { ItemCodeCodeEntity } from '../../entity/code';
import { ItemCodePackLogEntity } from '../../entity/packlog';
import { ProductProductEntity } from '../../../product/entity/product';
import { ILogger } from '@midwayjs/logger';
import { InjectDataSource } from '@midwayjs/typeorm';
import { InventoryStockEntity } from '../../../inventory/entity/stock';
import {
  CodeRelationRequestDTO,
  CodeRelationResponseDTO,
} from '../../dto/code';

/**
 * 码信息 - 开放API服务
 */
@Provide()
export class ItemCodePackLogOpenService extends BaseService {
  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(ItemCodePackLogEntity)
  itemCodePackLogEntity: Repository<ItemCodePackLogEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  @InjectEntityModel(InventoryStockEntity)
  inventoryStockEntity: Repository<InventoryStockEntity>;

  @InjectDataSource()
  dataSource: DataSource;

  @Inject()
  coolEventManager: CoolEventManager;

  @Logger()
  logger: ILogger;

  /**
   * 第一步：接收并存储封箱信息
   */
  async savePackLog(
    params: CodeRelationRequestDTO
  ): Promise<CodeRelationResponseDTO> {
    try {
      const { warehouseno, storageno, productno, coderelation } = params;
      const coderelationData = JSON.parse(coderelation);

      // 记录操作信息
      this.logger.info(
        `接收到封箱信息，仓库号: ${warehouseno}, 批次号: ${storageno}, 产品号: ${productno}, 数据条数: ${coderelationData.length}`
      );

      // 查找产品信息
      const product = await this.productProductEntity.findOne({
        where: { productno },
      });

      if (!product) {
        this.logger.error(`未找到产品信息: ${productno}`);
        return {
          code: 1,
          data: [
            {
              code: 1,
              smallserialnumber: '',
              reason: '未找到对应产品信息',
            },
          ],
        };
      }

      // 使用事务处理
      const queryRunner = this.dataSource.createQueryRunner();
      await queryRunner.connect();
      await queryRunner.startTransaction();

      try {
        // 获取箱码和产品码
        const boxCode = coderelationData[0]?.bigserialnumber;
        const productCodes = coderelationData.map(
          item => item.smallserialnumber
        );

        // 创建封箱信息记录
        const packlog = new ItemCodePackLogEntity();
        packlog.warehouseNo = warehouseno;
        packlog.storageNo = storageno;
        packlog.productNo = productno;
        packlog.boxCode = boxCode;
        packlog.productId = product.id;
        packlog.productName = product.name;
        packlog.catNumber = product.catNumber;
        packlog.brandId = product.brandId;
        packlog.brandName = product.brandName;
        packlog.productCodes = productCodes;
        packlog.productQuantity = productCodes.length;
        packlog.packTime = new Date();
        packlog.status = 0; // 待确认状态

        // 保存封箱信息
        await queryRunner.manager.save(packlog);

        // 提交事务
        await queryRunner.commitTransaction();

        return {
          code: 0,
          data: [],
        };
      } catch (err) {
        // 如果遇到错误，回滚事务
        await queryRunner.rollbackTransaction();
        throw err;
      } finally {
        // 释放查询运行器
        await queryRunner.release();
      }
    } catch (error) {
      this.logger.error('保存封箱信息失败', error);
      return {
        code: 1,
        data: [
          {
            code: 500,
            smallserialnumber: '',
            reason: '系统处理异常: ' + error.message,
          },
        ],
      };
    }
  }

  /**
   * 原有的relation方法改为调用savePackLog
   */
  async relation(
    params: CodeRelationRequestDTO
  ): Promise<CodeRelationResponseDTO> {
    return this.savePackLog(params);
  }
}
