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
      toDealerId,
      scannedItems,
      type,
      remark,
      senderId,
      logisticsNo,
      logisticsCompany,
      transferOrderNumber,
    } = params;

    const manager = queryRunner
      ? queryRunner.manager
      : this.transferEntity.manager;

    //从 senderId 获取出库方
    const sender = await manager.findOne(this.baseSysUserEntity.target, {
      where: { id: senderId },
    });
    const senderName = sender?.name || '未知';
    if (!sender) {
      throw new CoolCommException('出库方不存在');
    }
    const fromDealerId = sender.dealerId;
    const fromDealer = await manager.findOne(this.dealerDealerEntity.target, {
      where: { id: fromDealerId },
    });
    if (!fromDealer) {
      throw new CoolCommException('出库方不存在');
    }
    const toDealer = await manager.findOne(this.dealerDealerEntity.target, {
      where: { id: toDealerId },
    });
    if (!toDealer) {
      throw new CoolCommException('入库方不存在');
    }

    // 验证产品码和箱码至少有一个
    if (scannedItems.length === 0) {
      throw new CoolCommException('至少选择一件商品');
    }

    // 生成流转单号
    // const transferOrderNumber = `TR${Date.now()}${Math.floor(
    //   Math.random() * 1000
    // )}`;
    // 箱码数组里应该包含的是一个对象的结构 { 箱码1: [产品码1, 产品码2, ...], 箱码2: [...] }
    // 打包情况应该是扫描的箱码和单独扫的产品码组合起来的便于以后查找
    const scannedMetadata = scannedItems;
    // 箱码需要区分是拆箱还是整箱，整箱的箱码存到boxCodes，拆箱的箱码里的产品存到productCodes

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

    // 拿到所有箱码和产品码的实体信息，判断其在途状态和是否在当前经销商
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
    //在途状态判断，如果箱码在途状态为1，则不能出库
    const boxCodesInTransit = boxCodesEntity.filter(
      item => item.transferStatus === 1
    );
    if (boxCodesInTransit.length > 0) {
      throw new CoolCommException(
        `箱码${boxCodesInTransit
          .map(item => item.boxCode)
          .join(',')}已在运输状态，不能出库`
      );
    }
    //产品码在途状态判断，如果产品码在途状态为1，则不能出库
    const productCodesInTransit = productCodesEntity.filter(
      item => item.transferStatus === 1
    );
    if (productCodesInTransit.length > 0) {
      throw new CoolCommException(
        `产品码${productCodesInTransit
          .map(item => item.codeValue)
          .join(',')}已在运输状态，不能出库`
      );
    }

    // 判断箱码和产品码是否在当前经销商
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
          .join(',')}不在当前经销商`
      );
    }
    // 更新拆包的状态
    const unpackProduct = await manager.find(this.itemCodeCodeEntity.target, {
      where: {
        codeValue: In(productCodes),
      },
    });

    // 找到产品对应的箱码
    const unpackProductBoxCodes = [
      ...new Set(unpackProduct.map(item => item.relatedBoxCode)),
    ];

    //统计数据应该按照产品进行分类。 每一种产品，有几个整箱，有多少散货，一共多少件
    // 初始化统计对象
    const productStats: {
      [productId: string]: {
        productName: string;
        packedBoxCount: number;
        unpackedProductCount: number;
        totalProductCount: number;
        catNumber: string;
      };
    } = {};

    // 遍历所有扫描项
    scannedItems.forEach(item => {
      if (item.type === 'box') {
        // 箱码处理
        const productId = item.productId?.toString() || 'unknown';
        const productName = item.productName || '未知产品';

        // 初始化该产品的统计数据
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
          // 计算总数量
          const boxProductCount = item.productCodes?.length || 0;
          productStats[productId].totalProductCount += boxProductCount;
        } else if (item.status === 2) {
          // 拆箱 - 这种情况下产品已经计入散货
          productStats[productId].unpackedProductCount +=
            item.productCodes?.length || 0;
          productStats[productId].totalProductCount +=
            item.productCodes?.length || 0;
        }
      } else if (item.type === 'product') {
        // 散货产品处理
        const productId = item.productId?.toString() || 'unknown';
        const productName = item.productName || '未知产品';

        // 初始化该产品的统计数据
        if (!productStats[productId]) {
          productStats[productId] = {
            productName,
            packedBoxCount: 0,
            unpackedProductCount: 0,
            totalProductCount: 0,
            catNumber: item.catNumber,
          };
        }

        // 增加散货计数
        productStats[productId].unpackedProductCount += 1;
        productStats[productId].totalProductCount += 1;
      }
    });

    let transfer: InventoryTransferEntity;

    // 创建流转记录
    if (id) {
      transfer = await manager.findOne(this.transferEntity.target, {
        where: { id },
      });
    } else {
      transfer = new InventoryTransferEntity();
    }
    transfer.transferOrderNumber = transferOrderNumber;
    transfer.fromDealerId = fromDealerId;
    transfer.fromDealerName = fromDealer.name;
    transfer.toDealerId = toDealerId;
    transfer.toDealerName = toDealer.name;
    transfer.type = type;
    transfer.status = 0; // 流转中
    transfer.senderId = senderId;
    transfer.scannedMetadata = scannedMetadata;
    transfer.productStats = productStats;
    transfer.boxCodes = packedBoxCodes;
    transfer.productCodes = productCodes;
    transfer.unpackedBoxCodes = unpackProductBoxCodes; // 此次发货导致的箱码拆包的情况，用于后续的撤销发货
    transfer.logisticsNo = logisticsNo;
    transfer.logisticsCompany = logisticsCompany;
    transfer.senderName = senderName;
    transfer.senderPhone = sender.phone;
    transfer.remark = remark;
    transfer.transferStartTime = new Date();
    await manager.save(this.transferEntity.target, transfer);

    // 更新码的状态
    // 先要组装标签数组，包括产品码，箱码
    const itemCodes = [];
    for (const metadata of scannedMetadata) {
      if (metadata.type === 'box') {
        itemCodes.push(...metadata.productCodes);
      } else if (metadata.type === 'product') {
        itemCodes.push(metadata.code);
      }
    }

    // 获取出库的标签
    if (itemCodes.length > 0) {
      // 如果从总部出库记录第一次的出库时间
      if (fromDealerId === 1) {
        await manager.update(
          this.itemCodeCodeEntity.target,
          {
            codeValue: In(itemCodes),
          },
          {
            transferStartTime: new Date(),
            transferStatus: 1,
          }
        );
      } else {
        await manager.update(
          this.itemCodeCodeEntity.target,
          {
            codeValue: In(itemCodes),
          },
          {
            transferStatus: 1, // 在途
          }
        );
      }
    }

    // 更新箱的状态
    if (unpackProductBoxCodes.length > 0) {
      await manager.update(
        this.itemCodePacklogEntity.target,
        { boxCode: In(unpackProductBoxCodes) },
        {
          packStatus: 2,
          unpackTime: new Date(),
          unpackOperatorId: transfer.senderId,
          unpackOperatorName: transfer.senderName,
        } // 已拆包
      );
    }

    if (packedBoxCodes.length > 0) {
      await manager.update(
        this.itemCodePacklogEntity.target,
        { boxCode: In(packedBoxCodes) },
        { transferStatus: 1 } // 在途
      );
    }

    return transfer;
  }

  /**
   * 撤销出库流转
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async revokeOutBound(
    params: { transferId: number; revokeId: number },
    queryRunner?: QueryRunner
  ) {
    const { transferId, revokeId } = params;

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
    if (!revoke || revoke.dealerId !== transfer.fromDealerId) {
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

    // 4. 更新流转状态
    await manager.update(this.transferEntity.target, transferId, {
      status: 3,
      revokeId,
      revokeName: revoke.name,
      revokeTime: new Date(),
    });

    return transfer;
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

  async getTraceInfo(params: { code: string }) {
    const { code } = params;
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
      if (itemcode.parentCodeValue) {
        const parentItemcode = await this.itemCodeCodeEntity.findOne({
          where: {
            codeValue: itemcode.parentCodeValue,
          },
        });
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

      // 如果已拆包，则查询该产品码的流转情况
      const unpackedTransfers = await this.transferEntity.find({
        where: {
          productCodes: Like(`%${code}%`),
          status: In([0, 1]), // 只查询待确认和已确认的流转单，排除取消(2)和撤销(3)
        },
        order: { createTime: 'ASC' }, // 按创建时间升序排列
      });

      // 查询撤销的转运单（已拆包）
      const unpackedCancelledTransfers = await this.transferEntity.find({
        where: {
          productCodes: Like(`%${code}%`),
          status: 3, // 只查询撤销状态的转运单
        },
        order: { createTime: 'ASC' }, // 按创建时间升序排列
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
    return {
      code,
      isBoxCode: boxCodePattern.test(code),
      transfers,
      cancelledTransfers,
      itemcode,
      packlog,
      buyer,
      recommender,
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

    // 构建异常数据meta
    const exceptionMeta = {
      transferId,
      transferOrderNumber: transfer.transferOrderNumber,
      reporterId,
      reporterName,
      underScannedCodes,
      extraCodes,
      underScannedCount: underScannedCodes.length,
      extraCodesCount: extraCodes.length,
      reportTime: new Date().toISOString(),
    };

    // 创建收货异常预警
    await this.coolEventManager.emit('warning.create', {
      dealerId: transfer.fromDealerId,
      warningType: 'RECEIPT_EXCEPTION',
      level: 1, // 重要级别
      detail: `流转单号：${transfer.transferOrderNumber}，收货异常：${description}，${transfer.toDealerName}上报`,
      meta: exceptionMeta,
    });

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
      message: '异常上报成功',
      transferId,
      transferOrderNumber: transfer.transferOrderNumber,
    };
  }
}
