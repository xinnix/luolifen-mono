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
export class ItemCodeOpenService extends BaseService {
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
   * 更新库存
   */
  private async updateProductStock(
    queryRunner,
    params: {
      productId: number;
      successCount: number;
    }
  ) {
    const { productId, successCount } = params;

    // 查找总部库存记录
    let stock = await queryRunner.manager.findOne(InventoryStockEntity, {
      where: {
        productId,
        dealerId: 1, // 总部经销商ID，假设为1
      },
    });

    // 如果库存记录不存在，创建新的库存记录
    if (!stock) {
      stock = new InventoryStockEntity();
      stock.productId = productId;
      stock.dealerId = 1; // 总部经销商ID
      stock.currentStockQuantity = 0;
      stock.minimumStockWarningValue = 0;
      stock = await queryRunner.manager.save(stock);
    }

    // 更新库存数量
    await queryRunner.manager.update(
      InventoryStockEntity,
      { id: stock.id },
      {
        currentStockQuantity: stock.currentStockQuantity + successCount,
      }
    );

    // 记录库存更新
    this.logger.info(`产品ID ${productId} 库存已更新，增加 ${successCount} 个`);

    // 发送库存更新事件
    await this.coolEventManager.globalEmit('inventory.stock.update', false, {
      stockId: stock.id,
      productId,
      quantity: successCount,
      type: 'production',
    });

    return stock;
  }

  /**
   * 第一步：接收并存储封箱信息
   */
  async savePackLog(
    params: CodeRelationRequestDTO
  ): Promise<CodeRelationResponseDTO> {
    try {
      const { warehouseno, storageno, productno, coderelation = [] } = params;

      // 记录操作信息
      this.logger.info(
        `接收到封箱信息，仓库号: ${warehouseno}, 批次号: ${storageno}, 产品号: ${productno}, 数据条数: ${coderelation.length}`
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
        const boxCode = coderelation[0]?.bigserialnumber;
        const productCodes = coderelation.map(item => item.smallserialnumber);

        // 创建封箱信息记录
        const packlog = new ItemCodePackLogEntity();
        packlog.warehouseNo = warehouseno;
        packlog.storageNo = storageno;
        packlog.productNo = productno;
        packlog.boxCode = boxCode;
        packlog.productId = product.id;
        packlog.brandId = product.brandId;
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
   * 第二步：确认封箱信息并执行绑定
   */
  async confirmPackLog(params: {
    ids: number[];
    confirmerId: number;
    confirmerName: string;
  }) {
    const { ids, confirmerId, confirmerName } = params;
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // 获取待确认的封箱信息
      const packlogList = await queryRunner.manager.find(
        ItemCodePackLogEntity,
        {
          where: {
            id: In(ids),
            status: 0, // 只处理待确认的记录
          },
        }
      );

      for (const packlog of packlogList) {
        // 1. 创建或更新箱码
        let boxCode = await queryRunner.manager.findOne(ItemCodeCodeEntity, {
          where: {
            codeValue: packlog.boxCode,
            type: 2, // 箱码类型
          },
        });

        if (!boxCode) {
          boxCode = new ItemCodeCodeEntity();
          boxCode.codeValue = packlog.boxCode;
          boxCode.type = 2;
          boxCode.status = 1;
          boxCode.brandId = packlog.brandId;
          boxCode.productId = packlog.productId;
          boxCode.productQuantity = packlog.productQuantity;
          await queryRunner.manager.save(boxCode);
        }

        // 2. 更新产品码状态和关联信息
        for (const productCodeValue of packlog.productCodes) {
          await queryRunner.manager.update(
            ItemCodeCodeEntity,
            {
              codeValue: productCodeValue,
              type: 0, // 产品码类型
            },
            {
              status: 1,
              productId: packlog.productId,
              relatedBoxCode: packlog.boxCode,
              metadata: () =>
                JSON.stringify({
                  warehouseNo: packlog.warehouseNo,
                  storageNo: packlog.storageNo,
                  packTime: packlog.packTime,
                  boxCode: packlog.boxCode,
                }),
            }
          );
        }

        // 3. 更新库存
        await this.updateProductStock(queryRunner, {
          productId: packlog.productId,
          successCount: packlog.productQuantity,
        });

        // 4. 更新封箱信息状态
        await queryRunner.manager.update(
          ItemCodePackLogEntity,
          { id: packlog.id },
          {
            status: 1,
            confirmerId,
            confirmerName,
            confirmTime: new Date(),
          }
        );
      }

      // 提交事务
      await queryRunner.commitTransaction();

      return {
        code: 0,
        message: '确认成功',
      };
    } catch (error) {
      // 如果遇到错误，回滚事务
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      // 释放查询运行器
      await queryRunner.release();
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
