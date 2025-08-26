import { Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Like, Repository } from 'typeorm';
import { InventoryTransferEntity } from '../entity/transfer';
import { ItemCodeCodeEntity } from '../../itemcode/entity/code';
import { CoolEventManager } from '@cool-midway/core';
import { InventoryStockEntity } from '../entity/stock';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { ItemCodePackLogEntity } from '../../itemcode/entity/packlog';
import { UserInfoEntity } from '../../user/entity/info';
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

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(ItemCodePackLogEntity)
  itemCodePacklogEntity: Repository<ItemCodePackLogEntity>;

  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @Inject()
  coolEventManager: CoolEventManager;

  /**
   * 创建出库记录
   */
  async outBound(params: any) {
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
    //从 senderId 获取出库方
    const sender = await this.baseSysUserEntity.findOne({
      where: { id: senderId },
    });
    const senderName = sender?.name || '未知';
    if (!sender) {
      throw new CoolCommException('出库方不存在');
    }
    const fromDealerId = sender.dealerId;
    const fromDealer = await this.dealerDealerEntity.findOne({
      where: { id: fromDealerId },
    });
    if (!fromDealer) {
      throw new CoolCommException('出库方不存在');
    }
    const toDealer = await this.dealerDealerEntity.findOne({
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
    const boxCodesEntity = await this.itemCodePacklogEntity.find({
      where: {
        boxCode: In(packedBoxCodes),
      },
    });
    const productCodesEntity = await this.itemCodeCodeEntity.find({
      where: {
        codeValue: In(productCodes),
      },
    });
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
    const unpackProduct = await this.itemCodeCodeEntity.find({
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

    try {
      // 创建流转记录
      if (id) {
        transfer = await this.transferEntity.findOne({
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
      transfer.senderId = senderId;
      transfer.senderName = senderName;
      transfer.senderPhone = sender.phone;
      transfer.remark = remark;
      transfer.scannedMetadata = scannedMetadata;
      transfer.productStats = productStats;
      transfer.transferStartTime = new Date();
      await this.transferEntity.save(transfer);
      this.coolEventManager.emit('inventory.transfer.outbound', transfer);
    } catch (error) {
      console.log(error);
      throw new CoolCommException('流转创建失败');
    }

    // 触发流转创建事件

    return transfer;
  }

  async revokeOutBound(params: { transferId: number; revokeId: number }) {
    const { transferId, revokeId } = params;
    const transfer = await this.transferEntity.findOne({
      where: { id: transferId },
    });
    if (!transfer) {
      throw new Error('流转记录不存在');
    }

    if (transfer.status !== 0) {
      throw new Error('当前状态不可撤销');
    }
    const revoke = await this.baseSysUserEntity.findOne({
      where: { id: revokeId },
    });
    if (revoke.dealerId !== transfer.fromDealerId) {
      throw new Error('当前状态不可撤销');
    }

    // 重置此次出库的流转带来产品流转状态、装箱状态、拆包状态的变化
    this.coolEventManager.emit('inventory.transfer.reset', transfer);
    // 更新流转状态
    await this.transferEntity.update(transferId, {
      status: 3,
      revokeId,
      revokeName: revoke.name,
      revokeTime: new Date(),
    });
    return true;
  }

  /**
   * 确认流转（入库确认）
   * @param id 流转单ID
   * @param receiverId 确认人ID
   * @param receiverName 确认人姓名
   */
  async confirmInbound(params: {
    id: number;
    receiverId: number;
    receiverName: string;
  }) {
    const { id, receiverId, receiverName } = params;
    const transfer = await this.transferEntity.findOne({ where: { id } });

    if (!transfer) {
      throw new Error('流转记录不存在');
    }

    // 0-待确认 1-已确认 2-已取消
    if (transfer.status !== 0) {
      throw new Error('当前状态不可确认');
    }

    try {
      // 更新流转状态及确认信息
      await this.transferEntity.update(id, {
        status: 1, // 更新为已确认
        receiverId,
        receiverName,
        transferConfirmTime: new Date(),
      });

      // // 重新获取更新后的流转单信息，确保包含最新数据
      // transfer = await this.transferEntity.findOne({
      //   where: { id },
      // });
      // 发送流转确认事件，库存更新逻辑在事件监听器中处理
      await this.coolEventManager.emit('inventory.transfer.inbound', transfer);
    } catch (error) {
      console.log(error);
      throw new CoolCommException('流转确认失败');
    }

    return transfer;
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
    const boxCodePattern = /^X\d{6}[A-Z]{2}\d{4}$/; // 箱码：X + 年月日(6位) + 字母(2位) + 序列号(4位)
    let transfers: InventoryTransferEntity[] = [];
    let itemcode: ItemCodeCodeEntity | null = null;
    let packlog: ItemCodePackLogEntity | null = null;
    let buyer: UserInfoEntity | null = null;
    let recommender: UserInfoEntity | null = null;

    if (productCodePattern.test(code)) {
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
        },
      });

      // 如果已拆包，则查询该产品码的流转情况
      const unpackedTransfers = await this.transferEntity.find({
        where: {
          productCodes: Like(`%${code}%`),
        },
      });
      transfers = [...packedTransfers, ...unpackedTransfers];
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
        },
      });
    }
    return {
      code,
      isBoxCode: boxCodePattern.test(code),
      transfers,
      itemcode,
      packlog,
      buyer,
      recommender,
    };
  }
}
