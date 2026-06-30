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
import { InventoryAdjustEntity } from '../../../inventory/entity/adjust';

/**
 * 产品码错误详情
 */
interface ProductCodeError {
  smallSerialNumber: string; // 产品码
  reason: string; // 错误原因
}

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

    // 判断coderelation是对象还是字符串，如果是字符串则需要JSON解析
    let coderelationData;
    if (typeof coderelation === 'string') {
      try {
        coderelationData = JSON.parse(coderelation);
      } catch (parseError) {
        this.logger.error('coderelation JSON解析失败:', parseError);
        throw new Error('coderelation数据格式错误，无法解析JSON');
      }
    } else if (Array.isArray(coderelation)) {
      coderelationData = coderelation;
    } else {
      this.logger.error('coderelation数据类型不正确:', typeof coderelation);
      throw new Error('coderelation数据类型不正确，应为字符串或数组');
    }

    // 记录操作信息
    this.logger.info(
      `接收到封箱信息，仓库号: ${warehouseno}, 批次号: ${storageno}, 产品货号: ${productno}, 数据条数: ${coderelationData.length}`
    );

    // 获取箱码和产品码
    const boxCode = coderelationData[0]?.bigserialnumber;
    const productCodes = coderelationData.map(item => item.smallserialnumber);

    const packlog = new ItemCodePackLogEntity();
    packlog.warehouseNo = warehouseno;
    packlog.storageNo = storageno;
    packlog.productNo = productno;
    packlog.boxCode = boxCode;
    packlog.productCodes = productCodes;
    packlog.productQuantity = productCodes.length;
    packlog.packTime = new Date();
    packlog.status = 0; // 待确认状态
    try {
      // 保存封箱信息
      await this.itemCodePackLogEntity.save(packlog);
      return packlog;
    } catch (error) {
      this.logger.error('保存封箱信息失败', error);
      throw new Error('保存封箱信息失败');
    }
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

      // 查看是否已经有相同箱码收箱的记录
      const existingPackLog = await this.itemCodePackLogEntity.findOne({
        where: { boxCode: packLog.boxCode, status: 1 },
      });
      if (existingPackLog) {
        this.logger.error(
          `箱码${packLog.boxCode}已存在，且已成功打包，请勿重复打包`
        );
        throw new Error(
          `箱码${packLog.boxCode}已存在，且已成功打包，请勿重复打包`
        );
      }

      //查找产品信息
      const product = await this.productProductEntity.findOne({
        // where: { productno: packLog.productNo },
        where: { catNumber: packLog.productNo },
      });

      if (!product) {
        this.logger.error(`未找到产品信息: ${packLog.productNo}`);
        throw new Error('未找到对应产品信息');
      }

      packLog.productId = product.id;
      packLog.productName = product.name;
      packLog.catNumber = product.catNumber;
      packLog.brandId = product.brandId;
      packLog.brandName = product.brandName;
      await this.itemCodePackLogEntity.save(packLog);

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
      // 2.1 兼容米多码 如果是米多码则先检查并创建
      const productCodes = packLog.productCodes;
      // 通过格式校验米多码 米多码是八位数字
      const miduoCodes = productCodes.filter(code => /^[0-9]{8}$/.test(code));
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
          const miduoCodeEntities = [];
          newMiduoCodes.forEach(code => {
            const miduoCodeEntity = new ItemCodeCodeEntity();
            miduoCodeEntity.codeValue = code;
            miduoCodeEntity.type = 'miduo';
            miduoCodeEntity.status = 0;
            miduoCodeEntity.brandId = packLog.brandId; // 设置品牌ID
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

      // === 新增：验证所有产品码状态 ===
      this.logger.info('开始验证产品码状态');

      // 1. 查询所有产品码的当前状态（包括普通码和米多码）
      const existingCodes = await queryRunner.manager.find(ItemCodeCodeEntity, {
        where: {
          codeValue: In(packLog.productCodes),
        },
        select: ['codeValue', 'status', 'productId', 'relatedBoxCode'],
      });

      // 2. 分类验证并收集错误
      const errors: ProductCodeError[] = [];
      const validCodes: string[] = [];

      // 找出不存在的产品码
      const existingCodeValues = new Set(existingCodes.map(c => c.codeValue));
      for (const code of packLog.productCodes) {
        if (!existingCodeValues.has(code)) {
          errors.push({ smallSerialNumber: code, reason: '产品码不存在' });
        }
      }

      // 检查已存在的产品码状态
      for (const codeEntity of existingCodes) {
        if (codeEntity.status !== 0) {
          let reason = '';
          if (codeEntity.status === 1) {
            reason = `产品码已绑定，箱码: ${
              codeEntity.relatedBoxCode || '未知'
            }`;
          } else if (codeEntity.status === 2) {
            reason = '产品码已售出';
          } else {
            reason = `产品码状态异常: ${codeEntity.status}`;
          }
          errors.push({
            smallSerialNumber: codeEntity.codeValue,
            reason,
          });
        } else {
          validCodes.push(codeEntity.codeValue);
        }
      }

      // 3. 如果有错误，保存错误信息到 packLog 并抛出特殊格式的错误
      if (errors.length > 0) {
        const errorSummary = errors
          .map(e => `${e.smallSerialNumber}: ${e.reason}`)
          .join(', ');
        this.logger.error(`装箱验证失败: ${errorSummary}`);

        // 将错误信息保存到 packLog 的临时属性
        (packLog as any).validationErrors = errors;

        // 抛出带有特殊前缀的错误
        throw new Error(
          `PACK_VALIDATION_ERROR: 装箱失败，共 ${errors.length} 个产品码不符合条件`
        );
      }

      this.logger.info(
        `产品码验证通过，共 ${validCodes.length} 个产品码符合条件`
      );
      // === 验证结束 ===

      // 4. 全部验证通过，执行批量更新（使用验证过的 validCodes）
      const updateResult = await queryRunner.manager.update(
        ItemCodeCodeEntity,
        {
          codeValue: In(validCodes),
          status: 0,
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
          // 绑定时间
          bindTime: new Date(),
          metadata: JSON.stringify({
            warehouseNo: packLog.warehouseNo,
            storageNo: packLog.storageNo,
            packTime: packLog.packTime,
            boxCode: packLog.boxCode,
          }),
        }
      );

      // 防御性检查（理论上不应该触发，因为已经验证过了）
      if (updateResult.affected !== validCodes.length) {
        throw new Error(
          `装箱失败: 预期更新 ${validCodes.length} 个产品码，实际更新 ${updateResult.affected} 个`
        );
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
      const totalProductionQuantity =
        stock.totalProductionQuantity + packLog.productQuantity;
      await queryRunner.manager.update(InventoryStockEntity, stock.id, {
        currentStockQuantity: newQuantity,
        totalProductionQuantity,
      });
      // 更新库存记录 增加变动记录
      await queryRunner.manager.save(InventoryAdjustEntity, {
        dealerId: 1,
        productId: packLog.productId,
        adjustType: 1,
        adjustQuantity: packLog.productQuantity,
        beforeStockQuantity: oldQuantity,
        afterStockQuantity: newQuantity,
        operatorId: 0,
        operatorName: '系统',
        reason: '收箱',
      });
      this.logger.info(
        `库存更新完成: ${oldQuantity} -> ${newQuantity} (增加 ${packLog.productQuantity})，累计产量更新完成: ${totalProductionQuantity}`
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
      // 如果是装箱验证错误，保持原错误消息（包含 PACK_VALIDATION_ERROR: 前缀）
      // 其他错误则添加 "封箱确认失败:" 前缀
      if (error.message && error.message.startsWith('PACK_VALIDATION_ERROR:')) {
        throw error; // 直接重新抛出，保持原错误消息
      }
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
        return_code: '1',
        return_data: [
          {
            code: '1',
            smallSerialNumber: '',
            msg: '保存封箱信息出错: ' + error.message,
          },
        ],
        return_message: '保存封箱信息失败' + error.message,
      };
    }
    try {
      await this.relation(packLog);
    } catch (error) {
      await this.itemCodePackLogEntity.update(packLog.id, {
        errorMessage: error.message,
        status: 3,
      });

      // 构建错误返回数据
      const errorData: any[] = [];

      // 检查是否是装箱验证错误（通过错误消息前缀判断）
      if (error.message && error.message.startsWith('PACK_VALIDATION_ERROR:')) {
        // 从 packLog 中提取详细的错误列表
        const validationErrors = (packLog as any).validationErrors || [];
        if (validationErrors.length > 0) {
          errorData.push(
            ...validationErrors.map((err: ProductCodeError) => ({
              code: '1',
              smallSerialNumber: err.smallSerialNumber,
              msg: err.reason,
            }))
          );
        }
      } else {
        // 其他类型的错误：返回粗略错误信息
        errorData.push({
          code: '1',
          smallSerialNumber: '',
          msg: error.message,
        });
      }

      return {
        return_code: '1',
        return_data: errorData,
        return_message: `绑定关系失败，${errorData.length} 个产品码有问题`,
      };
    }
    return {
      return_code: '0',
      return_data: [],
      return_message: '绑定关系成功',
    };
  }
}
