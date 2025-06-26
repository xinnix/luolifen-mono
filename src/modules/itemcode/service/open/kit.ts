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
import { KitBindRequestDTO, KitBindResponseDTO } from '../../dto/kit';
import { ItemCodeBindLogEntity } from '../../entity/bindlog';

/**
 * 套盒信息 - 开放API服务
 */
@Provide()
export class ItemCodeKitOpenService extends BaseService {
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
   * 第一步：接收并存储装套盒信息
   */
  async saveBindLog(params: KitBindRequestDTO): Promise<KitBindResponseDTO> {
    const {
      name,
      brand,
      productno,
      serialNo,
      line,
      goodsId,
      createTime,
      createBy,
      updateTime,
      updateBy,
      children,
    } = params;
    try {
      // 记录操作信息
      this.logger.info(
        `接收到套盒信息，套盒名称: ${name}, 品牌: ${brand}, 产品号: ${productno}, 套盒条码: ${serialNo}, 产线: ${line}, 套盒商品id: ${goodsId}, 内含条码: ${children.length}`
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
              serialNo,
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
        // 创建封箱信息记录
        const bindLog = new ItemCodeBindLogEntity();
        bindLog.productName = name;
        bindLog.brandName = brand;
        bindLog.productno = productno;
        bindLog.mainCode = serialNo;
        bindLog.bindCodes = children.map(item => item.serialNo);
        bindLog.bindTime = new Date(createTime);
        bindLog.binderName = createBy;
        bindLog.status = 0; // 待确认状态

        // 保存封箱信息
        await queryRunner.manager.save(bindLog);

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
            serialNo,
            reason: '系统处理异常: ' + error.message,
          },
        ],
      };
    }
  }
}
