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
   * 字符串去首尾空白（null/undefined 返回空串）
   */
  private trimStr(value: any): string {
    if (value === undefined || value === null) return '';
    return String(value).trim();
  }

  /**
   * 第一步：接收并存储封箱信息
   */
  async savePackLog(params: CodeRelationRequestDTO) {
    const { warehouseno, storageno, productno, coderelation } = params || {};

    // 判断coderelation是对象还是字符串，如果是字符串则需要JSON解析
    let coderelationData: any;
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

    // 解析结果必须是数组（JSON.parse 可能返回 null / 对象 / 数字等）
    if (!Array.isArray(coderelationData)) {
      this.logger.error(
        'coderelation解析结果不是数组:',
        typeof coderelationData
      );
      throw new Error('coderelation数据格式错误，应为装箱关联数组');
    }

    // 收箱数据不能为空
    if (coderelationData.length === 0) {
      throw new Error('收箱数据为空，收箱失败');
    }

    // 记录操作信息
    this.logger.info(
      `接收到封箱信息，仓库号: ${warehouseno}, 批次号: ${storageno}, 产品货号: ${productno}, 数据条数: ${coderelationData.length}`
    );

    // 获取箱码和产品码（过滤掉缺 productCode 的空项；统一 trim 去首尾空白）
    const boxCode = this.trimStr(coderelationData[0]?.bigserialnumber);
    const productCodes = coderelationData
      .map(item => this.trimStr(item?.smallserialnumber))
      .filter((code: string) => code);

    // 箱码不能为空
    if (!boxCode) {
      throw new Error('收箱数据缺少箱码，收箱失败');
    }

    // 产品数量不能为0
    if (productCodes.length === 0) {
      throw new Error('收箱数据产品数量为0，收箱失败');
    }

    const packlog = new ItemCodePackLogEntity();
    packlog.warehouseNo = this.trimStr(warehouseno);
    packlog.storageNo = this.trimStr(storageno);
    packlog.productNo = this.trimStr(productno);
    packlog.boxCode = boxCode;
    packlog.productCodes = productCodes;
    packlog.productQuantity = productCodes.length;
    packlog.packTime = new Date();
    packlog.status = 0; // 待确认状态
    packlog.source = 'normal'; // 生产线上传的收箱数据，来源为普通（非米多）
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

      // 校验收箱数据完整性：箱码非空、产品数量大于0
      if (!packLog.boxCode) {
        throw new Error('收箱数据缺少箱码，收箱失败');
      }
      if (!packLog.productCodes?.length) {
        throw new Error('收箱数据产品数量为0，收箱失败');
      }

      this.logger.info(
        `开始处理封箱确认，封箱ID: ${packLog.id}, 产品码数量: ${packLog.productCodes.length}`
      );

      // 查看是否已经有相同箱码收箱的记录
      // 注意：用仓库（事务外一致读）而非 queryRunner 做检查——SERIALIZABLE 下 queryRunner 读是加锁读，
      // 会与同箱的并发收箱/后续写相互阻塞导致锁等待超时
      const existingPackLog = await this.itemCodePackLogEntity.findOne({
        where: { boxCode: packLog.boxCode, status: 1 },
      });
      if (existingPackLog) {
        // 兼容历史“未知箱占位”记录（旧 getInfoByBoxCode 逻辑创建：source=miduo 且无产品码）
        // 这类占位不含真实产品、仅标记“该箱未在本系统建档”，不应阻塞后续真实收箱
        const isPlaceholder =
          existingPackLog.source === 'miduo' &&
          !existingPackLog.productCodes?.length;
        if (isPlaceholder) {
          this.logger.warn(
            `箱码${packLog.boxCode}存在历史米多占位记录(ID:${existingPackLog.id})，忽略占位并继续收箱`
          );
          await queryRunner.manager.update(
            ItemCodePackLogEntity,
            { id: existingPackLog.id },
            {
              status: 2, // 已撤销：占位被真实收箱替换
              remark: `被箱码${packLog.boxCode}的真实收箱替换，原为未知箱占位记录`,
            }
          );
        } else {
          this.logger.error(
            `箱码${packLog.boxCode}已存在，且已成功打包，请勿重复打包`
          );
          throw new Error(
            `箱码${packLog.boxCode}已存在，且已成功打包，请勿重复打包`
          );
        }
      }

      //查找产品信息
      // 货号两侧残留空白会导致精确匹配落空（MySQL 8 的 utf8mb4_0900_ai_ci 为 NO PAD 规则，
      // '=' 不忽略尾随空格）：产线上传值与产品建档值都可能带空格，统一 trim 后匹配
      const productNo = this.trimStr(packLog.productNo);
      let product = await this.productProductEntity.findOne({
        // where: { productno: packLog.productNo },
        where: { catNumber: productNo },
      });
      // 产品表历史货号也可能带尾随空格（如 'MS3-002-6 '），精确匹配不中时用 TRIM 兜底
      if (!product && productNo) {
        product = await this.productProductEntity
          .createQueryBuilder('p')
          .where('TRIM(p.catNumber) = :catNumber', { catNumber: productNo })
          .getOne();
      }

      if (!product) {
        this.logger.error(`未找到产品信息: ${packLog.productNo}`);
        throw new Error('未找到对应产品信息');
      }
      // 回写归一化后的货号，避免历史带空格数据继续扩散
      packLog.productNo = productNo;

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

      // 2. 分类处理：分为可入箱的码和已提前出库的码
      const existingCodeValues = new Set(existingCodes.map(c => c.codeValue));
      const packableCodes: string[] = [];
      const departedCodes: string[] = [];

      // 找出不存在的产品码
      for (const code of packLog.productCodes) {
        if (!existingCodeValues.has(code)) {
          departedCodes.push(code);
        }
      }

      // 检查已存在的产品码状态
      for (const codeEntity of existingCodes) {
        if (codeEntity.status === 0) {
          packableCodes.push(codeEntity.codeValue);
        } else {
          departedCodes.push(codeEntity.codeValue);
        }
      }

      const isDelayedReconciliation = departedCodes.length > 0;

      this.logger.info(
        `产品码分类完成，可入箱: ${packableCodes.length} 个，已提前出库: ${departedCodes.length} 个`
      );

      // 3. 对可入箱的码执行批量更新
      if (packableCodes.length > 0) {
        const updateResult = await queryRunner.manager.update(
          ItemCodeCodeEntity,
          {
            codeValue: In(packableCodes),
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

        if (updateResult.affected !== packableCodes.length) {
          this.logger.warn(
            `产品码更新数量不匹配: 预期 ${packableCodes.length} 个，实际更新 ${updateResult.affected} 个`
          );
        }
      }

      // 4. 对已提前出库的码，仅关联箱码（用于追溯），不改其他已有状态
      if (departedCodes.length > 0) {
        this.logger.info(
          `对 ${departedCodes.length} 个已提前出库的产品码关联箱码: ${packLog.boxCode}`
        );
        await queryRunner.manager.update(
          ItemCodeCodeEntity,
          {
            codeValue: In(departedCodes),
          },
          {
            relatedBoxCode: packLog.boxCode,
          }
        );
      }

      this.logger.info('产品码状态更新完成');

      // 5. 处理库存更新信息（只增加实际入箱部分的库存）
      const actualPackQuantity = packableCodes.length;
      this.logger.info(`开始处理库存更新，实际入箱数量: ${actualPackQuantity}`);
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

      // 更新库存数量（只加实际入箱的数量）
      const oldQuantity = stock.currentStockQuantity;
      const newQuantity = oldQuantity + actualPackQuantity;
      const totalProductionQuantity =
        stock.totalProductionQuantity + actualPackQuantity;
      await queryRunner.manager.update(InventoryStockEntity, stock.id, {
        currentStockQuantity: newQuantity,
        totalProductionQuantity,
      });
      // 更新库存记录 增加变动记录
      if (actualPackQuantity > 0) {
        await queryRunner.manager.save(InventoryAdjustEntity, {
          dealerId: 1,
          productId: packLog.productId,
          adjustType: 1,
          adjustQuantity: actualPackQuantity,
          beforeStockQuantity: oldQuantity,
          afterStockQuantity: newQuantity,
          operatorId: 0,
          operatorName: '系统',
          reason: isDelayedReconciliation ? '延迟收箱(仅实际入箱部分)' : '收箱',
        });
      }
      this.logger.info(
        `库存更新完成: ${oldQuantity} -> ${newQuantity} (增加 ${actualPackQuantity})，累计产量更新完成: ${totalProductionQuantity}`
      );

      // 6. 更新封箱信息状态
      await queryRunner.manager.update(
        ItemCodePackLogEntity,
        { id: packLog.id },
        {
          status: 1,
          confirmTime: new Date(),
          currentDealerId: dealer.id,
          currentDealerName: dealer.name,
          packStatus: isDelayedReconciliation ? 2 : 1, // 有提前出库则标记为已拆箱
          reconcileType: isDelayedReconciliation ? 1 : 0,
          alreadyDepartedCodes: isDelayedReconciliation ? departedCodes : null,
        }
      );
      this.logger.info(`封箱确认完成，封箱ID: ${packLog.id}${isDelayedReconciliation ? '（延迟收包核对模式）' : ''}`);
    } catch (error) {
      this.logger.error('封箱确认过程中发生错误', {
        error: error.message,
        stack: error.stack,
        packLogId: packLog?.id,
        productCodes: packLog?.productCodes?.length,
      });

      throw new Error(`封箱确认失败: ${error.message}`);
    }
  }

  async bind(params: CodeRelationRequestDTO): Promise<CodeRelationResponseDTO> {
    let packLog: ItemCodePackLogEntity;
    try {
      packLog = await this.savePackLog(params);
    } catch (error) {
      this.logger.error('保存封箱信息失败', error);
      const msg = error?.message || String(error);
      return {
        return_code: '1',
        return_data: [
          {
            code: '1',
            smallSerialNumber: '',
            msg: '保存封箱信息出错: ' + msg,
          },
        ],
        return_message: '保存封箱信息失败' + msg,
      };
    }
    try {
      await this.relation(packLog);
    } catch (error) {
      const msg = error?.message || String(error);
      await this.itemCodePackLogEntity.update(packLog.id, {
        errorMessage: msg,
        status: 3,
      });

      return {
        return_code: '1',
        return_data: [
          {
            code: '1',
            smallSerialNumber: '',
            msg,
          },
        ],
        return_message: `绑定关系失败: ${msg}`,
      };
    }
    return {
      return_code: '0',
      return_data: [],
      return_message: '绑定关系成功',
    };
  }
}
