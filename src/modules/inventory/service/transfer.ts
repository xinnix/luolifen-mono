import { Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { InventoryTransferEntity } from '../entity/transfer';
import { ItemCodeCodeEntity } from '../../itemcode/entity/code';
import { CoolEventManager } from '@cool-midway/core';
import { InventoryStockEntity } from '../entity/stock';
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

  @InjectEntityModel(InventoryStockEntity)
  stockEntity: Repository<InventoryStockEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @Inject()
  coolEventManager: CoolEventManager;

  /**
   * 创建出库记录
   */
  async outBound(params: any) {
    const {
      fromDealerId,
      fromDealerName,
      toDealerId,
      toDealerName,
      boxCodes = [],
      productCodes = [],
      senderName,
      remark,
      senderId,
      logisticsNo,
      logisticsCompany,
    } = params;

    // 验证必要参数
    if (!fromDealerId || !toDealerId) {
      throw new CoolCommException('缺少必要参数');
    }

    // 验证产品码和箱码至少有一个
    if (boxCodes.length === 0 && productCodes.length === 0) {
      throw new CoolCommException('产品码和箱码至少需要提供一种');
    }

    // 生成流转单号
    const transferOrderNumber = `TR${Date.now()}${Math.floor(
      Math.random() * 1000
    )}`;
    // 箱码数组里应该包含的是一个对象的结构 { 箱码1: [产品码1, 产品码2, ...], 箱码2: [...] }
    // 打包情况应该是扫描的箱码和单独扫的产品码组合起来的便于以后查找
    const packedMetadata = {
      boxs: boxCodes, // 存储箱码和箱内产品码的映射关系，格式：{ 箱码1: [产品码1, 产品码2, ...], 箱码2: [...] }
      products: productCodes, // 存储单独扫描的产品码，不属于任何箱码
    };
    // 从 packedMetadata 中提取产品信息，计算每种产品的数量
    const productMetadata = {};
    for (const boxCode in packedMetadata.boxs) {
      // 获取箱码对应的产品信息
      const boxInfo = await this.itemCodeCodeEntity.findOne({
        where: {
          codeValue: boxCode,
        },
      });
      if (!boxInfo) {
        throw new CoolCommException('箱码不存在');
      }
      // 计算该箱码内产品的数量, 还需要考虑是否之前已经有该产品的数据
      if (productMetadata[boxInfo.productId]) {
        productMetadata[boxInfo.productId].productQuantity +=
          packedMetadata.boxs[boxCode].length;
      } else {
        productMetadata[boxInfo.productId] = {
          productId: boxInfo.productId,
          productName: boxInfo.productName,
          productQuantity: packedMetadata.boxs[boxCode].length,
        };
      }
    }
    // 单独扫描的产品码
    for (const productCode of packedMetadata.products) {
      const productInfo = await this.itemCodeCodeEntity.findOne({
        where: { codeValue: productCode },
      });
      if (!productInfo) {
        throw new CoolCommException('产品码不存在');
      }
      if (productMetadata[productInfo.productId]) {
        productMetadata[productInfo.productId].productQuantity += 1;
      } else {
        productMetadata[productInfo.productId] = {
          productId: productInfo.productId,
          productName: productInfo.productName,
          productQuantity: 1,
        };
      }
    }

    // 创建流转记录
    const transfer = await this.transferEntity.save({
      transferOrderNumber,
      fromDealerId,
      fromDealerName,
      toDealerId,
      toDealerName,
      transferStartTime: new Date(),
      status: 0, // 流转中
      senderId,
      senderName,
      remark,
      packedMetadata: packedMetadata,
      productMetadata: productMetadata,
      logisticsNo,
      logisticsCompany,
    });

    // 触发流转创建事件
    this.coolEventManager.emit('inventory.transfer.outBound', false, transfer);

    return transfer;
  }

  /**
   * 确认流转（入库确认）
   * @param id 流转单ID
   * @param confirmerId 确认人ID
   * @param confirmerName 确认人姓名
   */
  async confirmInbound(params: {
    id: number;
    confirmerId: number;
    confirmerName: string;
  }) {
    const { id, confirmerId, confirmerName } = params;
    const transfer = await this.transferEntity.findOne({ where: { id } });

    if (!transfer) {
      throw new Error('流转记录不存在');
    }

    // 0-待确认 1-已确认 2-已取消
    if (transfer.status !== 0) {
      throw new Error('当前状态不可确认');
    }

    // 更新流转状态及确认信息
    await this.transferEntity.update(id, {
      status: 1, // 更新为已确认
      confirmerId,
      confirmerName,
      transferConfirmTime: new Date(),
    });

    // 重新获取更新后的流转单信息，确保包含最新数据
    const updatedTransfer = await this.transferEntity.findOne({
      where: { id },
    });

    // 发送流转确认事件，库存更新逻辑在事件监听器中处理
    await this.coolEventManager.globalEmit(
      'inventory.transfer.inbound',
      false, // 不需要等待事件处理完成
      updatedTransfer
    );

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
    await this.coolEventManager.globalEmit(
      'inventory.transfer.cancelled',
      false,
      transfer
    );

    return true;
  }
}
