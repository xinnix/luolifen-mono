import { Inject, Provide, Logger } from '@midwayjs/core';
import {
  BaseService,
  CoolCommException,
  CoolTransaction,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Like, QueryRunner, Repository } from 'typeorm';
import { InventoryTransferEntity } from '../entity/transfer';
import { ItemCodeCodeEntity } from '../../itemcode/entity/code';
import { ConfConfEntity } from '../../globalConf/entity/conf';
import { CoolEventManager } from '@cool-midway/core';
import { InventoryStockEntity } from '../entity/stock';
import { InventoryAdjustEntity } from '../entity/adjust';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { ItemCodePackLogEntity } from '../../itemcode/entity/packlog';
import { UserInfoEntity } from '../../user/entity/info';
import { ProductProductEntity } from '../../product/entity/product';
import { ILogger } from '@midwayjs/logger';
import { InventoryStockService } from './stock';
// import { InventoryTransferDetailEntity } from '../entity/transferDetail';

/**
 * 流转状态枚举
 */
enum TransferStatus {
  IN_TRANSIT = 0, // 流转中
  COMPLETED = 1, // 已完成
  STAGING = 2, // 暂存中
  REVOKED = 3, // 已撤销
}

/**
 * 流转类型枚举
 */
enum TransferType {
  NORMAL = 0, // 正常
  RETURN = 1, // 退货
  ALLOCATION = 2, // 调拨
}

/**
 * 箱码状态枚举
 */
enum BoxStatus {
  PACKED = 1, // 整箱
  UNPACKED = 2, // 拆箱
}

/**
 * 经销商类型枚举
 */
enum DealerType {
  HEADQUARTERS = 1, // 总部
}

/**
 * 码流转状态枚举
 */
enum CodeTransferStatus {
  IN_WAREHOUSE = 0, // 在仓库
  IN_TRANSIT = 1, // 在途
}

/**
 * 包装状态枚举
 */
enum PackStatus {
  PACKED = 1, // 已打包
  UNPACKED = 2, // 已拆包
}

/**
 * 扫描项类型
 */
interface ScannedItem {
  type: 'box' | 'product';
  code: string;
  status?: BoxStatus;
  productId?: number;
  productName?: string;
  catNumber?: string;
  productCodes?: string[];
}

/**
 * 出库参数接口
 */
interface OutBoundParams {
  id?: number;
  toDealerId: number;
  scannedItems: ScannedItem[];
  type: TransferType;
  remark?: string;
  senderId: number;
  logisticsNo?: string;
  logisticsCompany?: string;
  transferOrderNumber: string;
  brandId?: number;
  brandName?: string;
}

/**
 * 产品统计信息
 */
interface ProductStat {
  productName: string;
  packedBoxCount: number;
  unpackedProductCount: number;
  totalProductCount: number;
  catNumber: string;
}

/**
 * 产品统计映射
 */
interface ProductStats {
  [productId: string]: ProductStat;
}

/**
 * 库存流转
 */
@Provide()
export class InventoryTransferService extends BaseService {
  @InjectEntityModel(InventoryTransferEntity)
  transferEntity: Repository<InventoryTransferEntity>;

  // @InjectEntityModel(InventoryTransferDetailEntity)
  // transferDetailEntity: Repository<InventoryTransferDetailEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(InventoryStockEntity)
  stockEntity: Repository<InventoryStockEntity>;

  @InjectEntityModel(InventoryStockEntity)
  inventoryStockEntity: Repository<InventoryStockEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(ItemCodePackLogEntity)
  itemCodePacklogEntity: Repository<ItemCodePackLogEntity>;

  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProdectEntity: Repository<ProductProductEntity>;

  @InjectEntityModel(InventoryAdjustEntity)
  inventoryAdjustEntity: Repository<InventoryAdjustEntity>;

  @Inject()
  coolEventManager: CoolEventManager;

  @Inject()
  inventoryStockService: InventoryStockService;

  @Logger()
  logger: ILogger;

  /**
   * 快捷退货入库
   * 从源经销商出库并自动确认收货入库到当前经销商
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async quickReturnInbound(params: any, queryRunner?: QueryRunner) {
    const {
      fromDealerId,
      scannedItems,
      remark,
      operatorId,
      logisticsNo,
      logisticsCompany,
      transferOrderNumber,
      brandId,
      brandName,
    } = params;

    const manager = queryRunner
      ? queryRunner.manager
      : this.transferEntity.manager;

    // 获取操作员信息
    const operator = await manager.findOne(this.baseSysUserEntity.target, {
      where: { id: operatorId },
    });
    const operatorName = operator?.name || '未知';
    if (!operator) {
      throw new CoolCommException('操作员不存在');
    }
    const toDealerId = operator.dealerId; // 当前操作员所在经销商为目标经销商

    // 获取源经销商和目标经销商信息
    const fromDealer = await manager.findOne(this.dealerDealerEntity.target, {
      where: { id: fromDealerId },
    });
    if (!fromDealer) {
      throw new CoolCommException('源经销商不存在');
    }
    const toDealer = await manager.findOne(this.dealerDealerEntity.target, {
      where: { id: toDealerId },
    });
    if (!toDealer) {
      throw new CoolCommException('目标经销商不存在');
    }

    // 验证产品码和箱码至少有一个
    if (scannedItems.length === 0) {
      throw new CoolCommException('至少选择一件商品');
    }

    const scannedMetadata = scannedItems;

    // 分离箱码和产品码
    const packedBoxCodes = scannedItems
      .filter(item => item.type === 'box' && item.status === 1)
      .map(item => item.code);
    const unpackedBox = scannedItems.filter(
      item => item.type === 'box' && item.status === 2
    );
    const productCodes = scannedItems
      .filter(item => item.type === 'product')
      .map(item => item.code);

    unpackedBox.forEach(item => {
      productCodes.push(...item.productCodes);
    });

    // 获取箱码和产品码实体信息
    const boxCodesEntity = await manager.find(
      this.itemCodePacklogEntity.target,
      {
        where: {
          boxCode: In(packedBoxCodes),
        },
      }
    );
    const productCodesEntity = await manager.find(
      this.itemCodeCodeEntity.target,
      {
        where: {
          codeValue: In(productCodes),
        },
      }
    );

    // 在途状态判断
    const boxCodesInTransit = boxCodesEntity.filter(
      item => item.transferStatus === 1
    );
    if (boxCodesInTransit.length > 0) {
      throw new CoolCommException(
        `箱码${boxCodesInTransit
          .map(item => item.boxCode)
          .join(',')}已在运输状态，不能退货`
      );
    }
    const productCodesInTransit = productCodesEntity.filter(
      item => item.transferStatus === 1
    );
    if (productCodesInTransit.length > 0) {
      throw new CoolCommException(
        `产品码${productCodesInTransit
          .map(item => item.codeValue)
          .join(',')}已在运输状态，不能退货`
      );
    }

    // 判断箱码和产品码是否在源经销商
    const boxCodesNotInDealer = boxCodesEntity.filter(
      item => item.currentDealerId !== fromDealerId
    );
    const productCodesNotInDealer = productCodesEntity.filter(
      item => item.currentDealerId !== fromDealerId
    );

    if (boxCodesNotInDealer.length > 0 || productCodesNotInDealer.length > 0) {
      throw new CoolCommException(
        `箱码${boxCodesNotInDealer
          .map(item => item.boxCode)
          .join(',')}或产品码${productCodesNotInDealer
          .map(item => item.codeValue)
          .join(',')}不在源经销商`
      );
    }

    // 退货期限校验：产品超期后不能退货
    const conf = await manager.getRepository(ConfConfEntity).findOne({ where: {} });
    const returnThreshold = conf?.productReturnDaysThreshold;
    if (returnThreshold) {
      const allReturnItemCodes: string[] = [];
      for (const metadata of scannedMetadata) {
        if (metadata.type === 'box') {
          allReturnItemCodes.push(...(metadata.productCodes || []));
        } else if (metadata.type === 'product') {
          allReturnItemCodes.push(metadata.code);
        }
      }

      if (allReturnItemCodes.length > 0) {
        const returnCodeEntities = await manager.find(this.itemCodeCodeEntity.target, {
          where: { codeValue: In(allReturnItemCodes) },
        });

        const overdueItems = returnCodeEntities
          .filter(item => item.transferStartTime)
          .map(item => ({
            code: item.codeValue,
            daysDiff: Math.floor(
              (Date.now() - new Date(item.transferStartTime).getTime()) /
                (1000 * 60 * 60 * 24)
            ),
          }))
          .filter(item => item.daysDiff > returnThreshold);

        if (overdueItems.length > 0) {
          const detail = overdueItems
            .slice(0, 20)
            .map(item => `${item.code}(${item.daysDiff}天)`)
            .join(', ');
          throw new CoolCommException(
            `以下产品码已超过退货期限（${returnThreshold}天）：${detail}${
              overdueItems.length > 20 ? ' 等' : ''
            }，超期产品不能退货`
          );
        }
      }
    }

    // 找到产品对应的箱码（用于拆包状态更新）
    const unpackProduct = await manager.find(this.itemCodeCodeEntity.target, {
      where: {
        codeValue: In(productCodes),
      },
    });
    const unpackProductBoxCodes = [
      ...new Set(unpackProduct.map(item => item.relatedBoxCode)),
    ];

    // 统计数据按产品分类
    const productStats: {
      [productId: string]: {
        productName: string;
        packedBoxCount: number;
        unpackedProductCount: number;
        totalProductCount: number;
        catNumber: string;
      };
    } = {};

    // 遍历所有扫描项进行统计
    scannedItems.forEach(item => {
      if (item.type === 'box') {
        const productId = item.productId?.toString() || 'unknown';
        const productName = item.productName || '未知产品';

        if (!productStats[productId]) {
          productStats[productId] = {
            productName,
            packedBoxCount: 0,
            unpackedProductCount: 0,
            totalProductCount: 0,
            catNumber: item.catNumber,
          };
        }

        if (item.status === 1) {
          // 整箱
          productStats[productId].packedBoxCount += 1;
          const boxProductCount = item.productCodes?.length || 0;
          productStats[productId].totalProductCount += boxProductCount;
        } else if (item.status === 2) {
          // 拆箱
          productStats[productId].unpackedProductCount +=
            item.productCodes?.length || 0;
          productStats[productId].totalProductCount +=
            item.productCodes?.length || 0;
        }
      } else if (item.type === 'product') {
        const productId = item.productId?.toString() || 'unknown';
        const productName = item.productName || '未知产品';

        if (!productStats[productId]) {
          productStats[productId] = {
            productName,
            packedBoxCount: 0,
            unpackedProductCount: 0,
            totalProductCount: 0,
            catNumber: item.catNumber,
          };
        }

        productStats[productId].unpackedProductCount += 1;
        productStats[productId].totalProductCount += 1;
      }
    });

    // 推断品牌：优先使用参数传入的品牌，否则从第一个扫描项推断
    const computedBrandId = brandId || scannedMetadata.find((item: any) => item.brandId)?.brandId;
    const computedBrandName = brandName || (computedBrandId ? scannedMetadata.find((item: any) => item.brandId === computedBrandId)?.brandName || '' : '');

    // 创建快捷退货转运记录
    const transfer = new InventoryTransferEntity();
    transfer.transferOrderNumber = transferOrderNumber;
    transfer.fromDealerId = fromDealerId;
    transfer.fromDealerName = fromDealer.name;
    transfer.toDealerId = toDealerId;
    transfer.toDealerName = toDealer.name;
    transfer.type = 1; // 退货类型
    transfer.isQuickReturn = 1; // 标记为快捷退货
    transfer.status = 1; // 直接设置为已完成，因为是自动确认
    transfer.senderId = operatorId;
    transfer.scannedMetadata = scannedMetadata;
    transfer.productStats = productStats;
    transfer.boxCodes = packedBoxCodes;
    transfer.productCodes = productCodes;
    transfer.unpackedBoxCodes = unpackProductBoxCodes;
    transfer.logisticsNo = logisticsNo;
    transfer.logisticsCompany = logisticsCompany;
    transfer.senderName = operatorName;
    transfer.senderPhone = operator.phone;
    transfer.receiverId = operatorId; // 同一人操作
    transfer.receiverName = operatorName;
    transfer.remark = remark;
    transfer.brandId = computedBrandId;
    transfer.brandName = computedBrandName;
    transfer.transferStartTime = new Date();
    transfer.transferConfirmTime = new Date(Date.now() + 1000); // 加 1s
    await manager.save(this.transferEntity.target, transfer);

    // 组装所有需要更新的产品码
    const itemCodes = [];
    for (const metadata of scannedMetadata) {
      if (metadata.type === 'box') {
        itemCodes.push(...metadata.productCodes);
      } else if (metadata.type === 'product') {
        itemCodes.push(metadata.code);
      }
    }

    // 更新产品码状态：从源经销商转移到目标经销商
    if (itemCodes.length > 0) {
      await manager.update(
        this.itemCodeCodeEntity.target,
        {
          codeValue: In(itemCodes),
        },
        {
          currentDealerId: toDealerId,
          currentDealerName: toDealer.name,
          isInStore: toDealer.isStore,
          transferStatus: 0, // 入库状态
        }
      );
    }

    // 更新拆包箱码状态
    if (unpackProductBoxCodes.length > 0) {
      await manager.update(
        this.itemCodePacklogEntity.target,
        { boxCode: In(unpackProductBoxCodes) },
        {
          packStatus: 2,
          unpackTime: new Date(),
          unpackOperatorId: operatorId,
          unpackOperatorName: operatorName,
        }
      );
    }

    // 更新整箱箱码状态
    if (packedBoxCodes.length > 0) {
      await manager.update(
        this.itemCodePacklogEntity.target,
        { boxCode: In(packedBoxCodes) },
        {
          currentDealerId: toDealerId,
          currentDealerName: toDealer.name,
          transferStatus: 0, // 入库状态
        }
      );
    }

    return transfer;
  }

  /**
   * 撤销快捷退货转运单
   * 逆向处理快捷退货的所有操作：产品码位置、库存等
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async revokeQuickReturn(
    params: { transferId: number; revokeId: number },
    queryRunner?: QueryRunner
  ) {
    const { transferId, revokeId } = params;

    const manager = queryRunner
      ? queryRunner.manager
      : this.transferEntity.manager;

    // 获取转运记录
    const transfer = await manager.findOne(this.transferEntity.target, {
      where: { id: transferId },
    });

    if (!transfer) {
      throw new CoolCommException('转运记录不存在');
    }

    // 验证是否为已完成的快捷退货转运单
    if (transfer.status !== 1) {
      throw new CoolCommException('只能撤销已完成的转运单');
    }

    if (transfer.isQuickReturn !== 1) {
      throw new CoolCommException('只能撤销快捷退货转运单');
    }

    // 获取撤销操作员信息
    const revokeOperator = await manager.findOne(
      this.baseSysUserEntity.target,
      {
        where: { id: revokeId },
      }
    );
    if (!revokeOperator) {
      throw new CoolCommException('撤销操作员不存在');
    }

    // 获取源经销商和目标经销商信息
    const fromDealer = await manager.findOne(this.dealerDealerEntity.target, {
      where: { id: transfer.fromDealerId },
    });
    const toDealer = await manager.findOne(this.dealerDealerEntity.target, {
      where: { id: transfer.toDealerId },
    });

    if (!fromDealer || !toDealer) {
      throw new CoolCommException('经销商信息不存在');
    }

    // 组装所有需要更新的产品码
    const itemCodes = [];
    const scannedMetadata = transfer.scannedMetadata;
    for (const metadata of scannedMetadata) {
      if (metadata.type === 'box') {
        itemCodes.push(...metadata.productCodes);
      } else if (metadata.type === 'product') {
        itemCodes.push(metadata.code);
      }
    }

    // 1. 将产品码从目标经销商转回源经销商
    if (itemCodes.length > 0) {
      await manager.update(
        this.itemCodeCodeEntity.target,
        {
          codeValue: In(itemCodes),
        },
        {
          currentDealerId: transfer.fromDealerId,
          currentDealerName: transfer.fromDealerName,
          isInStore: fromDealer.isStore,
          transferStatus: 0, // 入库状态
        }
      );
    }

    // 2. 恢复箱码状态
    const packedBoxCodes = transfer.boxCodes || [];
    const unpackedBoxCodes = transfer.unpackedBoxCodes || [];

    // 恢复整箱箱码状态
    if (packedBoxCodes.length > 0) {
      await manager.update(
        this.itemCodePacklogEntity.target,
        { boxCode: In(packedBoxCodes) },
        {
          currentDealerId: transfer.fromDealerId,
          currentDealerName: transfer.fromDealerName,
          transferStatus: 0, // 入库状态
        }
      );
    }

    // 恢复拆包箱码状态（重新打包）
    if (unpackedBoxCodes.length > 0) {
      await manager.update(
        this.itemCodePacklogEntity.target,
        { boxCode: In(unpackedBoxCodes) },
        {
          packStatus: 1, // 重新打包
          unpackTime: null,
          unpackOperatorId: null,
          unpackOperatorName: null,
          currentDealerId: transfer.fromDealerId,
          currentDealerName: transfer.fromDealerName,
          transferStatus: 0,
        }
      );
    }

    // 3. 更新转运记录状态为已撤销
    await manager.update(
      this.transferEntity.target,
      { id: transferId },
      {
        status: 3, // 已撤销
        revokeTime: new Date(),
        revokeId: revokeId,
        revokeName: revokeOperator.name,
      }
    );

    // 4. 发送撤销事件，用于处理库存回滚
    const updatedTransfer = await manager.findOne(this.transferEntity.target, {
      where: { id: transferId },
    });

    // 发送快捷退货撤销事件
    await this.coolEventManager.emit(
      'inventory.transfer.revokeQuickReturn',
      updatedTransfer
    );

    this.logger.info('快捷退货转运单撤销完成', {
      transferId,
      transferOrderNumber: transfer.transferOrderNumber,
      fromDealerId: transfer.fromDealerId,
      toDealerId: transfer.toDealerId,
      revokeOperatorId: revokeId,
      revokeTime: new Date(),
    });

    return updatedTransfer;
  }

  /**
   * 创建出库记录
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async outBound(params: any, queryRunner?: QueryRunner) {
    const {
      id,
      fromDealerId: paramFromDealerId,
      toDealerId,
      scannedItems,
      type,
      remark,
      senderId,
      logisticsNo,
      logisticsCompany,
      transferOrderNumber,
      brandId,
      brandName,
    } = params;

    const manager = queryRunner
      ? queryRunner.manager
      : this.transferEntity.manager;

    // 1. 验证输入参数
    this.validateScannedItems(scannedItems);

    // 2. 获取并验证出库操作员
    const sender = await manager.findOne(this.baseSysUserEntity.target, {
      where: { id: senderId },
    });
    if (!sender) {
      throw new CoolCommException('出库方不存在');
    }

    // 3. 确定源经销商：调拨（type=2）时使用前端传入的 fromDealerId，否则从操作员所属经销商推断
    let fromDealerId: number;
    let fromDealer: DealerDealerEntity;

    if (type === TransferType.ALLOCATION && paramFromDealerId) {
      fromDealerId = paramFromDealerId;
      fromDealer = await manager.findOne(this.dealerDealerEntity.target, {
        where: { id: fromDealerId },
      });
      if (!fromDealer) {
        throw new CoolCommException('源经销商不存在');
      }
    } else {
      fromDealerId = sender.dealerId;
      fromDealer = await manager.findOne(this.dealerDealerEntity.target, {
        where: { id: fromDealerId },
      });
      if (!fromDealer) {
        throw new CoolCommException('出库方经销商不存在');
      }
    }

    // 4. 验证入库方
    const toDealer = await this.validateReceiver(manager, toDealerId);

    // 5. 验证出库方和入库方不能相同
    if (fromDealerId === toDealerId) {
      throw new CoolCommException('入库方和出库方不能相同');
    }

    // 5.1 调拨授权校验：非总部仅允许在自身下辖门店之间调拨
    if (type === TransferType.ALLOCATION) {
      await this.assertAllocationAuthority(
        manager,
        sender,
        fromDealerId,
        toDealerId
      );
    }

    // 5. 处理扫描项数据（单次遍历完成所有处理）
    const {
      packedBoxCodes,
      unpackedBoxCodes,
      productCodes,
      itemCodes,
      productStats,
    } = this.processScannedItems(scannedItems);

    // 6. 验证箱码和产品码
    const { boxCodesEntity, productCodesEntity } = await this.validateCodes(
      manager,
      packedBoxCodes,
      productCodes,
      fromDealerId
    );

    // 7. 获取拆包产品对应的箱码（复用已查询的产品码实体）
    const unpackProductBoxCodes =
      this.extractUnpackedBoxCodes(productCodesEntity);

    // 8. 创建或更新流转记录
    const transfer = await this.createOrUpdateTransfer(manager, id, {
      transferOrderNumber,
      fromDealerId,
      fromDealerName: fromDealer.name,
      toDealerId,
      toDealerName: toDealer.name,
      type,
      senderId,
      senderName: sender.name,
      senderPhone: sender.phone,
      remark,
      logisticsNo,
      logisticsCompany,
      scannedMetadata: scannedItems,
      productStats,
      boxCodes: packedBoxCodes,
      productCodes,
      unpackedBoxCodes: unpackProductBoxCodes,
      brandId,
      brandName,
    });

    // 9. 更新产品码状态
    if (itemCodes.length > 0) {
      await this.updateProductCodeStatus(
        manager,
        itemCodes,
        fromDealerId === DealerType.HEADQUARTERS
      );
    }

    // 10. 更新箱码状态
    await this.updateBoxCodeStatus(
      manager,
      unpackProductBoxCodes,
      packedBoxCodes,
      transfer.senderId,
      transfer.senderName
    );

    return transfer;
  }

  /**
   * 验证扫描项
   */
  private validateScannedItems(scannedItems: ScannedItem[]): void {
    if (!Array.isArray(scannedItems) || scannedItems.length === 0) {
      throw new CoolCommException('至少选择一件商品');
    }

    scannedItems.forEach((item, index) => {
      if (!item.type || !['box', 'product'].includes(item.type)) {
        throw new CoolCommException(`第 ${index + 1} 项: 无效的 type`);
      }
      if (!item.code || typeof item.code !== 'string') {
        throw new CoolCommException(`第 ${index + 1} 项: code 不能为空`);
      }
      if (item.type === 'box' && item.status === BoxStatus.UNPACKED) {
        if (
          !Array.isArray(item.productCodes) ||
          item.productCodes.length === 0
        ) {
          throw new CoolCommException(
            `第 ${index + 1} 项: 拆箱必须包含产品码列表`
          );
        }
      }
    });
  }

  /**
   * 验证出库方
   */
  private async validateSender(
    manager: any,
    senderId: number
  ): Promise<{
    sender: BaseSysUserEntity;
    fromDealerId: number;
    fromDealer: DealerDealerEntity;
  }> {
    const sender = await manager.findOne(this.baseSysUserEntity.target, {
      where: { id: senderId },
    });

    if (!sender) {
      throw new CoolCommException('出库方不存在');
    }

    const fromDealerId = sender.dealerId;
    const fromDealer = await manager.findOne(this.dealerDealerEntity.target, {
      where: { id: fromDealerId },
    });

    if (!fromDealer) {
      throw new CoolCommException('出库方经销商不存在');
    }

    return { sender, fromDealerId, fromDealer };
  }

  /**
   * 验证入库方
   */
  private async validateReceiver(
    manager: any,
    toDealerId: number
  ): Promise<DealerDealerEntity> {
    const toDealer = await manager.findOne(this.dealerDealerEntity.target, {
      where: { id: toDealerId },
    });

    if (!toDealer) {
      throw new CoolCommException('入库方不存在');
    }

    return toDealer;
  }

  /**
   * 调拨授权校验
   * 总部（dealerId=1 或 level=0）任意调拨；区域经销商（level=1）仅限自身下辖门店之间；
   * 门店（level=2）无权调拨。
   */
  private async assertAllocationAuthority(
    manager: any,
    sender: BaseSysUserEntity,
    fromDealerId: number,
    toDealerId: number
  ): Promise<void> {
    // 总部：任意调拨（现有行为）
    if (sender.dealerId === DealerType.HEADQUARTERS) {
      return;
    }

    const senderDealer = await manager.findOne(this.dealerDealerEntity.target, {
      where: { id: sender.dealerId },
    });
    if (!senderDealer) {
      throw new CoolCommException('出库方经销商不存在');
    }
    // 总部级别（level === 0）也放行
    if (senderDealer.level === 0) {
      return;
    }

    if (senderDealer.level === 1) {
      const fromDealer = await manager.findOne(this.dealerDealerEntity.target, {
        where: { id: fromDealerId },
      });
      const toDealer = await manager.findOne(this.dealerDealerEntity.target, {
        where: { id: toDealerId },
      });
      if (!fromDealer || !toDealer) {
        throw new CoolCommException('源或目的经销商不存在');
      }
      if (
        fromDealer.parentId !== sender.dealerId ||
        toDealer.parentId !== sender.dealerId
      ) {
        throw new CoolCommException('只能在自身下辖门店之间进行调拨');
      }
      return;
    }

    // 门店等：无权调拨
    throw new CoolCommException('当前经销商无权进行调拨操作');
  }

  /**
   * 列表查询的经销商范围展开
   * 区域经销商（level=1）返回其自身及其下辖门店 id，供出库/入库列表按范围过滤；
   * 其余级别返回单元素，等价于精确匹配。
   */
  async expandDealerScopeForQuery(dealerId: number): Promise<number[]> {
    const dealer = await this.dealerDealerEntity.findOne({
      where: { id: dealerId, isDeleted: 0 },
    });
    if (dealer && dealer.level === 1) {
      const children = await this.dealerDealerEntity.find({
        where: { parentId: dealerId, isDeleted: 0 },
      });
      return [dealerId, ...children.map(c => c.id)];
    }
    return [dealerId];
  }

  /**
   * 处理扫描项数据（单次遍历）
   */
  private processScannedItems(scannedItems: ScannedItem[]) {
    const packedBoxCodes: string[] = [];
    const unpackedBoxCodes: string[] = [];
    const productCodes: string[] = [];
    const itemCodes: string[] = [];
    const productStats: ProductStats = {};

    // 用于去重的 Set
    const seenPackedBoxCodes = new Set<string>();
    const seenProductCodes = new Set<string>();

    const initProductStat = (
      productId: string,
      productName: string,
      catNumber?: string
    ) => {
      if (!productStats[productId]) {
        productStats[productId] = {
          productName,
          packedBoxCount: 0,
          unpackedProductCount: 0,
          totalProductCount: 0,
          catNumber: catNumber || '',
        };
      }
    };

    for (const item of scannedItems) {
      const productId = item.productId?.toString() || 'unknown';
      const productName = item.productName || '未知产品';

      if (item.type === 'box') {
        if (item.status === BoxStatus.PACKED) {
          // 整箱 — 去重
          if (seenPackedBoxCodes.has(item.code)) {
            continue;
          }
          seenPackedBoxCodes.add(item.code);
          packedBoxCodes.push(item.code);
          initProductStat(productId, productName, item.catNumber);
          productStats[productId].packedBoxCount += 1;

          const boxProductCount = item.productCodes?.length || 0;
          productStats[productId].totalProductCount += boxProductCount;

          if (item.productCodes?.length) {
            for (const pc of item.productCodes) {
              if (!seenProductCodes.has(pc)) {
                seenProductCodes.add(pc);
                itemCodes.push(pc);
              }
            }
          }
        } else if (item.status === BoxStatus.UNPACKED) {
          // 拆箱
          unpackedBoxCodes.push(item.code);
          initProductStat(productId, productName, item.catNumber);

          const unpackedCount = item.productCodes?.length || 0;
          productStats[productId].unpackedProductCount += unpackedCount;
          productStats[productId].totalProductCount += unpackedCount;

          if (item.productCodes?.length) {
            for (const pc of item.productCodes) {
              if (!seenProductCodes.has(pc)) {
                seenProductCodes.add(pc);
                productCodes.push(pc);
                itemCodes.push(pc);
              }
            }
          }
        }
      } else if (item.type === 'product') {
        // 散货产品 — 去重
        if (seenProductCodes.has(item.code)) {
          continue;
        }
        seenProductCodes.add(item.code);
        productCodes.push(item.code);
        itemCodes.push(item.code);
        initProductStat(productId, productName, item.catNumber);
        productStats[productId].unpackedProductCount += 1;
        productStats[productId].totalProductCount += 1;
      }
    }

    return {
      packedBoxCodes,
      unpackedBoxCodes,
      productCodes,
      itemCodes,
      productStats,
    };
  }

  /**
   * 验证箱码和产品码
   */
  private async validateCodes(
    manager: any,
    packedBoxCodes: string[],
    productCodes: string[],
    fromDealerId: number
  ): Promise<{
    boxCodesEntity: ItemCodePackLogEntity[];
    productCodesEntity: ItemCodeCodeEntity[];
  }> {
    // 查询箱码实体
    let boxCodesEntity: ItemCodePackLogEntity[] = [];
    if (packedBoxCodes.length > 0) {
      const rawBoxEntities = await manager.find(this.itemCodePacklogEntity.target, {
        where: {
          boxCode: In(packedBoxCodes),
          status: 1, // 只取已确认入库的箱码
        },
      });

      // 按 boxCode 去重，取第一条记录
      const boxCodeMap = new Map<string, ItemCodePackLogEntity>();
      for (const entity of rawBoxEntities) {
        if (!boxCodeMap.has(entity.boxCode)) {
          boxCodeMap.set(entity.boxCode, entity);
        }
      }
      boxCodesEntity = Array.from(boxCodeMap.values());

      // 验证所有箱码都存在
      if (boxCodesEntity.length !== packedBoxCodes.length) {
        const notFoundCodes = packedBoxCodes.filter(
          code => !boxCodeMap.has(code)
        );
        throw new CoolCommException(`箱码不存在: ${notFoundCodes.join(',')}`);
      }

      // 验证箱码在途状态
      const inTransitBoxes = boxCodesEntity.filter(
        (item: ItemCodePackLogEntity) =>
          item.transferStatus === CodeTransferStatus.IN_TRANSIT
      );
      if (inTransitBoxes.length > 0) {
        throw new CoolCommException(
          `箱码${inTransitBoxes
            .map((item: ItemCodePackLogEntity) => item.boxCode)
            .join(',')}已在运输状态，不能出库`
        );
      }

      // 验证箱码归属
      const notInDealerBoxes = boxCodesEntity.filter(
        (item: ItemCodePackLogEntity) => item.currentDealerId !== fromDealerId
      );
      if (notInDealerBoxes.length > 0) {
        throw new CoolCommException(
          `箱码${notInDealerBoxes
            .map((item: ItemCodePackLogEntity) => item.boxCode)
            .join(',')}不属于源经销商`
        );
      }
    }

    // 查询产品码实体
    let productCodesEntity: ItemCodeCodeEntity[] = [];
    if (productCodes.length > 0) {
      const rawProductEntities = await manager.find(this.itemCodeCodeEntity.target, {
        where: { codeValue: In(productCodes) },
      });

      // 按 codeValue 去重，取第一条记录
      const productCodeMap = new Map<string, ItemCodeCodeEntity>();
      for (const entity of rawProductEntities) {
        if (!productCodeMap.has(entity.codeValue)) {
          productCodeMap.set(entity.codeValue, entity);
        }
      }
      productCodesEntity = Array.from(productCodeMap.values());

      // 验证所有产品码都存在
      if (productCodesEntity.length !== productCodes.length) {
        const foundCodes = new Set(
          productCodesEntity.map((e: ItemCodeCodeEntity) => e.codeValue)
        );
        const notFoundCodes = productCodes.filter(
          code => !foundCodes.has(code)
        );
        throw new CoolCommException(`产品码不存在: ${notFoundCodes.join(',')}`);
      }

      // 验证产品码在途状态
      const inTransitProducts = productCodesEntity.filter(
        (item: ItemCodeCodeEntity) =>
          item.transferStatus === CodeTransferStatus.IN_TRANSIT
      );
      if (inTransitProducts.length > 0) {
        throw new CoolCommException(
          `产品码${inTransitProducts
            .map((item: ItemCodeCodeEntity) => item.codeValue)
            .join(',')}已在运输状态，不能出库`
        );
      }

      // 验证产品码归属
      const notInDealerProducts = productCodesEntity.filter(
        (item: ItemCodeCodeEntity) => item.currentDealerId !== fromDealerId
      );
      if (notInDealerProducts.length > 0) {
        throw new CoolCommException(
          `产品码${notInDealerProducts
            .map((item: ItemCodeCodeEntity) => item.codeValue)
            .join(',')}不属于源经销商`
        );
      }
    }

    return { boxCodesEntity, productCodesEntity };
  }

  /**
   * 提取拆包产品对应的箱码
   */
  private extractUnpackedBoxCodes(
    productCodesEntity: ItemCodeCodeEntity[]
  ): string[] {
    const boxCodes = productCodesEntity
      .map((item: ItemCodeCodeEntity) => item.relatedBoxCode)
      .filter((code): code is string => !!code);
    return [...new Set(boxCodes)];
  }

  /**
   * 创建或更新流转记录
   */
  private async createOrUpdateTransfer(
    manager: any,
    id: number | undefined,
    data: {
      transferOrderNumber: string;
      fromDealerId: number;
      fromDealerName: string;
      toDealerId: number;
      toDealerName: string;
      type: TransferType;
      senderId: number;
      senderName: string;
      senderPhone: string;
      remark?: string;
      logisticsNo?: string;
      logisticsCompany?: string;
      scannedMetadata: ScannedItem[];
      productStats: ProductStats;
      boxCodes: string[];
      productCodes: string[];
      unpackedBoxCodes: string[];
      brandId?: number;
      brandName?: string;
    }
  ): Promise<InventoryTransferEntity> {
    let transfer: InventoryTransferEntity;

    if (id) {
      transfer = await manager.findOne(this.transferEntity.target, {
        where: { id },
      });
      if (!transfer) {
        throw new CoolCommException('流转记录不存在');
      }
    } else {
      transfer = new InventoryTransferEntity();
    }

    Object.assign(transfer, {
      ...data,
      status: TransferStatus.IN_TRANSIT,
      transferStartTime: new Date(),
    });

    await manager.save(this.transferEntity.target, transfer);
    return transfer;
  }

  /**
   * 更新产品码状态
   */
  private async updateProductCodeStatus(
    manager: any,
    itemCodes: string[],
    isFromHeadquarters: boolean
  ): Promise<void> {
    const updateData: any = {
      transferStatus: CodeTransferStatus.IN_TRANSIT,
    };

    if (isFromHeadquarters) {
      updateData.transferStartTime = new Date();
    }

    const result = await manager.update(
      this.itemCodeCodeEntity.target,
      { codeValue: In(itemCodes) },
      updateData
    );

    if (result.affected !== itemCodes.length) {
      this.logger.warn(
        `产品码状态更新数量不匹配: 预期 ${itemCodes.length}, 实际 ${result.affected}`
      );
    }
  }

  /**
   * 更新箱码状态
   */
  private async updateBoxCodeStatus(
    manager: any,
    unpackProductBoxCodes: string[],
    packedBoxCodes: string[],
    senderId: number,
    senderName: string
  ): Promise<void> {
    // 更新拆包箱码状态
    if (unpackProductBoxCodes.length > 0) {
      const result = await manager.update(
        this.itemCodePacklogEntity.target,
        { boxCode: In(unpackProductBoxCodes) },
        {
          packStatus: PackStatus.UNPACKED,
          unpackTime: new Date(),
          unpackOperatorId: senderId,
          unpackOperatorName: senderName,
        }
      );

      if (result.affected !== unpackProductBoxCodes.length) {
        this.logger.warn(
          `拆包箱码更新数量不匹配: 预期 ${unpackProductBoxCodes.length}, 实际 ${result.affected}`
        );
      }
    }

    // 更新整箱箱码状态
    if (packedBoxCodes.length > 0) {
      const result = await manager.update(
        this.itemCodePacklogEntity.target,
        { boxCode: In(packedBoxCodes) },
        { transferStatus: CodeTransferStatus.IN_TRANSIT }
      );

      if (result.affected !== packedBoxCodes.length) {
        this.logger.warn(
          `整箱箱码更新数量不匹配: 预期 ${packedBoxCodes.length}, 实际 ${result.affected}`
        );
      }
    }
  }

  /**
   * 撤销出库流转
   * @param toStatus 撤销后的目标状态，默认 3（已撤销），传 2 表示变为暂存中可继续编辑
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async revokeOutBound(
    params: { transferId: number; revokeId: number; toStatus?: number },
    queryRunner?: QueryRunner
  ) {
    const { transferId, revokeId, toStatus } = params;

    const manager = queryRunner
      ? queryRunner.manager
      : this.transferEntity.manager;

    const transfer = await manager.findOne(this.transferEntity.target, {
      where: { id: transferId },
    });
    if (!transfer) {
      throw new CoolCommException('流转记录不存在');
    }

    if (transfer.status !== 0) {
      throw new CoolCommException('当前状态不可撤销');
    }

    const revoke = await manager.findOne(this.baseSysUserEntity.target, {
      where: { id: revokeId },
    });
    if (!revoke) {
      throw new CoolCommException('当前状态不可撤销');
    }

    // 允许撤销：源经销商本人，或源经销商所属的区域经销商（下辖门店）
    let canRevoke = revoke.dealerId === transfer.fromDealerId;
    if (!canRevoke) {
      const revokeDealer = await manager.findOne(
        this.dealerDealerEntity.target,
        {
          where: { id: revoke.dealerId },
        }
      );
      const fromDealer = await manager.findOne(this.dealerDealerEntity.target, {
        where: { id: transfer.fromDealerId },
      });
      if (
        revokeDealer &&
        revokeDealer.level === 1 &&
        fromDealer &&
        fromDealer.parentId === revoke.dealerId
      ) {
        canRevoke = true;
      }
    }
    if (!canRevoke) {
      throw new CoolCommException('当前状态不可撤销');
    }

    // 重置此次出库的流转带来产品流转状态、装箱状态、拆包状态的变化

    // 1. 重置产品码状态
    const scannedMetadata = transfer.scannedMetadata;
    const itemCodes = [];
    for (const metadata of scannedMetadata) {
      if (metadata.type === 'box') {
        itemCodes.push(...metadata.productCodes);
      } else if (metadata.type === 'product') {
        itemCodes.push(metadata.code);
      }
    }

    if (itemCodes.length > 0) {
      await manager.update(
        this.itemCodeCodeEntity.target,
        {
          codeValue: In(itemCodes),
        },
        {
          transferStatus: 0, // 在库
        }
      );
    }

    // 2. 重置箱码状态
    const unpackedBoxCodes = transfer.unpackedBoxCodes;
    if (unpackedBoxCodes && unpackedBoxCodes.length > 0) {
      await manager.update(
        this.itemCodePacklogEntity.target,
        {
          boxCode: In(unpackedBoxCodes),
        },
        {
          packStatus: 1, // 恢复打包状态
          unpackTime: null,
          unpackOperatorId: null,
          unpackOperatorName: null,
        }
      );
    }

    const boxCodes = transfer.boxCodes;
    if (boxCodes && boxCodes.length > 0) {
      await manager.update(
        this.itemCodePacklogEntity.target,
        { boxCode: In(boxCodes) },
        { transferStatus: 0 } // 在库
      );
    }

    // 3. 更新流转状态
    const newStatus = toStatus ?? 3; // 默认 3（已撤销），传 2 表示暂存中
    const updateData: any = {
      status: newStatus,
    };

    if (newStatus === 3) {
      // 完全撤销时记录撤销信息
      updateData.revokeId = revokeId;
      updateData.revokeName = revoke.name;
      updateData.revokeTime = new Date();
    }

    await manager.update(this.transferEntity.target, transferId, updateData);

    return transfer;
  }

  /**
   * 确认流转（入库确认，含异常上报）
   * 将确认收货和异常上报合并为一次操作
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async confirmInboundWithException(params: {
    id: number;
    receiverId: number;
    receiverName: string;
    remark?: string;
    // 异常相关参数
    hasException?: boolean;
    exceptionDescription?: string;
    underScannedCodes?: string[];
    extraCodes?: string[];
  }, queryRunner?: QueryRunner) {
    const {
      id,
      receiverId,
      receiverName,
      remark,
      hasException,
      exceptionDescription,
      underScannedCodes = [],
      extraCodes = [],
    } = params;

    // 查询流转记录
    const transfer = await queryRunner.manager.findOne(
      InventoryTransferEntity,
      {
        where: { id },
      }
    );

    if (!transfer) {
      throw new CoolCommException('流转记录不存在');
    }

    // 0-流转中 1-已完成 2-暂存中 3-已撤销
    if (transfer.status !== 0) {
      throw new CoolCommException('当前状态不可确认');
    }

    // 获取目标经销商信息
    const toDealer = await queryRunner.manager.findOne(DealerDealerEntity, {
      where: { id: transfer.toDealerId },
    });

    if (!toDealer) {
      throw new CoolCommException('目标经销商不存在');
    }

    // 处理产品入库后产品码改变所在经销商的逻辑
    const scannedMetadata = transfer.scannedMetadata;

    // 组装产品码数组，包括产品码和箱码中的产品码
    const itemCodes = [];
    for (const metadata of scannedMetadata) {
      if (metadata.type === 'box') {
        itemCodes.push(...metadata.productCodes);
      } else if (metadata.type === 'product') {
        itemCodes.push(metadata.code);
      }
    }

    // 更新产品码状态
    if (itemCodes.length > 0) {
      await queryRunner.manager.update(
        ItemCodeCodeEntity,
        {
          codeValue: In(itemCodes),
        },
        {
          currentDealerId: transfer.toDealerId,
          currentDealerName: transfer.toDealerName,
          isInStore: toDealer.isStore, // 在仓库
          transferStatus: 0, // 入库状态
        }
      );
    }

    // 更新箱码状态
    const boxCodes = transfer.boxCodes;
    if (boxCodes && boxCodes.length > 0) {
      await queryRunner.manager.update(
        ItemCodePackLogEntity,
        {
          boxCode: In(boxCodes),
        },
        {
          currentDealerId: transfer.toDealerId,
          currentDealerName: transfer.toDealerName,
          transferStatus: 0, // 入库状态
        }
      );
    }

    // 准备流转单更新数据
    const updateData: any = {
      status: 1, // 更新为已完成
      receiverId,
      receiverName,
      transferConfirmTime: new Date(),
      remark,
    };

    // 如果有异常，添加异常信息
    if (hasException && exceptionDescription) {
      const exceptionMeta: any = {
        transferId: id,
        transferOrderNumber: transfer.transferOrderNumber,
        reporterId: receiverId,
        reporterName: receiverName,
        description: exceptionDescription,
        underScannedCodes,
        extraCodes,
        underScannedCount: underScannedCodes.length,
        extraCodesCount: extraCodes.length,
        reportTime: new Date().toISOString(),
      };

      updateData.hasException = 1;
      updateData.exceptionStatus = 1; // 待处理
      updateData.exceptionMeta = exceptionMeta;
    }

    // 更新流转状态及确认信息
    await queryRunner.manager.update(InventoryTransferEntity, id, updateData);

    // 重新获取更新后的流转单信息
    const updatedTransfer = await queryRunner.manager.findOne(
      InventoryTransferEntity,
      {
        where: { id },
      }
    );

    this.logger.info('收货确认成功', {
      transferId: id,
      transferOrderNumber: transfer.transferOrderNumber,
      receiverId,
      receiverName,
      hasException,
    });

    return updatedTransfer;
  }

  /**
   * 确认流转（入库确认）
   * @param id 流转单ID
   * @param receiverId 确认人ID
   * @param receiverName 确认人姓名
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async confirmInbound(
    params: {
      id: number;
      receiverId: number;
      receiverName: string;
      remark?: string;
    },
    queryRunner?: QueryRunner
  ) {
    const { id, receiverId, receiverName, remark } = params;

    // 使用事务查询流转记录
    const transfer = await queryRunner.manager.findOne(
      InventoryTransferEntity,
      {
        where: { id },
      }
    );

    if (!transfer) {
      throw new CoolCommException('流转记录不存在');
    }

    // 0-待确认 1-已确认 2-已取消
    if (transfer.status !== 0) {
      throw new CoolCommException('当前状态不可确认');
    }

    // 获取目标经销商信息
    const toDealer = await queryRunner.manager.findOne(DealerDealerEntity, {
      where: { id: transfer.toDealerId },
    });

    if (!toDealer) {
      throw new CoolCommException('目标经销商不存在');
    }

    // 处理产品入库后产品码改变所在经销商的逻辑，入库时间等
    const scannedMetadata = transfer.scannedMetadata;

    // 组装产品码数组，包括产品码和箱码中的产品码
    const itemCodes = [];
    for (const metadata of scannedMetadata) {
      if (metadata.type === 'box') {
        itemCodes.push(...metadata.productCodes);
      } else if (metadata.type === 'product') {
        itemCodes.push(metadata.code);
      }
    }

    // 更新产品码状态
    if (itemCodes.length > 0) {
      await queryRunner.manager.update(
        ItemCodeCodeEntity,
        {
          codeValue: In(itemCodes),
        },
        {
          currentDealerId: transfer.toDealerId,
          currentDealerName: transfer.toDealerName,
          isInStore: toDealer.isStore, // 在仓库
          transferStatus: 0, // 入库状态
        }
      );
    }

    // 更新箱码状态
    const boxCodes = transfer.boxCodes;
    if (boxCodes && boxCodes.length > 0) {
      await queryRunner.manager.update(
        ItemCodePackLogEntity,
        {
          boxCode: In(boxCodes),
        },
        {
          currentDealerId: transfer.toDealerId,
          currentDealerName: transfer.toDealerName,
          transferStatus: 0, // 入库状态
        }
      );
    }

    // 更新流转状态及确认信息
    await queryRunner.manager.update(InventoryTransferEntity, id, {
      status: 1, // 更新为已确认
      receiverId,
      receiverName,
      transferConfirmTime: new Date(),
      remark,
    });

    // 重新获取更新后的流转单信息，确保包含最新数据
    const updatedTransfer = await queryRunner.manager.findOne(
      InventoryTransferEntity,
      {
        where: { id },
      }
    );

    // 发送流转确认事件，库存更新逻辑在事件监听器中处理
    // 注意：事件发送不应该在事务内部，应该在事务提交后
    // 这里我们先返回结果，事件发送在调用方处理

    return updatedTransfer;
  }

  /**
   * 取消流转
   */
  async cancel(id: number) {
    const transfer = await this.transferEntity.findOne({ where: { id } });
    if (!transfer) {
      throw new Error('流转记录不存在');
    }

    if (transfer.status !== 0) {
      throw new Error('当前状态不可取消');
    }

    // 更新流转状态
    await this.transferEntity.update(id, { status: 2 });

    // 发送流转取消事件
    await this.coolEventManager.emit('inventory.transfer.cancelled', transfer);

    return true;
  }

  async getTraceInfo(params: {
    code: string;
    brandId?: number;
    adminUserId?: number;
  }) {
    const { code, brandId, adminUserId } = params;
    // 先通过模式判断是箱码还是产品码
    // 检查码格式
    const productCodePattern = /^[A-Z][0-9A-Z]{7}$/; // 产品码：1位字母 + 11位数字
    const miduoCodePattern = /^[0-9]{8}$/; // 8位数字
    const boxCodePattern = /^X\d{6}[A-Z]{2}\d{4}$/; // 箱码：X + 年月日(6位) + 字母(2位) + 序列号(4位)
    let transfers: InventoryTransferEntity[] = [];
    let cancelledTransfers: InventoryTransferEntity[] = [];
    let itemcode: ItemCodeCodeEntity | null = null;
    let packlog: ItemCodePackLogEntity | null = null;
    let buyer: UserInfoEntity | null = null;
    let recommender: UserInfoEntity | null = null;

    // 套盒关联信息：当输入的码属于某个套盒时记录
    let kitInfo: {
      belongsToKit: boolean;
      originalCode: string;
      kitCode: string;
      attachmentCodeValues: string[];
      productQuantity: number;
    } | null = null;

    if (productCodePattern.test(code) || miduoCodePattern.test(code)) {
      // 产品码
      // 找到产品码对应的条目
      itemcode = await this.itemCodeCodeEntity.findOne({
        where: {
          codeValue: code,
        },
      });
      if (!itemcode) {
        throw new CoolCommException('产品码不存在');
      }
      // 检查该码是否属于某个套盒（有父级码值）
      if (itemcode.parentCodeValue) {
        const parentItemcode = await this.itemCodeCodeEntity.findOne({
          where: {
            codeValue: itemcode.parentCodeValue,
          },
        });
        if (parentItemcode) {
          kitInfo = {
            belongsToKit: true,
            originalCode: code,
            kitCode: itemcode.parentCodeValue,
            attachmentCodeValues: parentItemcode.attachmentCodeValues || [],
            productQuantity: parentItemcode.productQuantity || 1,
          };
        }
        itemcode = parentItemcode;
      }
      if (itemcode.isSold) {
        buyer = await this.userInfoEntity.findOne({
          where: {
            id: itemcode.buyerId,
          },
        });
        if (itemcode.recommenderId) {
          recommender = await this.userInfoEntity.findOne({
            where: {
              id: itemcode.recommenderId,
            },
          });
        }
      }
      // 找到该产品码对应的箱码
      const boxCode = itemcode.relatedBoxCode;
      // 找到打包信息
      packlog = await this.itemCodePacklogEntity.findOne({
        where: {
          boxCode: boxCode,
        },
      });

      // 如果未拆包，则查询该产品码对应的箱码的流转情况
      const packedTransfers = await this.transferEntity.find({
        where: {
          boxCodes: Like(`%${itemcode.relatedBoxCode}%`),
          status: In([0, 1]), // 只查询待确认和已确认的流转单，排除取消(2)和撤销(3)
        },
        order: { createTime: 'ASC' }, // 按创建时间升序排列
      });

      // 查询撤销的转运单
      const packedCancelledTransfers = await this.transferEntity.find({
        where: {
          boxCodes: Like(`%${itemcode.relatedBoxCode}%`),
          status: 3, // 只查询撤销状态的转运单
        },
        order: { createTime: 'ASC' }, // 按创建时间升序排列
      });

      // 如果已拆包，则查询该产品码的流转情况（如果属于套盒，同时查询套盒码）
      const unpackedTransfers = await this.transferEntity.find({
        where: [
          {
            productCodes: Like(`%${code}%`),
            status: In([0, 1]),
          },
          ...(kitInfo
            ? [
                {
                  productCodes: Like(`%${kitInfo.kitCode}%`),
                  status: In([0, 1]),
                },
              ]
            : []),
        ],
        order: { createTime: 'ASC' },
      });

      // 查询撤销的转运单（已拆包）
      const unpackedCancelledTransfers = await this.transferEntity.find({
        where: [
          {
            productCodes: Like(`%${code}%`),
            status: 3,
          },
          ...(kitInfo
            ? [
                {
                  productCodes: Like(`%${kitInfo.kitCode}%`),
                  status: 3,
                },
              ]
            : []),
        ],
        order: { createTime: 'ASC' },
      });

      transfers = [...packedTransfers, ...unpackedTransfers];
      cancelledTransfers = [
        ...packedCancelledTransfers,
        ...unpackedCancelledTransfers,
      ];
    } else if (boxCodePattern.test(code)) {
      // 找到箱码对应的条目
      packlog = await this.itemCodePacklogEntity.findOne({
        where: {
          boxCode: code,
        },
      });
      // 箱码
      transfers = await this.transferEntity.find({
        where: {
          boxCodes: Like(`%${code}%`),
          status: In([0, 1]), // 只查询待确认和已确认的流转单，排除取消(2)和撤销(3)
        },
        order: { createTime: 'ASC' }, // 按创建时间升序排列
      });

      // 查询撤销的转运单（箱码）
      cancelledTransfers = await this.transferEntity.find({
        where: {
          boxCodes: Like(`%${code}%`),
          status: 3, // 只查询撤销状态的转运单
        },
        order: { createTime: 'ASC' }, // 按创建时间升序排列
      });
    }

    // 品牌校验：如果传入了 brandId，检查溯源产品的品牌是否匹配
    if (brandId) {
      const tracedBrandId = boxCodePattern.test(code)
        ? packlog?.brandId
        : itemcode?.brandId;
      if (tracedBrandId && tracedBrandId !== brandId) {
        throw new CoolCommException('溯源产品品牌不符');
      }
    }

    // ===== 经销商溯源范围控制 =====
    // 经销商身份一律由登录态（adminUserId）解析，不信任前端传入的 dealerId。
    // 总部（level=0）保持全局溯源；区域/门店进入经销商溯源：只能查经手过的码，
    // 且链路从第一环经手事件起截取、保留到链路终点。
    let traceMode: 'global' | 'dealer' = 'global';
    let traceDealerName = '';
    let scopeIds: number[] | null = null;

    if (adminUserId) {
      const user = await this.baseSysUserEntity.findOne({
        where: { id: adminUserId },
      });
      const dealerId = user?.dealerId;
      if (dealerId) {
        const dealer = await this.dealerDealerEntity.findOne({
          where: { id: dealerId, isDeleted: 0 },
        });
        traceDealerName = user?.dealerName || dealer?.name || '';
        if (dealer && dealer.level !== 0) {
          traceMode = 'dealer';
          // 区域（level=1）= 自身 + 下属门店；门店 = 自身
          scopeIds = await this.expandDealerScopeForQuery(dealerId);
        }
      }
    }

    if (scopeIds) {
      const scope = new Set(scopeIds);
      // 访问控制：该码必须“经手”过当前经销商范围
      // （撤销单 status=3 从未实际移动货，不视为经手，不授予访问权）
      const handled =
        transfers.some(
          t => scope.has(t.fromDealerId) || scope.has(t.toDealerId)
        ) ||
        (itemcode?.currentDealerId != null &&
          scope.has(itemcode.currentDealerId)) ||
        (packlog?.currentDealerId != null &&
          scope.has(packlog.currentDealerId));
      if (!handled) {
        throw new CoolCommException('该条码未经您经手，无权查询溯源信息');
      }

      // 按时间正序（transferStartTime，缺失回退 createTime），
      // 从第一环经手事件起截取，保留到链路终点（前端“当前位置/售出”逻辑据此保持正确）
      const ts = (t: InventoryTransferEntity) =>
        t.transferStartTime
          ? new Date(t.transferStartTime).getTime()
          : new Date(t.createTime).getTime();
      transfers.sort((a, b) => ts(a) - ts(b));
      const startIdx = transfers.findIndex(
        t => scope.has(t.fromDealerId) || scope.has(t.toDealerId)
      );
      transfers =
        startIdx > 0
          ? transfers.slice(startIdx)
          : startIdx === -1
            ? []
            : transfers;

      // 撤销单仅保留与本经销商范围相关的，避免泄露他人撤销记录
      cancelledTransfers = cancelledTransfers.filter(
        t => scope.has(t.fromDealerId) || scope.has(t.toDealerId)
      );
    }

    return {
      code,
      isBoxCode: boxCodePattern.test(code),
      transfers,
      cancelledTransfers,
      itemcode,
      packlog,
      buyer,
      recommender,
      kitInfo,
      traceMode,
      traceDealerName,
    };
  }

  /**
   * 上报收货异常
   */
  async reportException(params: {
    transferId: number;
    description: string;
    reporterId: number;
    reporterName: string;
    underScannedCodes?: string[];
    extraCodes?: string[];
  }) {
    const {
      transferId,
      description,
      reporterId,
      reporterName,
      underScannedCodes = [],
      extraCodes = [],
    } = params;

    // 查询流转单信息
    const transfer = await this.transferEntity.findOne({
      where: { id: transferId },
    });

    if (!transfer) {
      throw new CoolCommException('流转单不存在');
    }

    // 构建异常元数据
    const exceptionMeta: any = {
      transferId,
      transferOrderNumber: transfer.transferOrderNumber,
      reporterId,
      reporterName,
      description,
      underScannedCodes,
      extraCodes,
      underScannedCount: underScannedCodes.length,
      extraCodesCount: extraCodes.length,
      reportTime: new Date().toISOString(),
    };

    // 更新流转单异常状态
    await this.transferEntity.update(
      { id: transferId },
      {
        hasException: 1,
        exceptionStatus: 1, // 待处理
        exceptionMeta,
      }
    );

    this.logger.info('收货异常上报成功', {
      transferId,
      transferOrderNumber: transfer.transferOrderNumber,
      description,
      reporterId,
      reporterName,
      dealerId: transfer.toDealerId,
      dealerName: transfer.toDealerName,
      underScannedCount: underScannedCodes.length,
      extraCodesCount: extraCodes.length,
    });

    return {
      success: true,
      message: '异常上报成功',
      transferId,
      transferOrderNumber: transfer.transferOrderNumber,
    };
  }

  /**
   * 解决流转单异常
   */
  async resolveException(params: {
    transferId: number;
    resolverId: number;
    resolverName: string;
    resolveRemark?: string;
  }) {
    const { transferId, resolverId, resolverName, resolveRemark } = params;

    // 查询流转单
    const transfer = await this.transferEntity.findOne({
      where: { id: transferId },
    });

    if (!transfer) {
      throw new CoolCommException('流转单不存在');
    }

    if (transfer.hasException === 0) {
      throw new CoolCommException('该流转单无异常');
    }

    if (transfer.exceptionStatus === 2) {
      throw new CoolCommException('该异常已解决');
    }

    // 更新流转单异常状态
    const updatedMeta: any = {
      ...transfer.exceptionMeta,
      resolveRecord: {
        resolverId,
        resolverName,
        resolveTime: new Date().toISOString(),
        resolveRemark,
      },
    };

    await this.transferEntity.update(
      { id: transferId },
      {
        exceptionStatus: 2, // 已解决
        exceptionResolvedTime: new Date(),
        exceptionMeta: updatedMeta,
      }
    );

    this.logger.info('流转单异常已解决', {
      transferId,
      transferOrderNumber: transfer.transferOrderNumber,
      resolverId,
      resolverName,
    });

    return { success: true, message: '异常已解决' };
  }
}
