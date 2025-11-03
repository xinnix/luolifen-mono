import { Body, Inject, Post, Provide } from '@midwayjs/core';
import {
  CoolController,
  BaseController,
  CoolCommException,
} from '@cool-midway/core';
import { InventoryTransferService } from '../../service/transfer';
import { CoolEventManager } from '@cool-midway/core';
import { InventoryTransferEntity } from '../../entity/transfer';
/**
 * 库存流转
 */
@Provide()
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: InventoryTransferEntity,
  service: InventoryTransferService,
  pageQueryOp: {
    fieldEq: ['status', 'type', 'fromDealerId', 'toDealerId'],
    keyWordLikeFields: [
      'transferOrderNumber',
      'toDealerName',
      'fromDealerName',
    ],
    where: async ctx => {
      // 获取body参数
      const { startTime, endTime } = ctx.request.body;
      return [
        // 满足条件才会执行
        ['a.createTime >= :startTime', { startTime }, startTime && endTime],
        ['a.createTime <= :endTime', { endTime }, startTime && endTime],
      ];
    },
  },
})
export class AdminInventoryTransferController extends BaseController {
  @Inject()
  inventoryTransferService: InventoryTransferService;

  @Inject()
  coolEventManager: CoolEventManager;

  @Inject()
  ctx;

  /**
   * 创建流转出库记录
   */
  @Post('/outBound')
  async outBound(@Body() body: any) {
    const {
      id,
      toDealerId,
      scannedItems,
      type,
      remark,
      logisticsNo,
      logisticsCompany,
      transferOrderNumber,
    } = body;
    const senderId = this.ctx.admin.userId;

    // 验证必要参数
    if (!toDealerId) {
      throw new CoolCommException('缺少必要参数');
    }

    const transfer = await this.inventoryTransferService.outBound({
      id,
      senderId,
      toDealerId,
      scannedItems,
      type,
      remark,
      logisticsNo,
      logisticsCompany,
      transferOrderNumber,
    });

    // 在事务提交后发送事件
    await this.coolEventManager.emit('inventory.transfer.outbound', transfer);

    return this.ok(transfer);
  }

  /**
   * 撤销流转出库记录
   */
  @Post('/revokeOutBound')
  async revokeOutBound(@Body() body: any) {
    const { transferId } = body;
    const revokeId = this.ctx.admin.userId;

    // 验证必要参数
    if (!transferId) {
      throw new CoolCommException('缺少必要参数');
    }

    const result = await this.inventoryTransferService.revokeOutBound({
      transferId,
      revokeId,
    });

    // 在事务提交后记录日志
    await this.coolEventManager.emit('inventory.transfer.revoke', result);

    return this.ok(result);
  }

  /**
   * 撤销快捷退货转运单
   */
  @Post('/revokeQuickReturn')
  async revokeQuickReturn(@Body() body: any) {
    const { transferId } = body;
    const revokeId = this.ctx.admin.userId;

    // 验证必要参数
    if (!transferId) {
      throw new CoolCommException('缺少必要参数');
    }

    const result = await this.inventoryTransferService.revokeQuickReturn({
      transferId,
      revokeId,
    });

    return this.ok(result);
  }

  /**
   * 快捷退货入库确认流转出库记录
   */
  @Post('/confirmTransfer')
  async confirmTransfer(@Body() body: any) {
    const { id } = body;
    const userId = this.ctx.admin.userId;
    const name = this.ctx.admin.name;
    const confirmTransfer = await this.inventoryTransferService.confirmInbound({
      id,
      receiverId: userId,
      receiverName: name,
    });

    // 在事务提交后发送事件
    await this.coolEventManager.emit(
      'inventory.transfer.inbound',
      confirmTransfer
    );

    return this.ok(confirmTransfer);
  }

  /**
   * 快捷退货入库
   * 从源经销商出库并自动确认收货入库到当前经销商
   */
  @Post('/quickReturnInbound')
  async quickReturnInbound(@Body() body: any) {
    const {
      fromDealerId,
      scannedItems,
      remark,
      logisticsNo,
      logisticsCompany,
      transferOrderNumber,
    } = body;
    const operatorId = this.ctx.admin.userId;

    // 验证必要参数
    if (!fromDealerId) {
      throw new CoolCommException('缺少源经销商参数');
    }
    if (!scannedItems || scannedItems.length === 0) {
      throw new CoolCommException('缺少扫码商品数据');
    }

    const transfer = await this.inventoryTransferService.quickReturnInbound({
      fromDealerId,
      scannedItems,
      remark,
      operatorId,
      logisticsNo,
      logisticsCompany,
      transferOrderNumber,
    });

    // 发送快捷退货完成事件
    await this.coolEventManager.emit(
      'inventory.transfer.quickReturn',
      transfer
    );

    return this.ok(transfer);
  }

  /**
   * 查询流转信息
   */
  @Post('/getTraceInfo')
  async getTraceInfo(@Body() body: any) {
    const { code } = body;
    const traceInfo = await this.inventoryTransferService.getTraceInfo({
      code,
    });
    return this.ok(traceInfo);
  }

  /**
   * 上报收货异常
   */
  @Post('/reportException')
  async reportException(@Body() body: any) {
    const { transferId, description, underScannedCodes, extraCodes } = body;
    const userId = this.ctx.admin.userId;
    const userName = this.ctx.admin.name;

    // 验证必要参数
    if (!transferId) {
      throw new CoolCommException('缺少流转单ID');
    }
    if (!description || description.trim().length === 0) {
      throw new CoolCommException('请描述异常情况');
    }

    const result = await this.inventoryTransferService.reportException({
      transferId,
      description: description.trim(),
      reporterId: userId,
      reporterName: userName,
      underScannedCodes: underScannedCodes || [],
      extraCodes: extraCodes || [],
    });

    return this.ok(result);
  }
}
