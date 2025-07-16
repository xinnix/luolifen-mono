import { Inject, Provide, Logger } from '@midwayjs/core';
import {
  BaseService,
  CoolEventManager,
  CoolTransaction,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, DataSource, In, QueryRunner, Not } from 'typeorm';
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
import { ItemCodePackLogService } from '../packlog';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';
import { InventoryStockService } from '../../../inventory/service/stock';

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

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectDataSource()
  dataSource: DataSource;

  @Inject()
  itemCodePackLogService: ItemCodePackLogService;

  @Inject()
  inventoryStockService: InventoryStockService;

  @Inject()
  coolEventManager: CoolEventManager;

  @Logger()
  logger: ILogger;

  /**
   * 第一步：接收并存储封箱信息
   */
  async savePackLog(params: CodeRelationRequestDTO) {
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
      throw new Error('未找到对应产品信息');
    }

    // 获取箱码和产品码
    const boxCode = coderelationData[0]?.bigserialnumber;
    const productCodes = coderelationData.map(item => item.smallserialnumber);

    // 检查该箱码是否已经存在
    const existingPackLog = await this.itemCodePackLogEntity.findOne({
      where: { boxCode },
    });
    if (existingPackLog && existingPackLog.status !== 3) {
      this.logger.error(`箱码${boxCode}已存在`);
      throw new Error('箱码已存在');
    } else if (existingPackLog && existingPackLog.status === 3) {
      existingPackLog.warehouseNo = warehouseno;
      existingPackLog.storageNo = storageno;
      existingPackLog.productNo = productno;
      existingPackLog.productId = product.id;
      existingPackLog.productName = product.name;
      existingPackLog.catNumber = product.catNumber;
      existingPackLog.brandId = product.brandId;
      existingPackLog.brandName = product.brandName;
      existingPackLog.productCodes = productCodes;
      existingPackLog.productQuantity = productCodes.length;
      existingPackLog.packTime = new Date();
      existingPackLog.status = 0; // 待确认状态
      existingPackLog.retryCount += 1;
      try {
        // 保存封箱信息
        await this.itemCodePackLogEntity.save(existingPackLog);
        return existingPackLog;
      } catch (error) {
        this.logger.error('保存封箱信息失败', error);
        throw new Error('保存封箱信息失败');
      }
    } else {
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
      try {
        // 保存封箱信息
        const savedPacklog = await this.itemCodePackLogEntity.save(packlog);
        return savedPacklog;
      } catch (error) {
        this.logger.error('保存封箱信息失败', error);
        throw new Error('保存封箱信息失败');
      }
    }

    // 创建封箱信息记录
  }

  /**
   * 第二步：确认封箱信息并执行绑定
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async relation(packLog: ItemCodePackLogEntity, queryRunner?: QueryRunner) {
    try {
      // 获取待确认的封箱信息
      if (!packLog || packLog.status !== 0) {
        throw new Error('封箱信息不存在或状态不正确');
      }

      this.logger.info(
        `开始处理封箱确认，封箱ID: ${packLog.id}, 产品码数量: ${packLog.productCodes.length}`
      );

      // 收集库存更新信息
      const dealerId = 1;
      const dealer = await queryRunner.manager.findOne(DealerDealerEntity, {
        where: { id: dealerId },
      });

      if (!dealer) {
        throw new Error('未找到经销商信息');
      }

      this.logger.info(`找到经销商: ${dealer.name}`);

      // 2. 逐个更新产品码状态和信息
      this.logger.info(`开始更新 ${packLog.productCodes.length} 个产品码状态`);
      const updateResult = await queryRunner.manager.update(
        ItemCodeCodeEntity,
        {
          codeValue: In(packLog.productCodes),
          type: 'product',
        },
        {
          status: 1, // 已打包
          productId: packLog.productId,
          relatedBoxCode: packLog.boxCode,
          currentDealerId: dealer.id,
          currentDealerName: dealer.name,
          productName: packLog.productName,
          brandName: packLog.brandName,
          catNumber: packLog.catNumber,
          metadata: JSON.stringify({
            warehouseNo: packLog.warehouseNo,
            storageNo: packLog.storageNo,
            packTime: packLog.packTime,
            boxCode: packLog.boxCode,
          }),
        }
      );

      if (updateResult.affected !== packLog.productCodes.length) {
        this.logger.warn(`箱码${packLog.boxCode}打包产品码状态更新失败`);
        throw new Error(`箱码${packLog.boxCode}打包产品码状态更新失败`);
      }

      this.logger.info('产品码状态更新完成');

      // 3. 处理库存更新信息
      this.logger.info('开始处理库存更新');
      let stock = await queryRunner.manager.findOne(InventoryStockEntity, {
        where: {
          productId: packLog.productId,
          dealerId,
        },
      });

      // 如果库存记录不存在，创建新的库存记录
      if (!stock) {
        this.logger.info('库存记录不存在，创建新记录');
        const product = await queryRunner.manager.findOne(
          ProductProductEntity,
          {
            where: { id: packLog.productId },
          }
        );

        if (!product) {
          throw new Error('未找到产品信息');
        }

        stock = new InventoryStockEntity();
        stock.productId = packLog.productId;
        stock.dealerId = dealerId; // 总部经销商ID
        stock.currentStockQuantity = 0;
        stock.minimumStockWarningValue = 0;
        stock.productName = product.name;
        stock.productNo = product.productno;
        stock.dealerName = dealer.name;
        stock = await queryRunner.manager.save(stock);
        this.logger.info(`创建库存记录成功，ID: ${stock.id}`);
      }

      // 更新库存数量
      const oldQuantity = stock.currentStockQuantity;
      const newQuantity = oldQuantity + packLog.productQuantity;
      await queryRunner.manager.update(InventoryStockEntity, stock.id, {
        currentStockQuantity: newQuantity,
      });
      this.logger.info(
        `库存更新完成: ${oldQuantity} -> ${newQuantity} (增加 ${packLog.productQuantity})`
      );

      // 4. 更新封箱信息状态
      await queryRunner.manager.update(
        ItemCodePackLogEntity,
        { id: packLog.id },
        {
          status: 1,
          confirmTime: new Date(),
          currentDealerId: dealer.id,
          currentDealerName: dealer.name,
          packStatus: 1,
        }
      );
      this.logger.info(`封箱确认完成，封箱ID: ${packLog.id}`);
      return {
        code: 0,
        message: '封箱确认成功',
      };
    } catch (error) {
      this.logger.error('封箱确认过程中发生错误', {
        error: error.message,
        stack: error.stack,
        packLogId: packLog?.id,
        productCodes: packLog?.productCodes?.length,
      });

      // 记录详细的错误信息
      if (error.message.includes('经销商')) {
        this.logger.error('经销商信息查询失败');
      } else if (error.message.includes('产品')) {
        this.logger.error('产品信息查询失败');
      } else if (error.message.includes('封箱信息')) {
        this.logger.error('封箱信息验证失败');
      } else {
        this.logger.error('未知错误类型');
      }

      // 重新抛出错误，让 @CoolTransaction 装饰器处理回滚
      throw new Error(`封箱确认失败: ${error.message}`);
    }
  }

  async bind(params: CodeRelationRequestDTO): Promise<CodeRelationResponseDTO> {
    let packLog: ItemCodePackLogEntity;
    try {
      packLog = await this.savePackLog(params);
    } catch (error) {
      this.logger.error('保存封箱信息失败', error);
      return {
        code: 1,
        data: [
          {
            code: 1,
            smallserialnumber: '',
            reason: '保存封箱信息出错: ' + error.message,
          },
        ],
      };
    }
    try {
      await this.relation(packLog);
      return {
        code: 0,
        data: [],
      };
    } catch (error) {
      await this.itemCodePackLogEntity.update(packLog.id, {
        errorMessage: error.message,
        status: 3,
      });
      return {
        code: 1,
        data: [
          {
            code: 1,
            smallserialnumber: '',
            reason: '绑定关系出错: ' + error.message,
          },
        ],
      };
    }
  }
}
