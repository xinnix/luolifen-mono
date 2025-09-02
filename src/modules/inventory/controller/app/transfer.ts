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
    fieldEq: ['status', 'transferType', 'fromDealerId', 'toDealerId'],
    where: async ctx => {
      // 获取body参数

      return [
        // 满足条件才会执行
        ['status <> :status', { status: 2 }],
      ];
    },
  },
  listQueryOp: {
    fieldEq: ['status', 'type', 'fromDealerId', 'toDealerId'],
    fieldLike: [{ column: 'a.toDealerName', requestParam: 'toDealerName' }],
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
export class AppInventoryTransferController extends BaseController {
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
      toDealerId,
      scannedItems,
      remark,
      logisticsNo,
      logisticsCompany,
      transferOrderNumber,
    } = body;
    const senderId = this.ctx.staff.adminId;

    // 验证必要参数
    if (!toDealerId) {
      throw new CoolCommException('缺少必要参数');
    }

    const transfer = await this.inventoryTransferService.outBound({
      senderId,
      toDealerId,
      scannedItems,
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
    const revokeId = this.ctx.staff.adminId;

    // 验证必要参数
    if (!transferId) {
      throw new CoolCommException('缺少必要参数');
    }

    const result = await this.inventoryTransferService.revokeOutBound({
      transferId,
      revokeId,
    });

    // 在事务提交后记录日志
    // 注意：状态变更已经在事务中处理，不再需要发送事件

    return this.ok(result);
  }

  /**
   * 确认流转出库记录
   */
  @Post('/confirmTransfer')
  async confirmTransfer(@Body() body: any) {
    const { id } = body;
    const userId = this.ctx.staff.adminId;
    const name = this.ctx.staff.adminName;
    const confirmTransfer = await this.inventoryTransferService.confirmInbound({
      id,
      receiverId: userId,
      receiverName: name,
    });
    await this.coolEventManager.emit(
      'inventory.transfer.inbound',
      confirmTransfer
    );

    return this.ok(confirmTransfer);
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
}
