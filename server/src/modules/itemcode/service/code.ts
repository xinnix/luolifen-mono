import { Provide, Inject, Logger, ILogger } from '@midwayjs/core';
import {
  BaseService,
  CoolCommException,
  CoolTransaction,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Not, Repository, QueryRunner } from 'typeorm';
import { ItemCodeCodeEntity } from '../entity/code';
import { ProductProductEntity } from '../../product/entity/product';
import {
  BatchCheckRequestDTO,
  BatchCheckResponseDTO,
  BatchCheckResultItemDTO,
} from '../dto/code';
import { ItemCodePackLogEntity } from '../entity/packlog';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { InventoryStockEntity } from '../../inventory/entity/stock';
import { InventoryAdjustEntity } from '../../inventory/entity/adjust';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { WarningWarningService } from '../../warning/service/warning';
import * as crypto from 'crypto';

/**
 * 箱码格式：X + 年月日(6位) + 字母(2位) + 序列号(4位)
 * 产品码固定 8 位、米多码 8 位数字，长度即互斥
 */
const BOX_CODE_PATTERN = /^X\d{6}[A-Z]{2}\d{4}$/;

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

  @InjectEntityModel(InventoryStockEntity)
  inventoryStockEntity: Repository<InventoryStockEntity>;

  @InjectEntityModel(InventoryAdjustEntity)
  inventoryAdjustEntity: Repository<InventoryAdjustEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @Logger()
  logger: ILogger;

  @Inject()
  warningWarningService: WarningWarningService;

  async getInfoByCode(code: string, source?: string, operatorId?: number) {
    let operator = null;
    if (operatorId) {
      operator = await this.baseSysUserEntity.findOne({
        where: { id: operatorId },
      });
    }

    let codeInfo = await this.itemCodeCodeEntity.findOne({
      where: { codeValue: code },
    });
    // 码是否已被销毁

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

        if (operator) {
          codeInfo.currentDealerId = operator.dealerId;
          codeInfo.currentDealerName = operator.dealerName;
          await this.itemCodeCodeEntity.save(codeInfo);
        }

        return codeInfo;
      } else {
        throw new CoolCommException('未找到该码信息');
      }
    }

    if (codeInfo?.isDestroyed) {
      throw new CoolCommException('该码已被销毁');
    }

    if (codeInfo?.parentCodeValue) {
      throw new CoolCommException('该码已被装套盒无法单独扫码');
    }

    if (codeInfo.currentDealerId !== operator.dealerId) {
      await this.warningWarningService.createWarning({
        dealerId: 1, // 窜货预警处理单位都是总部
        warningType: 'CROSS_AREA',
        level: 1,
        detail: `产品码：${codeInfo.codeValue}，应在${codeInfo.currentDealerName},却在${operator.dealerName}被扫码`,
      });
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
      // 产品被删除后回查不到，兜底用码上冗余存储的名称/货号
      productName: productInfo?.name ?? codeInfo.productName,
      catNumber: productInfo?.catNumber ?? codeInfo.catNumber,
      spec: productInfo?.spec,
      batchNo: productInfo?.batchNo,
    };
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
   * @param productNo 产品编号
   * @param excludeCodes 排除的码列表
   * @param includeMiduoCode 是否混入米多码
   */
  public async getUnusedCodes(
    count: number,
    productNo: string,
    includeMiduoCode = false,
    excludeCodes?: string[]
  ): Promise<string[]> {
    // 先找到产品
    const product = await this.productProductEntity.findOne({
      where: {
        catNumber: productNo,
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

    // 根据参数控制是否混入米多码
    if (includeMiduoCode) {
      const miduoRatio = 0.3; // 30%的米多码混入比例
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

    // 分离箱码和产品码（箱码：X + 年月日6位 + 字母2位 + 序列号4位；产品码固定8位，长度互斥）
    const boxCodes = uniqueCodes.filter(code => BOX_CODE_PATTERN.test(code));
    const productCodes = uniqueCodes.filter(
      code => !BOX_CODE_PATTERN.test(code)
    );

    // 查询箱码信息
    if (boxCodes.length > 0) {
      const boxEntities = await this.itemCodePacklogEntity.find({
        where: { boxCode: In(boxCodes) },
      });
      // 同一 boxCode 多行时取 id 最新一条（撤销重收后最新行才是当前有效箱）
      const boxMap = new Map<string, ItemCodePackLogEntity>();
      for (const e of boxEntities) {
        const cur = boxMap.get(e.boxCode);
        if (!cur || e.id > cur.id) boxMap.set(e.boxCode, e);
      }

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
        if (entity.exceptionPending === 1) {
          invalidCodes.push({ code, reason: '收货异常挂起' });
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
        if (entity.isQualityIssue) {
          invalidCodes.push({ code, reason: '质量问题产品，无法出库销售' });
          continue;
        }
        if (entity.transferStatus === 1) {
          invalidCodes.push({ code, reason: '流转中' });
          continue;
        }
        if (entity.exceptionPending === 1) {
          invalidCodes.push({ code, reason: '收货异常挂起' });
          continue;
        }

        // 发箱内码：所属整箱若处于收货异常挂起状态，一并判无效
        if (entity.relatedBoxCode) {
          const pendingBox = await this.itemCodePacklogEntity
            .createQueryBuilder()
            .where('boxCode = :boxCode', { boxCode: entity.relatedBoxCode })
            .andWhere('status = 1')
            .andWhere('packStatus = 1')
            .andWhere('exceptionPending = 1')
            .orderBy('id', 'DESC')
            .getOne();
          if (pendingBox) {
            invalidCodes.push({
              code,
              reason: `所属箱码${entity.relatedBoxCode}收货异常挂起`,
            });
            continue;
          }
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

  /**
   * 快速绑定产品码并增加库存（事务处理）
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async bindProductWithStock(
    params: {
      code: string;
      productId: number;
      productName: string;
      brandId: number;
      brandName: string;
      catNumber: string;
      source: 'normal' | 'miduo';
      targetDealerId: number; // 收货经销商（目标经销商）
      operatorId?: number;
      operatorName?: string;
    },
    queryRunner?: QueryRunner
  ) {
    const {
      code,
      productId,
      productName,
      brandId,
      brandName,
      catNumber,
      source,
      targetDealerId,
      operatorId,
      operatorName,
    } = params;
    let currentUserDealerId = null;
    let currentUserDealerName = null;

    try {
      // 获取当前操作用户的经销商信息作为发货方
      if (operatorId) {
        const currentUser = await queryRunner.manager.findOne(
          BaseSysUserEntity,
          {
            where: { id: operatorId },
          }
        );
        if (currentUser) {
          currentUserDealerId = currentUser.dealerId;
          currentUserDealerName = currentUser.dealerName;
        }
      }

      this.logger.info(
        `开始快速绑定产品码: ${code}, 产品ID: ${productId}, 目标经销商ID: ${targetDealerId}, 发货经销商ID: ${currentUserDealerId}`
      );

      // 1. 检查码是否存在
      let codeEntity = await queryRunner.manager.findOne(ItemCodeCodeEntity, {
        where: { codeValue: code },
      });

      // 2. 如果码不存在，创建新码（主要针对米多码）
      if (!codeEntity) {
        if (source === 'miduo') {
          this.logger.info(`创建新的米多码: ${code}`);
          codeEntity = new ItemCodeCodeEntity();
          codeEntity.codeValue = code;
          codeEntity.type = 'product';
          codeEntity.source = 'miduo';
          codeEntity.status = 1;
          codeEntity.productId = productId;
          codeEntity.productName = productName;
          codeEntity.brandId = brandId;
          codeEntity.brandName = brandName;
          codeEntity.catNumber = catNumber;
          // 绑定时间
          codeEntity.bindTime = new Date();
          codeEntity.transferStatus = 0;
          codeEntity.currentDealerId = currentUserDealerId; // 设置为当前用户的经销商
          codeEntity.currentDealerName = currentUserDealerName; // 设置为当前用户的经销商名称
          codeEntity.isSold = 0;

          codeEntity = await queryRunner.manager.save(
            ItemCodeCodeEntity,
            codeEntity
          );
          this.logger.info(`米多码创建成功: ${code}, ID: ${codeEntity.id}`);
        } else {
          throw new CoolCommException('产品码不存在，无法绑定');
        }
      } else {
        // 3. 检查码的状态是否允许绑定
        if (codeEntity.isSold) {
          throw new CoolCommException('该产品码已售出，无法绑定');
        }
        if (codeEntity.transferStatus === 1) {
          throw new CoolCommException('该产品码正在流转中，无法绑定');
        }

        // 检查码是否已经绑定了产品
        if (codeEntity.status === 1 && codeEntity.productId) {
          throw new CoolCommException(
            `该产品码已绑定产品 "${codeEntity.productName}"，无法重复绑定`
          );
        }

        this.logger.info(`更新现有产品码: ${code}, ID: ${codeEntity.id}`);
        // 4. 更新码信息
        await queryRunner.manager.update(ItemCodeCodeEntity, codeEntity.id, {
          productId: productId,
          productName: productName,
          brandId: brandId,
          brandName: brandName,
          catNumber: catNumber,
          // 绑定时间
          bindTime: new Date(),
          currentDealerId: currentUserDealerId, // 设置为当前用户的经销商
          currentDealerName: currentUserDealerName, // 设置为当前用户的经销商名称
          status: 1, // 确保状态为已绑定
          updateTime: new Date(),
        });
      }

      // 5. 查找当前用户经销商信息（发货方）
      const currentDealer = await queryRunner.manager.findOne(
        DealerDealerEntity,
        {
          where: { id: currentUserDealerId },
        }
      );

      if (!currentDealer) {
        throw new CoolCommException('未找到当前用户的经销商信息');
      }

      this.logger.info(`发货经销商: ${currentDealer.name}`);

      // 6. 处理库存更新（更新发货经销商的库存）
      this.logger.info('开始处理发货经销商库存更新');
      let stock = await queryRunner.manager.findOne(InventoryStockEntity, {
        where: {
          productId: productId,
          dealerId: currentUserDealerId, // 使用当前用户的经销商ID
        },
      });

      // 如果库存记录不存在，创建新的库存记录
      if (!stock) {
        this.logger.info('库存记录不存在，创建新记录');
        const product = await queryRunner.manager.findOne(
          ProductProductEntity,
          {
            where: { id: productId },
          }
        );

        if (!product) {
          throw new CoolCommException('未找到产品信息');
        }

        stock = new InventoryStockEntity();
        stock.productId = productId;
        stock.dealerId = currentUserDealerId; // 使用当前用户的经销商ID
        stock.currentStockQuantity = 0;
        stock.totalProductionQuantity = 0;
        stock.minimumStockWarningValue = 0;
        stock.productName = product.name;
        stock.productNo = product.productno;
        stock.dealerName = currentDealer.name; // 使用当前用户的经销商名称
        stock = await queryRunner.manager.save(InventoryStockEntity, stock);
        this.logger.info(`创建库存记录成功，ID: ${stock.id}`);
      }

      // 7. 更新库存数量
      const oldQuantity = stock.currentStockQuantity;
      const newQuantity = oldQuantity + 1;
      const totalProductionQuantity = stock.totalProductionQuantity + 1;

      await queryRunner.manager.update(InventoryStockEntity, stock.id, {
        currentStockQuantity: newQuantity,
        totalProductionQuantity: totalProductionQuantity,
      });

      // 8. 添加库存调整记录
      await queryRunner.manager.save(InventoryAdjustEntity, {
        dealerId: currentUserDealerId, // 使用当前用户的经销商ID
        productId: productId,
        adjustType: 1, // 入库
        adjustQuantity: 1,
        beforeStockQuantity: oldQuantity,
        afterStockQuantity: newQuantity,
        reason: `快速绑定产品码: ${code}`,
        operatorId: operatorId || 0,
        operatorName: operatorName || '系统',
        createTime: new Date(),
      });

      this.logger.info(
        `库存更新完成: ${oldQuantity} -> ${newQuantity} (增加 1)，产品码: ${code}`
      );

      return {
        success: true,
        codeId: codeEntity.id,
        message: '绑定成功并增加库存',
      };
    } catch (error) {
      this.logger.error('快速绑定过程中发生错误', {
        error: error.message,
        stack: error.stack,
        code,
        productId,
        targetDealerId,
        currentUserDealerId,
      });

      // 重新抛出错误，让 @CoolTransaction 装饰器处理回滚
      throw new CoolCommException(`快速绑定失败: ${error.message}`);
    }
  }

  /**
   * 撤销绑定并减少库存（事务处理）
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async unbindProductWithStock(
    params: {
      code: string;
      operatorId?: number;
      operatorName?: string;
      reason?: string;
    },
    queryRunner?: QueryRunner
  ) {
    const { code, operatorId, operatorName, reason } = params;
    let currentUserDealerId = null;

    try {
      // 获取当前操作用户的经销商信息
      if (operatorId) {
        const currentUser = await queryRunner.manager.findOne(
          BaseSysUserEntity,
          {
            where: { id: operatorId },
          }
        );
        if (currentUser) {
          currentUserDealerId = currentUser.dealerId;
        }
      }

      this.logger.info(
        `开始撤销绑定产品码: ${code}, 当前用户经销商ID: ${currentUserDealerId}`
      );

      // 1. 查找码信息
      const codeEntity = await queryRunner.manager.findOne(ItemCodeCodeEntity, {
        where: { codeValue: code },
      });

      if (!codeEntity) {
        throw new CoolCommException('产品码不存在');
      }

      if (!codeEntity.productId) {
        throw new CoolCommException('该码未绑定产品，无需撤销');
      }

      if (codeEntity.currentDealerId !== currentUserDealerId) {
        throw new CoolCommException('该码不在当前经销商，无法撤销绑定');
      }

      const productId = codeEntity.productId;
      this.logger.info(`找到产品码: ${code}, 产品ID: ${productId}`);

      // 2. 处理库存减少（减少当前用户经销商的库存）
      this.logger.info('开始处理当前用户经销商库存减少');
      const stock = await queryRunner.manager.findOne(InventoryStockEntity, {
        where: {
          productId: productId,
          dealerId: currentUserDealerId, // 使用当前用户的经销商ID
        },
      });

      if (!stock) {
        throw new CoolCommException('库存记录不存在');
      }

      const oldQuantity = stock.currentStockQuantity;
      const newQuantity = Math.max(0, oldQuantity - 1); // 确保库存不为负数

      // 如果库存不足，记录警告
      if (oldQuantity < 1) {
        this.logger.warn('库存不足警告', {
          dealerId: currentUserDealerId,
          productId,
          requestedQuantity: 1,
          currentQuantity: oldQuantity,
        });
      }

      await queryRunner.manager.update(InventoryStockEntity, stock.id, {
        currentStockQuantity: newQuantity,
      });

      // 3. 添加库存调整记录
      await queryRunner.manager.save(InventoryAdjustEntity, {
        dealerId: currentUserDealerId, // 使用当前用户的经销商ID
        productId: productId,
        adjustType: 2, // 出库
        adjustQuantity: 1,
        beforeStockQuantity: oldQuantity,
        afterStockQuantity: newQuantity,
        reason: reason || `撤销绑定产品码: ${code}`,
        operatorId: operatorId || 0,
        operatorName: operatorName || '系统',
        createTime: new Date(),
      });

      this.logger.info(
        `库存减少完成: ${oldQuantity} -> ${newQuantity} (减少 1)，产品码: ${code}`
      );

      // 4. 处理码信息
      if (codeEntity.source === 'miduo') {
        // 米多码直接删除
        this.logger.info(`删除米多码: ${code}`);
        await queryRunner.manager.remove(ItemCodeCodeEntity, codeEntity);
      } else {
        // 系统码清除绑定信息
        this.logger.info(`清除系统码绑定信息: ${code}`);
        await queryRunner.manager.update(ItemCodeCodeEntity, codeEntity.id, {
          productId: null,
          productName: null,
          catNumber: null,
          status: 0, // 重置为未绑定状态
          updateTime: new Date(),
        });
      }

      return {
        success: true,
        message: '撤销绑定成功并减少库存',
      };
    } catch (error) {
      this.logger.error('撤销绑定过程中发生错误', {
        error: error.message,
        stack: error.stack,
        code,
        currentUserDealerId,
      });

      // 重新抛出错误，让 @CoolTransaction 装饰器处理回滚
      throw new CoolCommException(`撤销绑定失败: ${error.message}`);
    }
  }

  /**
   * 搜索产品
   */
  async searchProducts(params: {
    keyword: string;
    limit?: number;
    brandIds?: number[];
  }) {
    const { keyword, limit = 50, brandIds } = params;

    if (!keyword || keyword.length < 2) {
      return [];
    }

    const qb = this.productProductEntity
      .createQueryBuilder('product')
      .where(
        '(product.name LIKE :keyword OR product.productno LIKE :keyword OR product.catNumber LIKE :keyword)',
        {
          keyword: `%${keyword}%`,
        }
      )
      .andWhere('product.status = :status', { status: 1 }); // 只查询启用的产品

    // 仅在传入非空品牌列表时才按品牌过滤，避免 brandIds 为 undefined/空数组时生成 IN () 非法 SQL
    if (brandIds && brandIds.length > 0) {
      qb.andWhere('product.brandId IN (:...brandIds)', { brandIds });
    }

    const products = await qb.limit(limit).getMany();

    return products.map(product => ({
      id: product.id,
      name: product.name,
      productno: product.productno,
      catNumber: product.catNumber,
      brandId: product.brandId,
      brandName: product.brandName,
    }));
  }

  /**
   * 分页查询拆箱产品码（使用JOIN查询）
   * 拆箱定义：1) relatedBoxCode 为空；2) 关联的箱码 packStatus=2
   */
  async pageUnboxed(params: {
    productId?: number;
    currentDealerId?: number;
    transferStatus?: number;
    codeValue?: string;
    page: number;
    size: number;
  }) {
    const {
      productId,
      currentDealerId,
      transferStatus,
      codeValue,
      page,
      size,
    } = params;

    // 构建查询
    const queryBuilder = this.itemCodeCodeEntity.createQueryBuilder('code');

    // LEFT JOIN packlog 表
    queryBuilder.leftJoin(
      ItemCodePackLogEntity,
      'packlog',
      'code.relatedBoxCode = packlog.boxCode'
    );

    // 查询条件
    if (productId) {
      queryBuilder.andWhere('code.productId = :productId', { productId });
    }

    if (currentDealerId) {
      queryBuilder.andWhere('code.currentDealerId = :currentDealerId', {
        currentDealerId,
      });
    }

    if (transferStatus !== undefined) {
      queryBuilder.andWhere('code.transferStatus = :transferStatus', {
        transferStatus,
      });
    }

    if (codeValue) {
      queryBuilder.andWhere('code.codeValue LIKE :codeValue', {
        codeValue: `%${codeValue}%`,
      });
    }

    // 拆箱条件：relatedBoxCode 为空 OR packlog.packStatus = 2
    queryBuilder.andWhere(
      '(code.relatedBoxCode IS NULL OR packlog.packStatus = 2)'
    );

    // 排除已销毁的码（与 code.page、扫码 getInfoByCode 保持一致）
    queryBuilder.andWhere('code.isDestroyed = 0');

    // 排除已售出的码（库存详情不应展示已出售的散件）
    queryBuilder.andWhere('code.isSold = 0');

    // 排序
    queryBuilder.orderBy('code.updateTime', 'DESC');

    // 分页
    const total = await queryBuilder.getCount();
    const list = await queryBuilder
      .skip((page - 1) * size)
      .take(size)
      .getMany();

    return {
      list,
      pagination: {
        page,
        size,
        total,
      },
    };
  }

  /**
   * 对 code 进行 AES 加密并转为 base64url
   * 与 batch.ts 中的 encryptCode 逻辑保持一致
   */
  encryptCode(code: string) {
    const base64ToBase64URL = base64 => {
      return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    };
    const key = '1234567890123456';
    const iv = '1234567890123456';
    const cipher = crypto.createCipheriv('aes-128-cbc', key, iv);
    let encrypted = cipher.update(code, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return base64ToBase64URL(encrypted);
  }

  /**
   * 获取码的二维码 URL（含加密参数）
   */
  async getQrUrl(code: string): Promise<string> {
    const encrypted = this.encryptCode(code);
    return `https://yima.luolifen.cn/verify/${encrypted}`;
  }
}
