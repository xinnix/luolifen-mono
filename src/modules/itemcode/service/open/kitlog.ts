import { Inject, Provide, Logger } from '@midwayjs/core';
import {
  BaseService,
  CoolEventManager,
  CoolTransaction,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, DataSource, In, QueryRunner } from 'typeorm';
import { ItemCodeCodeEntity } from '../../entity/code';
import { ProductProductEntity } from '../../../product/entity/product';
import { ILogger } from '@midwayjs/logger';
import { InjectDataSource } from '@midwayjs/typeorm';
import { InventoryStockEntity } from '../../../inventory/entity/stock';
import { KitBindRequestDTO, KitBindResponseDTO } from '../../dto/kit';
import { ItemCodeKitLogEntity } from '../../entity/kitlog';
import { ItemcodeKitLogService } from '../kitlog';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';

/**
 * 套盒信息 - 开放API服务
 */
@Provide()
export class ItemCodeKitOpenService extends BaseService {
  @InjectEntityModel(ItemCodeKitLogEntity)
  itemCodeKitLogEntity: Repository<ItemCodeKitLogEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  @InjectEntityModel(InventoryStockEntity)
  inventoryStockEntity: Repository<InventoryStockEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @Inject()
  itemcodeKitLogService: ItemcodeKitLogService;

  @InjectDataSource()
  dataSource: DataSource;

  @Inject()
  coolEventManager: CoolEventManager;

  @Logger()
  logger: ILogger;

  /**
   * 第一步：接收并存储套盒信息
   */
  async saveKitLog(params: KitBindRequestDTO): Promise<ItemCodeKitLogEntity> {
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

    // 记录操作信息
    this.logger.info(
      `接收到套盒信息，套盒名称: ${name}, 品牌: ${brand}, 产品货号: ${productno}, 套盒条码: ${serialNo}, 产线: ${line}, 套盒商品id: ${goodsId}, 内含条码: ${children.length}`
    );

    // 获取套盒码和产品码
    const kitCode = serialNo;
    const productCodes = children.map(item => item.serialNo);

    const kitlog = new ItemCodeKitLogEntity();
    kitlog.productName = name;
    kitlog.brandName = brand;
    // kitlog.productno = productno;
    kitlog.mainCode = kitCode;
    kitlog.bindCodes = productCodes;
    kitlog.bindTime = new Date(createTime || new Date());
    kitlog.binderName = createBy || '系统';
    kitlog.status = 0; // 待确认状态
    kitlog.remark = `产线: ${line}, 商品ID: ${goodsId}`;

    try {
      // 保存套盒信息
      await this.itemCodeKitLogEntity.save(kitlog);
      return kitlog;
    } catch (error) {
      this.logger.error('保存套盒信息失败', error);
      throw new Error('保存套盒信息失败');
    }
  }

  /**
   * 第二步：确认套盒信息并执行绑定
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async relation(kitLog: ItemCodeKitLogEntity, queryRunner?: QueryRunner) {
    try {
      // 获取待确认的套盒信息
      if (!kitLog || kitLog.status !== 0) {
        throw new Error('套盒信息不存在或状态不正确');
      }

      this.logger.info(
        `开始处理套盒确认，套盒ID: ${kitLog.id}, 下挂产品码数量: ${kitLog.bindCodes.length}`
      );

      // 查看是否已经有相同套盒码的记录
      const existingKitLog = await this.itemCodeKitLogEntity.findOne({
        where: { mainCode: kitLog.mainCode, status: 1 },
      });
      if (existingKitLog) {
        this.logger.error(
          `套盒码${kitLog.mainCode}已存在，且已成功绑定，请勿重复绑定`
        );
        throw new Error(
          `套盒码${kitLog.mainCode}已存在，且已成功绑定，请勿重复绑定`
        );
      }

      // 查找产品信息 暂时忽略产品码的校验
      // const product = await this.productProductEntity.findOne({
      //   where: { productno: kitLog.productno },
      // });

      // if (!product) {
      //   this.logger.error(`未找到产品信息: ${kitLog.productno}`);
      //   throw new Error('未找到对应产品信息');
      // }

      const { mainCode, bindCodes } = kitLog;

      if (bindCodes.includes(mainCode)) {
        throw new Error('主码和下挂码不能相同');
      }
      // 兼容米多码逻辑。先检查并创建所有米多码，再进行绑定
      // 先对主码和下挂码进行格式校验
      const allCodes = [mainCode, ...bindCodes];
      const miduoCodes = allCodes.filter(code => /^[0-9]{8}$/.test(code));
      if (miduoCodes.length > 0) {
        this.logger.info(`发现 ${miduoCodes.length} 个米多码，开始检查并创建`);

        // 先查询已存在的米多码
        const existingMiduoCodes = await queryRunner.manager.find(
          ItemCodeCodeEntity,
          {
            where: {
              codeValue: In(miduoCodes),
              type: 'miduo',
            },
            select: ['codeValue'],
          }
        );

        const existingCodeValues = existingMiduoCodes.map(
          entity => entity.codeValue
        );
        const newMiduoCodes = miduoCodes.filter(
          code => !existingCodeValues.includes(code)
        );

        if (newMiduoCodes.length > 0) {
          this.logger.info(`需要创建 ${newMiduoCodes.length} 个新的米多码`);
          // 创建新的米多码
          const miduoCodeEntities: ItemCodeCodeEntity[] = [];
          newMiduoCodes.forEach(code => {
            const miduoCodeEntity = new ItemCodeCodeEntity();
            miduoCodeEntity.codeValue = code;
            miduoCodeEntity.type = 'miduo';
            miduoCodeEntity.status = 0;
            // 注意：套盒绑定中可能没有brandId，需要从主码或下挂码中获取
            miduoCodeEntities.push(miduoCodeEntity);
          });
          await queryRunner.manager.save(miduoCodeEntities);
          this.logger.info(`成功创建 ${newMiduoCodes.length} 个米多码`);
        } else {
          this.logger.info('所有米多码已存在，无需创建');
        }

        if (existingCodeValues.length > 0) {
          this.logger.info(
            `发现 ${
              existingCodeValues.length
            } 个米多码已存在: ${existingCodeValues.join(', ')}`
          );
        }
      }
      // 1. 验证主码是否存在且为套盒类型
      const mainCodeEntity = await queryRunner.manager.findOne(
        ItemCodeCodeEntity,
        {
          where: { codeValue: mainCode },
        }
      );
      if (!mainCodeEntity) {
        throw new Error('主码不存在');
      }
      if (mainCodeEntity.status !== 0) {
        throw new Error('主码已被使用，无法绑定');
      }
      // 2. 验证要绑定的码是否都存在且可用
      const boundCodeEntities = await queryRunner.manager.find(
        ItemCodeCodeEntity,
        {
          where: { codeValue: In(bindCodes), status: 0 },
        }
      );
      if (boundCodeEntities.length !== bindCodes.length) {
        throw new Error('部分绑定码不存在或状态不正确');
      }
      // 3. 更新主码的绑定信息
      await queryRunner.manager.update(
        ItemCodeCodeEntity,
        { codeValue: mainCode },
        {
          attachmentCodeValues: bindCodes,
          type: 'kit', // 标记为套盒
        }
      );
      // 4. 更新被绑定码的父级信息
      await queryRunner.manager.update(
        ItemCodeCodeEntity,
        { codeValue: In(bindCodes) },
        {
          parentCodeValue: mainCode,
          status: 2, // 标记为套盒里
        }
      );

      // 4. 更新套盒信息状态
      await queryRunner.manager.update(
        ItemCodeKitLogEntity,
        { id: kitLog.id },
        {
          // brandId: product.brandId,
          status: 1, // 已确认状态
        }
      );
      this.logger.info(`套盒确认完成，套盒ID: ${kitLog.id}`);
      return {
        code: 0,
        message: '套盒确认成功',
      };
    } catch (error) {
      this.logger.error('套盒确认过程中发生错误', {
        error: error.message,
        stack: error.stack,
        kitLogId: kitLog?.id,
        bindCodes: kitLog?.bindCodes?.length,
      });

      // 重新抛出错误，让 @CoolTransaction 装饰器处理回滚
      throw new Error(`套盒确认失败: ${error.message}`);
    }
  }

  /**
   * 套盒绑定主方法
   */
  async bind(params: KitBindRequestDTO): Promise<KitBindResponseDTO> {
    let kitLog: ItemCodeKitLogEntity;
    try {
      // 第一步：保存套盒信息
      kitLog = await this.saveKitLog(params);
    } catch (error: any) {
      this.logger.error('保存套盒信息失败', error);
      return {
        code: 1,
        data: [
          {
            code: 1,
            serialNo: '',
            reason: '保存套盒信息出错: ' + error.message,
          },
        ],
      };
    }

    try {
      // 第二步：确认套盒信息并执行绑定
      await this.relation(kitLog);
      return {
        code: 0,
        data: [],
      };
    } catch (error: any) {
      await this.itemCodeKitLogEntity.update(kitLog.id, {
        errorMessage: error.message,
        status: 3, // 绑定失败状态
      });
      return {
        code: 1,
        data: [
          {
            code: 1,
            serialNo: params.serialNo,
            reason: '绑定关系出错: ' + error.message,
          },
        ],
      };
    }
  }
}
